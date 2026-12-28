// 从本地 v3 母版导出运行时 WebP。只打包用到的单件，不发布整页及样例头像。
const path = require('node:path');
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const dir = path.join(root,'assets','welcome');
fs.mkdirSync(dir,{recursive:true});
function pack(name, src, region) {
  const args = [path.join(root, 'Fufu3', src)];
  if (region) args.push('-crop', region, '+repage');
  execFileSync('magick', [...args, '-strip', '-quality', region ? '95' : '91', path.join(dir,name+'.webp')]);
}
for (const name of ['pocket','flourish']) pack(name,'assets/welcome/'+name+'.png');
require('./pocket-layers.cjs')(path.join(root,'Fufu3/assets/welcome/pocket.png'),dir);
const sheet = 'screens/01-樱粉欢迎.png';
pack('spine',sheet,'47x1380+15+195');
pack('sleeper',sheet,'640x437+124+190');
pack('title',sheet,'640x155+124+627');
pack('recent',sheet,'343x103+54+780');
// 顶栏保留原图透明区，描边交给各色主题。
for (const group of ['nav','face']) {
  for (const file of fs.readdirSync(path.join(root,'Fufu3/assets',group))) {
    if (!file.endsWith('.png') || file === 'persona.png') continue;
    execFileSync('magick',[path.join(root,'Fufu3/assets',group,file),'-thumbnail','180x180>',
      '-strip','-quality','93',path.join(root,'assets',group,file.replace('.png','.webp'))]);
  }
}

// 暖黑母版按原始坐标拆出皮搭扣。构建时去除轮廓外的照片与底纸。
const cocoa = 'screens/02-暖黑欢迎.png';
function cutPiece(name, region, outline) {
  execFileSync('magick', [path.join(root,'Fufu3',cocoa),
    '(', '+clone', '-alpha','off','-fill','black','-colorize','100',
    '-fill','white','-stroke','none','-draw', "path '" + outline + "'", ')',
    '-alpha','off','-compose','CopyOpacity','-composite','-crop',region,'+repage',
    '-strip','-quality','97',path.join(dir,name+'.webp')]);
}
cutPiece('clasp-source','518x140+320+1337',`
 M328 1352 Q330 1350 341 1351 C505 1354 683 1363 783 1349
 L810 1345 Q811 1338 828 1340 Q834 1340 834 1346 L836 1460
 Q836 1473 811 1475 L809 1459 C745 1457 740 1462 614 1463
 L336 1467 Q316 1467 327 1451 L360 1407 L329 1363 Q324 1356 328 1352Z`);
pack('cocoa-weave',cocoa,'120x140+82+189');
pack('cocoa-hide',cocoa,'105x68+91+1287');

// 同一坐标系输出皮面、烫印和金属件。亮线提取仅限皮面以内，外轮廓沿用原版。
// 把图案遮住的区域补成皮革纹理，保证浅色底下也不会残留棕字。
function splitClasp() {
  const width = 518, height = 140;
  const source = path.join(dir,'clasp-source.webp');
  const rgba = execFileSync('magick',[source,'-depth','8','rgba:-']);
  const hide = Buffer.from(rgba), letters = Buffer.alloc(rgba.length), paw = Buffer.alloc(rgba.length);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const i = (y*width+x)*4;
    if (!rgba[i+3]) continue;
    const d = Math.hypot(x-450,y-65);
    const metal = d < 35;
    const mark = x>=79 && x<=396 && y>=39 && y<=104;
    const stitch = !mark && !metal && x>10 && y>14 && y<129;
    if (metal) {
      rgba.copy(paw,i,i,i+4);
      paw[i+3] = Math.round(255*Math.min(1,35-d));
    } else if (mark || stitch) {
      const a = Math.max(0, Math.min(1,(rgba[i+1]-(mark ? 107 : 123))/65));
      rgba.copy(letters,i,i,i+4);
      letters[i+3] = Math.round(a*rgba[i+3]);
    }
  }
  // 金属和字样投影也从底层移除，阴影由各自的外形投下。
  for (let y=12;y<131;y++) for (let x=8;x<511;x++) {
    const i=(y*width+x)*4;
    if (!rgba[i+3]) continue;
    let fill = Math.hypot(x-450,y-66)<38 || letters[i+3]>0;
    if (!fill && x>76 && x<402 && y>=34 && y<110) {
      for(let v=-4;v<=4 && !fill;v++) for(let u=-4;u<=4;u++) {
        if (letters[i+4*(width*v+u)+3]>80) { fill=true; break; }
      }
    }
    if (fill) {
      const sample = ((40+y%57)*width+397+x%16)*4;
      rgba.copy(hide,i,sample,sample+3);
    }
  }
  for (const [name,data] of Object.entries({'clasp-hide':hide,'clasp-print':letters,'clasp-paw':paw})) {
    execFileSync('magick',['-size',width+'x'+height,'-depth','8','rgba:-','-strip','-quality','98',path.join(dir,name+'.webp')],{input:data});
  }
  fs.unlinkSync(source);
}
splitClasp();
