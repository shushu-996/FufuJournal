#!/usr/bin/env node
// 芙芙的手账 · 原生版构建脚本
// 同时生成：
// 1. 芙芙的手账-双端试读.json（本地秒测版，核心轻量化素材全部内联）
// 2. 芙芙的手账-测试安装版.json + dist/（GitHub beta 托管安装版，支持按需下载与在线检查更新）

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const VERSION = process.env.FUFU_VERSION || '0.1.0-beta.19';
const NOTES =
  process.env.FUFU_NOTES ||
  '减淡欢迎页按钮外沿高光，校准日间封皮织纹和底纸亮度。';
const MANAGED_FOLDER = 'fufu-journal-v1';
const REPO_SLUG = 'shushu-996/FufuJournal';

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

// 四套主题的 4 层 SVG 配色（轮廓 / 底色 / 强调色 / 高光 / 缝线）
const SVG_PALETTES = {
  sakura: {
    outline: '#6f323c',
    base: '#ffe4e8',
    accent: '#e87996',
    highlight: '#fff3c4',
    seam: '#d9909d',
  },
  cocoa: {
    outline: '#eadfcd',
    base: '#3c3029',
    accent: '#efbf84',
    highlight: '#f7d9a8',
    seam: '#b59573',
  },
  midnight: {
    outline: '#eee1cf',
    base: '#2b344d',
    accent: '#ffce91',
    highlight: '#ffe2b8',
    seam: '#af9677',
  },
  sea: {
    outline: '#1e3358',
    base: '#e5f1ff',
    accent: '#5886c4',
    highlight: '#fff3c4',
    seam: '#90aecf',
  },
};

const LAMP_PALETTES = {
  blue: { fill: '#94cef7', stroke: '#3c79aa' },
  green: { fill: '#a2e28d', stroke: '#498d3c' },
};

// 零优先级原生边界：未知第三方扩展与插件容器不受影响
const BUNDLED_EXTS = [
  'assets',
  'typing_indicator',
  'expressions',
  'sd',
  'tts',
  'stt',
  'audio',
  'qr',
  'translation',
  'caption',
  'idle',
  'summarize',
  'regex',
  'vectors',
  'dice',
]
  .map((n) => '#' + n + '_container')
  .join(',');

const CHOICES_SCOPE =
  ':is(#top-settings-holder>.drawer>.drawer-content,#movingDivs>.drawer-content:is(#left-nav-panel,#rm_api_block,#AdvancedFormatting,#WorldInfo,#user-settings-block,#Backgrounds,#rm_extensions_block,#PersonaManagement,#right-nav-panel),dialog.popup,#completion_prompt_manager_popup,#dialogue_popup,#character_popup,#select_chat_popup,#floatingPrompt,#cfgConfig,#sheld #current_chat_tools_panel,#options,#extensionsMenu>.list-group-item)';

const NATIVE_CONTROL = `:where(:not(:is(#extensions_settings,#extensions_settings2)>:not(${BUNDLED_EXTS}) *,[data-extension],[data-extension] *,[data-plugin],[data-plugin] *,#rm_buttons_container *))`;

