// 芙芙的手账 · 小魔棒控制面板、GitHub 测试版托管素材与在线更新检查
(() => {
  const config = /*fufu-config*/null;
  const host = window.parent;
  const doc = host.document;
  const context = host.SillyTavern?.getContext?.();
  const title = config.title || '芙芙的手账';
  const STORE_KEY = 'fufu-journal.prefs.v1';
  const ENABLE_KEY = 'fufu-journal.enabled.v1';
  const CDN_BASES = config.sources || [
    'https://testingcf.jsdelivr.net/gh/shushu-996/FufuJournal@beta/',
    'https://cdn.jsdelivr.net/gh/shushu-996/FufuJournal@beta/',
    'https://raw.githubusercontent.com/shushu-996/FufuJournal/beta/',
  ];

  const defaultPrefs = {
    theme: 'sakura',
    welcomeArt: 'walk',
    charAvatar: 'small',
    userAvatar: 'small',
    charHeight: 230,
    userHeight: 210,
    charPos: 25,
    userPos: 25,
  };

  function loadPrefs() {
    try {
      const raw = host.localStorage.getItem(STORE_KEY);
      if (raw) return { ...defaultPrefs, ...JSON.parse(raw) };
    } catch {}
    return { ...defaultPrefs };
  }

  const prefs = loadPrefs();
  function savePrefs() {
    try {
      host.localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
    } catch {}
    dialog.dataset.sheetTheme = prefs.theme;
    doc.dispatchEvent(new host.CustomEvent('fufu-prefs-change', { detail: { ...prefs } }));
  }

  function notice(level, text) {
    if (host.toastr && typeof host.toastr[level] === 'function') host.toastr[level](text, title);
    else statusEl.textContent = text;
  }

  // 注入控制面板样式
  const sheetStyle = doc.createElement('style');
  sheetStyle.id = 'fufu-control-style';
  sheetStyle.textContent = config.sheetStyle || '';
  doc.head.append(sheetStyle);

  // 在小魔棒菜单 (#extensionsMenu) 添加「芙芙的手账」入口
  const menu = doc.getElementById('extensionsMenu');
  const entry = doc.createElement('button');
  entry.type = 'button';
  entry.id = 'fufu-journal-menu-btn';
  entry.className = 'list-group-item flex-container flexGap5';
  entry.setAttribute('aria-label', title);
  entry.innerHTML =
    '<i class="fa-fw fa-solid fa-book-open extensionsMenuExtensionButton" aria-hidden="true"></i><span></span>';
  entry.lastElementChild.textContent = title;
  entry.style.cssText = 'width:100%;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer';

  const dialog = doc.createElement('dialog');
  dialog.id = 'fufu-control-sheet';
  dialog.dataset.sheetTheme = prefs.theme;
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML = `
    <header>
      <div><strong></strong><small></small></div>
      <button type="button" class="fufu-close" aria-label="关闭">×</button>
    </header>
    <div class="fufu-row">
      <div class="fufu-row-head"><span>主题开关</span><span data-fufu-state></span></div>
      <div class="fufu-pills" data-group="enable">
        <button type="button" value="on">启用手账</button>
        <button type="button" value="off">恢复原生</button>
      </div>
    </div>
    <div class="fufu-row">
      <div class="fufu-row-head"><span>配色主题</span><span>四色切换</span></div>
      <div class="fufu-pills" data-group="theme">
        <button type="button" value="sakura">樱粉</button>
        <button type="button" value="cocoa">暖黑</button>
        <button type="button" value="midnight">午夜蓝</button>
        <button type="button" value="sea">海盐蓝</button>
      </div>
    </div>
    <div class="fufu-row">
      <div class="fufu-row-head"><span>欢迎页插画</span><span>独立于配色</span></div>
      <div class="fufu-pills" data-group="welcomeArt">
        <button type="button" value="walk">散步芙芙</button>
        <button type="button" value="flower">花朵芙芙</button>
      </div>
    </div>
    <div class="fufu-row">
      <div class="fufu-row-head"><span>角色侧头像</span><span>大头像可上下拖裁切</span></div>
      <div class="fufu-pills" data-group="charAvatar">
        <button type="button" value="small">小头像</button>
        <button type="button" value="large">大头像</button>
        <button type="button" value="none">隐藏</button>
      </div>
      <label class="fufu-range-wrap" data-height="charHeight">
        <span>高度</span><input type="range" min="140" max="360" step="10"><output></output>
      </label>
    </div>
    <div class="fufu-row">
      <div class="fufu-row-head"><span>用户侧头像</span><span>独立设置</span></div>
      <div class="fufu-pills" data-group="userAvatar">
        <button type="button" value="small">小头像</button>
        <button type="button" value="large">大头像</button>
        <button type="button" value="none">隐藏</button>
      </div>
      <label class="fufu-range-wrap" data-height="userHeight">
        <span>高度</span><input type="range" min="140" max="360" step="10"><output></output>
      </label>
    </div>
    <div class="fufu-status" role="status"></div>
    <footer>
      <button type="button" data-action="assets" class="primary" hidden></button>
      <button type="button" data-action="delete" hidden>清理素材</button>
      <button type="button" data-action="update">检查测试版更新</button>
    </footer>
  `;

  dialog.querySelector('header strong').textContent = title;
  dialog.querySelector('header small').textContent = 'v' + config.version;
  doc.body.append(dialog);

  const statusEl = dialog.querySelector('[role="status"]');
  const stateLabel = dialog.querySelector('[data-fufu-state]');
  const btnAssets = dialog.querySelector('[data-action="assets"]');
  const btnDelete = dialog.querySelector('[data-action="delete"]');
  const btnUpdate = dialog.querySelector('[data-action="update"]');

  let themeRun = null;
  let working = false;
  let disposed = false;
  let installedCount = 0;
  const totalFiles = Array.isArray(config.files) ? config.files.length : 0;

  let enabledPref = null;
  try {
    enabledPref = host.localStorage.getItem(ENABLE_KEY);
  } catch {}

  function setEnabledPref(on) {
    enabledPref = on ? 'on' : 'off';
    try {
      host.localStorage.setItem(ENABLE_KEY, enabledPref);
    } catch {}
  }

  function startTheme() {
    if (themeRun || disposed) return;
    themeRun = new AbortController();
    try {
      startFufuTheme(themeRun.signal, prefs);
    } catch (err) {
      stopTheme();
      throw err;
    }
  }

  function stopTheme() {
    const prev = themeRun;
    themeRun = null;
    prev?.abort();
  }

  function paintUI() {
    stateLabel.textContent = themeRun ? '已启用' : '已关闭';
    for (const b of dialog.querySelectorAll('[data-group="enable"] button')) {
      b.setAttribute('aria-pressed', String((b.value === 'on') === !!themeRun));
      b.disabled = working;
    }
    for (const key of ['theme', 'welcomeArt', 'charAvatar', 'userAvatar']) {
      for (const b of dialog.querySelectorAll(`[data-group="${key}"] button`)) {
        b.setAttribute('aria-pressed', String(b.value === prefs[key]));
      }
    }
    for (const hKey of ['charHeight', 'userHeight']) {
      const wrap = dialog.querySelector(`[data-height="${hKey}"]`);
      const side = hKey === 'charHeight' ? prefs.charAvatar : prefs.userAvatar;
      wrap.hidden = side !== 'large';
      const input = wrap.querySelector('input');
      input.value = String(prefs[hKey]);
      wrap.querySelector('output').textContent = prefs[hKey] + 'px';
    }
    if (config.managed) {
      btnAssets.hidden = false;
      btnDelete.hidden = installedCount === 0;
      btnAssets.disabled = working;
      btnDelete.disabled = working;
      btnAssets.textContent =
        installedCount >= totalFiles
          ? `素材已就绪 (${installedCount}/${totalFiles})`
          : `下载托管素材 (${installedCount}/${totalFiles})`;
    } else {
      btnAssets.hidden = true;
      btnDelete.hidden = true;
      if (!statusEl.textContent) {
        statusEl.textContent = '当前为本地双端试读版（核心素材已内联，可直接测试）。';
      }
    }
    btnUpdate.disabled = working;
  }

  // 按钮事件绑定
  dialog.querySelector('.fufu-close').onclick = () => dialog.close();
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });

  for (const b of dialog.querySelectorAll('[data-group="enable"] button')) {
    b.onclick = () => {
      if (working) return;
      if (b.value === 'on') {
        if (config.managed && installedCount < totalFiles) {
          statusEl.textContent = '请先点击下方「下载托管素材」，下载完成后自动启用。';
          return;
        }
        startTheme();
        setEnabledPref(true);
      } else {
        stopTheme();
        setEnabledPref(false);
      }
      paintUI();
    };
  }

  for (const key of ['theme', 'welcomeArt', 'charAvatar', 'userAvatar']) {
    for (const b of dialog.querySelectorAll(`[data-group="${key}"] button`)) {
      b.onclick = () => {
        prefs[key] = b.value;
        savePrefs();
        paintUI();
      };
    }
  }

  for (const hKey of ['charHeight', 'userHeight']) {
    const wrap = dialog.querySelector(`[data-height="${hKey}"]`);
    const input = wrap.querySelector('input');
    input.oninput = () => {
      prefs[hKey] = Number(input.value);
      wrap.querySelector('output').textContent = prefs[hKey] + 'px';
      savePrefs();
    };
  }

  const posListener = (ev) => {
    if (!ev?.detail) return;
    prefs.charPos = ev.detail.charPos;
    prefs.userPos = ev.detail.userPos;
    try {
      host.localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
    } catch {}
  };
  doc.addEventListener('fufu-avatar-pos-save', posListener);

  // ST 托管素材接口（仅托管安装版使用）
  async function stApi(action, payload) {
    const headers = {
      ...(context?.getRequestHeaders ? context.getRequestHeaders() : {}),
      'Content-Type': 'application/json',
    };
    const res = await host.fetch(`/api/images/${action}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`酒馆接口 /api/images/${action} 返回 ${res.status}`);
    return res;
  }

  async function listInstalled() {
    if (!config.managed) return new Set();
    try {
      const res = await stApi('list', { folder: config.folder });
      const arr = await res.json();
      const set = new Set(
        (Array.isArray(arr) ? arr : []).map((x) => String(x).split('/').pop())
      );
      installedCount = config.files.filter((f) => set.has(f.local)).length;
      return set;
    } catch {
      installedCount = 0;
      return new Set();
    }
  }

  async function sha256Hex(buf) {
    if (!host.crypto?.subtle) return null;
    const digest = await host.crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  async function fetchFromMirrors(relPath) {
    let lastErr = null;
    for (const base of CDN_BASES) {
      try {
        const res = await host.fetch(base + relPath, { cache: 'no-cache' });
        if (res.ok) return res;
        lastErr = new Error(`${base}${relPath} -> ${res.status}`);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('全部源均不可达');
  }

  async function downloadManagedAssets() {
    working = true;
    paintUI();
    try {
      const existing = await listInstalled();
      const missing = config.files.filter((f) => !existing.has(f.local));
      if (!missing.length) {
        statusEl.textContent = `全部 ${totalFiles} 份素材均已在本地就绪。`;
        if (!themeRun) {
          startTheme();
          setEnabledPref(true);
        }
        return;
      }
      for (let i = 0; i < missing.length; i++) {
        if (disposed) return;
        const file = missing[i];
        statusEl.textContent = `正在从 GitHub 下载素材 (${installedCount + 1}/${totalFiles})：${file.local}`;
        const res = await fetchFromMirrors(file.remote);
        const blob = await res.blob();
        const buf = await blob.arrayBuffer();
        const hex = await sha256Hex(buf);
        if (hex && hex !== file.hash) throw new Error('素材校验失败：' + file.local);
        const b64 = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result).split(',', 2)[1]);
          r.onerror = () => reject(new Error('读取失败'));
          r.readAsDataURL(blob);
        });
        await stApi('upload', {
          image: b64,
          format: 'webp',
          filename: file.local,
          ch_name: config.folder,
        });
        installedCount++;
        paintUI();
      }
      statusEl.textContent = `素材下载完成（${installedCount}/${totalFiles}），已自动启用主题。`;
      startTheme();
      setEnabledPref(true);
      notice('success', '芙芙的手账素材已下载并启用');
    } catch (err) {
      statusEl.textContent = '下载失败：' + err.message;
      notice('error', '素材下载失败：' + err.message);
    } finally {
      working = false;
      paintUI();
    }
  }

  async function deleteManagedAssets() {
    if (!host.confirm('确认删除本地下载的芙芙手账托管素材并暂时关闭主题？')) return;
    working = true;
    paintUI();
    try {
      stopTheme();
      setEnabledPref(false);
      const existing = await listInstalled();
      for (const file of config.files) {
        if (!existing.has(file.local)) continue;
        statusEl.textContent = `正在清理素材：${file.local}`;
        await stApi('delete', { path: `user/images/${config.folder}/${file.local}` });
        installedCount = Math.max(0, installedCount - 1);
        paintUI();
      }
      statusEl.textContent = '托管素材已全部清理，界面已恢复原生。';
      notice('success', '托管素材已清理');
    } catch (err) {
      statusEl.textContent = '清理失败：' + err.message;
    } finally {
      working = false;
      paintUI();
    }
  }

  async function checkBetaUpdate() {
    working = true;
    statusEl.textContent = '正在检查 GitHub 测试版 (shushu-996/FufuJournal@beta)...';
    paintUI();
    try {
      const res = await fetchFromMirrors('dist/latest.json');
      const latest = await res.json();
      if (latest.version === config.version) {
        statusEl.textContent = `当前已是最新测试版 v${config.version}。`;
      } else {
        statusEl.innerHTML = '';
        const txt = doc.createElement('span');
        txt.textContent = `发现新测试版 v${latest.version}（当前 v${config.version}）：${latest.notes || '更新细节见仓库'} `;
        const link = doc.createElement('a');
        link.href = 'https://github.com/shushu-996/FufuJournal/blob/beta/dist/FufuJournal-beta.json';
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent = '前往 GitHub 获取';
        link.style.color = 'var(--fufu-sheet-accent, #bd405e)';
        statusEl.append(txt, link);
      }
    } catch (err) {
      statusEl.textContent = '检查更新失败：' + err.message;
    } finally {
      working = false;
      paintUI();
    }
  }

  btnAssets.onclick = () => {
    if (!working) void downloadManagedAssets();
  };
  btnDelete.onclick = () => {
    if (!working) void deleteManagedAssets();
  };
  btnUpdate.onclick = () => {
    if (!working) void checkBetaUpdate();
  };

  entry.onclick = () => {
    paintUI();
    if (!dialog.open) dialog.showModal();
  };
  if (menu) menu.append(entry);

  // 初始化启动逻辑
  (async () => {
    if (config.managed) {
      await listInstalled();
      if (installedCount === totalFiles && enabledPref !== 'off') {
        startTheme();
        setEnabledPref(true);
      } else if (installedCount < totalFiles && enabledPref !== 'off') {
        statusEl.textContent = `请点击「下载托管素材」(${installedCount}/${totalFiles}) 后自动启用。`;
        notice('info', '请打开小魔棒里的「芙芙的手账」下载素材并启用主题');
      }
    } else if (enabledPref !== 'off') {
      startTheme();
      setEnabledPref(true);
    }
    paintUI();
  })();

  // 脚本停用或重载时完整清理
  window.addEventListener(
    'pagehide',
    () => {
      disposed = true;
      stopTheme();
      doc.removeEventListener('fufu-avatar-pos-save', posListener);
      entry.remove();
      dialog.remove();
      sheetStyle.remove();
    },
    { once: true }
  );
})();
