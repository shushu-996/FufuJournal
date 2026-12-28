// 控制封面的染色，不改宿主图片。樱粉直接使用原色，其它配色共用同一张印花。
// 每行依次为 封面、袋面、文字、缝线、搭扣、搭扣暗边、搭扣字色。
function createFufuPrint(document, root) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'fufu-print-colors';
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none;overflow:hidden';
  document.body.append(svg);
  let active;
  // 原稿的绿色通道能分开褐色字、粉色织物与浅色高光。通过分段渐变保留细纹。
  function gradient(id, stops) {
    const rows = stops.map(([n, hex]) => [n, hex.match(/../g).map(c => parseInt(c,16))]);
    const channels = ['R','G','B'].map((channel, k) => {
      const values = Array.from({length: 65}, (_, i) => {
        const x = i * 255 / 64;
        const j = rows.findIndex(([n]) => n >= x);
        if (!j) return (rows[0][1][k] / 255).toFixed(3);
        const [lo, a] = rows[j-1], [hi, b] = rows[j];
        return ((a[k] + (b[k]-a[k]) * (x-lo)/(hi-lo)) / 255).toFixed(3);
      });
      return '<feFunc'+channel+' type="table" tableValues="'+values.join(' ')+'"/>';
    });
    return '<filter id="fufu-dye-'+id+'" color-interpolation-filters="sRGB">' +
      '<feColorMatrix values="0 1 0 0 0  0 1 0 0 0  0 1 0 0 0  0 0 0 1 0"/>' +
      '<feComponentTransfer>'+channels.join('')+'</feComponentTransfer></filter>';
  }
  function apply(theme) {
    if (theme === active) return;
    active = theme;
    const palette = FUFU_PALETTES[theme].print;
    root.classList.toggle('fufu-dyed', !!palette);
    const night = ['cocoa','midnight'].includes(theme);
    root.classList.toggle('fufu-night', night);
    const [cloth, surface, ink, seam, ribbon, edge, white] = palette ||
      ['fcd6db','ffecdf','762e21','df8785','ee7286','9f3546','fff8ef'];
    const paper = night ? surface : 'ffecdf';
    const tint = (color, n) => color.match(/../g).map(c =>
      Math.max(0,Math.min(255,parseInt(c,16)+n)).toString(16).padStart(2,'0')).join('');
    // 题字仅取油墨，消除原稿底色。亮色和暗色的高光都保留在纸面上。
    const [r,g,b] = ink.match(/../g).map(c => parseInt(c,16)/255);
    // 夜间线材直接取暖米色阶。贴纸单独压暗纸白，保留蓝色和红色油墨。
    const print = theme === 'midnight'
      ? '.93 .045 .015 0 0  .035 .87 .025 0 0  .025 .05 .79 0 0'
      : '.83 .13 .04 0 0  .10 .78 .04 0 0  .105 .13 .56 0 0';
    const aged = night ? gradient('thread', theme === 'midnight'
      ? [[0,'382638'],[177,'72584e'],[211,'997f73'],[234,'bda392'],[247,'dfc8b8'],[255,'f2dfcf']]
      : [[0,'3b2014'],[177,'79513c'],[211,'9d775d'],[234,'c6a384'],[247,'ebd2b9'],[255,'fff3e2']]) +
      `<filter id="fufu-aged-ink" color-interpolation-filters="sRGB">
        <feColorMatrix values="${print}  0 0 0 1 0"/>
      </filter>` : '';
    svg.innerHTML = '<defs>' + aged +
      `<filter id="fufu-dye-ink" color-interpolation-filters="sRGB">
        <feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  0 -2.25 0 1.83 0"/>
      </filter>` +
      gradient('label', [[0,ink],[73,ink],[136,seam],[189,tint(cloth,-22)],[214,tint(cloth,-5)],[232,tint(cloth,13)],[255,'ffffff']]) +
      gradient('hide', [[0,seam],[162,seam],[186,tint(paper,15)],[204,tint(paper,-14)],[234,paper],[255,tint(paper,20)]]) +
      gradient('lining', [[0,tint(paper,-27)],[190,tint(paper,-15)],[218,tint(paper,10)],[255,tint(paper,34)]]) +
      gradient('spine', [[0,tint(cloth,-35)],[169,tint(cloth,-22)],[197,cloth],[224,tint(cloth,31)],[255,tint(cloth,45)]]) +
      gradient('accessory', [[0,ink],[65,edge],[128,ribbon],[180,seam],[226,cloth],[255,'ffffff']]) +
      gradient('strap', night
        ? [[0,tint(edge,-24)],[37,edge],[74,ribbon],[101,tint(ribbon,29)],[140,tint(ribbon,59)],[255,white]]
        : [[0,edge],[38,tint(ribbon,-31)],[68,ribbon],[105,tint(ribbon,26)],[155,tint(ribbon,52)],[255,white]]) +
      '</defs>';
  }
  return {apply, remove() { svg.remove(); root.classList.remove('fufu-dyed','fufu-night'); }};
}