// 规范安全 CSS 压缩：保留引号字符串、url(...)、rgba(r, g, b, a) 逗号后空格、calc() 运算符空格
function minifyCss(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    if (ch === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end < 0 ? n : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < n && (src[j] !== ch || src[j - 1] === '\\')) j++;
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if ((ch === 'u' || ch === 'U') && /^url\(\s*[^"' \t\r\n]/i.test(src.slice(i, i + 8))) {
      let j = i + 4;
      let depth = 1;
      while (j < n && depth > 0) {
        if (src[j] === '(') depth++;
        else if (src[j] === ')') depth--;
        j++;
      }
      out += src.slice(i, j);
      i = j;
      continue;
    }
    let j = i + 1;
    while (j < n) {
      const c = src[j];
      if (
        c === '"' ||
        c === "'" ||
        (c === '/' && src[j + 1] === '*') ||
        ((c === 'u' || c === 'U') && /^url\(\s*[^"' \t\r\n]/i.test(src.slice(j, j + 8)))
      ) {
        break;
      }
      j++;
    }
    const chunk = src
      .slice(i, j)
      .replace(/[ \t\r\n\f]+/g, ' ')
      .replace(/\s*([{};])\s*/g, '$1')
      .replace(/;\}/g, '}')
      .replace(/\s+!important\b/g, '!important')
      .replace(/(?<=[a-zA-Z0-9_-]):\s+/g, ':');
    out += chunk;
    i = j;
  }
  return out.trim();
}

// 将重复 >=2 次的内联 data URI 提升为作用域 CSS 变量
function dedupeDataUris(cssText, scope, prefix) {
  const counts = new Map();
  const re = /url\("data:image\/(?:webp;base64|svg\+xml)[^"]+"\)/g;
  for (const m of cssText.matchAll(re)) counts.set(m[0], (counts.get(m[0]) || 0) + 1);
  const vars = new Map();
  let idx = 0;
  for (const [uri, cnt] of counts) {
    if (cnt >= 2 && uri.length > 48) vars.set(uri, `--fufu-${prefix}${idx++}`);
  }
  if (!vars.size) return cssText;
  const decls = [...vars.entries()].map(([uri, v]) => `${v}:${uri}`).join(';');
  return `${scope}{${decls}}\n` + cssText.replace(re, (m) => (vars.has(m) ? `var(${vars.get(m)})` : m));
}

function encodeSvgUri(svgMarkup) {
  const compact = svgMarkup.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim();
  return `url("data:image/svg+xml,${encodeURIComponent(compact)}")`;
}

function resolveSvgs(cssText) {
  return cssText
    .replace(/svg-themed\[([\w-]+),([\w-]+)\]/g, (_, name, theme) => {
      const palette = SVG_PALETTES[theme];
      if (!palette) throw new Error(`未知 SVG 主题: ${theme}`);
      let svg = name === 'desktop-lace' ? require('./scripts/desktop-lace.cjs')() : read(path.join('svg', `${name}.svg`));
      for (const [k, v] of Object.entries(palette)) {
        svg = svg.replaceAll(`{{${k}}}`, v);
      }
      return encodeSvgUri(svg);
    })
    .replace(/svg-lamp\[(blue|green)\]/g, (_, kind) => {
      const p = LAMP_PALETTES[kind];
      const svg = read(path.join('svg', 'cat-lamp.svg'))
        .replaceAll('{{fill}}', p.fill)
        .replaceAll('{{stroke}}', p.stroke);
      return encodeSvgUri(svg);
    });
}

// 收集全部 CSS 模块（先展开自定义边界占位符与 SVG，再处理资源）
const CSS_MODULES = [
  'tokens',
  'topbar',
  'chat',
  'composer',
  'controls',
  'presets',
  'welcome',
  'panels',
  'desktop',
];

const rawCss = CSS_MODULES.map((m) => read(path.join('src', `${m}.css`)))
  .join('\n')
  .replaceAll(':--fufu-choices-scope', CHOICES_SCOPE)
  .replaceAll(':--fufu-native', NATIVE_CONTROL);

const palettes = JSON.parse(read('src/palettes.json'));
const dayPalette = require('./scripts/palette-css.cjs');
const builtins = new Set(Object.keys(SVG_PALETTES));
const sheetColors = [];
const paletteCss = Object.entries(palettes).map(([key, p]) => {
  if (!/^[a-z][a-z0-9-]*$/.test(key) || !p.name || !builtins.has(p.base) ||
      !/^#[0-9a-f]{6}$/i.test(p.surface) ||
      (key !== 'sakura' && (!Array.isArray(p.print) || p.print.length !== 7 || p.print.some(c => !/^[0-9a-f]{6}$/i.test(c))))) {
    throw new Error('请核对 src/palettes.json 配色 ' + key);
  }
  let derived = '';
  if (!builtins.has(key)) {
    if (!['sakura','sea'].includes(p.base)) throw new Error('新增日间配色请使用 sakura 或 sea 作为 base');
    const day=dayPalette(key,p);
    SVG_PALETTES[key]=day.svg;
    derived=day.root;
    sheetColors.push(day.sheet);
  }
  const scope = `html.fufu-native.fufu-welcome-open[data-fufu-palette="${key}"]`;
  const props = { paper: p.surface, ...p.colors };
  if (p.print) {
    props['fufu-cloth'] = '#' + p.print[0];
    props['fufu-pocket'] = '#' + p.print[1];
    props['fufu-ink'] = '#' + p.print[2];
    props['fufu-thread'] = '#' + p.print[3];
    props['fufu-ribbon'] = '#' + p.print[4];
    props['fufu-strap-ink'] = '#' + p.print[6];
  }
  const css = Object.entries(props).map(([name, value]) => {
    if (!/^[a-z][a-z0-9-]*$/.test(name) || !/^#[0-9a-f]{6}$/i.test(value)) throw new Error(key + ': ' + name);
    return `--${name}:${value};`;
  }).join('');
  return derived + scope + '{' + css + '}';
}).join('\n');
const cssWithSvgs = resolveSvgs(rawCss + '\n' + paletteCss);

// 1) 构建本地试读版 CSS（所有被引用的轻量化 WebP 直接内联，零网络依赖）
const inlineCssRaw = cssWithSvgs.replace(/asset\[([\w/.-]+)\]/g, (_, rel) => {
  const filePath = path.join(ROOT, 'assets', rel + '.webp');
  if (!fs.existsSync(filePath)) throw new Error(`缺少轻量化素材: ${filePath}`);
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `url("data:image/webp;base64,${b64}")`;
});
const inlineCss = minifyCss(dedupeDataUris(inlineCssRaw, 'html.fufu-native', 'd'));

// 2) 构建 GitHub beta 托管安装版 CSS（WebP 输出到 dist/assets/<hash>.webp，按需下载到酒馆本地）
const distDir = path.join(ROOT, 'dist');
const distAssetsDir = path.join(distDir, 'assets');
fs.rmSync(distAssetsDir, { recursive: true, force: true });
fs.mkdirSync(distAssetsDir, { recursive: true });

const managedFiles = new Map();
const managedCssRaw = cssWithSvgs.replace(/asset\[([\w/.-]+)\]/g, (_, rel) => {
  const filePath = path.join(ROOT, 'assets', rel + '.webp');
  if (!fs.existsSync(filePath)) throw new Error(`缺少轻量化素材: ${filePath}`);
  if (!managedFiles.has(rel)) {
    const bytes = fs.readFileSync(filePath);
    const hash = sha256(bytes);
    const flatName = rel.replaceAll('/', '-') + '-' + hash.slice(0, 10) + '.webp';
    fs.writeFileSync(path.join(distAssetsDir, flatName), bytes);
    managedFiles.set(rel, {
      key: rel,
      local: flatName,
      remote: 'dist/assets/' + flatName,
      hash,
      bytes: bytes.length,
    });
  }
  return `url("/user/images/${MANAGED_FOLDER}/${managedFiles.get(rel).local}")`;
});
const managedCss = minifyCss(dedupeDataUris(managedCssRaw, 'html.fufu-native', 'm'));

// 校验不存在任何未解析占位符
for (const [label, text] of [
  ['inlineCss', inlineCss],
  ['managedCss', managedCss],
]) {
  const bad = text.match(/(?:asset|svg-themed|svg-lamp)\[[^\]]+\]|:--fufu-[\w-]+/);
  if (bad) throw new Error(`${label} 存在未解析占位符: ${bad[0]}`);
}

const sheetStyle = minifyCss(read('src/managed-assets.css')+sheetColors.join(''));
const mainJs = read('src/cover-palette.js') + '\n' + read('src/main.js');
const managerJs = read('src/managed-assets.js');

function buildScriptContent(cssText, configObj) {
  const code =
    `const FUFU_PALETTES = ${JSON.stringify(palettes)};\n` +
    `const FUFU_CSS = ${JSON.stringify(cssText)};\n` +
    mainJs +
    '\n' +
    managerJs.replace('/*fufu-config*/null', () => JSON.stringify(configObj));
  // 语法自检
  new Function(code);
  return code;
}

const SOURCES = [
  `https://testingcf.jsdelivr.net/gh/${REPO_SLUG}@beta/`,
  `https://cdn.jsdelivr.net/gh/${REPO_SLUG}@beta/`,
  `https://raw.githubusercontent.com/${REPO_SLUG}/beta/`,
];

const trialScript = {
  type: 'script',
  name: `芙芙的手账 · 原生双端试读 ${VERSION}`,
  id: 'a7c4f210-6b8e-4d5a-9e21-f0f000000001',
  enabled: false,
  info:
    '本地双端试读版（无需联网下载素材）。启用后打开输入框左侧小魔棒「芙芙的手账」切换配色、欢迎页插画与双侧独立头像。停用后无痕恢复原主题及自定义 CSS。',
  content: buildScriptContent(inlineCss, {
    title: '芙芙的手账',
    repo: REPO_SLUG,
    version: VERSION,
    channel: 'beta',
    managed: false,
    sources: SOURCES,
    sheetStyle,
    files: [],
  }),
  button: { enabled: false, buttons: [] },
  data: {},
};

const managedScript = {
  type: 'script',
  name: `芙芙的手账 · 原生测试版 ${VERSION}`,
  id: 'a7c4f210-6b8e-4d5a-9e21-f0f000000002',
  enabled: false,
  info:
    'GitHub 测试版（shushu-996/FufuJournal@beta）。导入酒馆助手全局脚本库后，点击输入框左侧小魔棒「芙芙的手账」一键下载素材并启用，支持四套配色、双侧大/小头像与在线检查测试版更新。',
  content: buildScriptContent(managedCss, {
    title: '芙芙的手账',
    repo: REPO_SLUG,
    version: VERSION,
    channel: 'beta',
    managed: true,
    folder: MANAGED_FOLDER,
    sources: SOURCES,
    sheetStyle,
    files: [...managedFiles.values()],
  }),
  button: { enabled: false, buttons: [] },
  data: {},
};

const trialJson = JSON.stringify(trialScript, null, 2);
const managedJson = JSON.stringify(managedScript, null, 2);

fs.writeFileSync(path.join(ROOT, '芙芙的手账-双端试读.json'), trialJson, 'utf8');
fs.writeFileSync(path.join(ROOT, '芙芙的手账-测试安装版.json'), managedJson, 'utf8');
fs.writeFileSync(path.join(distDir, 'FufuJournal-beta.json'), managedJson, 'utf8');

const latestManifest = {
  product: 'fufu-journal-native-v1',
  channel: 'beta',
  repo: REPO_SLUG,
  version: VERSION,
  notes: NOTES,
  updatedAt: new Date().toISOString(),
  scriptFile: 'dist/FufuJournal-beta.json',
  scriptSha256: sha256(Buffer.from(managedJson, 'utf8')),
  folder: MANAGED_FOLDER,
  files: [...managedFiles.values()],
};
fs.writeFileSync(path.join(distDir, 'latest.json'), JSON.stringify(latestManifest, null, 2), 'utf8');

const managedAssetBytes = [...managedFiles.values()].reduce((s, f) => s + f.bytes, 0);
console.log(`Built 芙芙的手账 原生版 v${VERSION}:`);
console.log(`  本地双端试读版 : 芙芙的手账-双端试读.json (${(trialJson.length / 1024).toFixed(1)} KB, CSS ${(inlineCss.length / 1024).toFixed(1)} KB)`);
console.log(`  GitHub 托管版 : 芙芙的手账-测试安装版.json (${(managedJson.length / 1024).toFixed(1)} KB, CSS ${(managedCss.length / 1024).toFixed(1)} KB)`);
console.log(`  托管素材文件   : dist/assets/ (${managedFiles.size} files, ${(managedAssetBytes / 1024).toFixed(1)} KB)`);
