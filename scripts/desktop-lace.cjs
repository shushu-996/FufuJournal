// V3 袋口原件的坐标系。每一针沿卷边的切线旋转，两端收在铆钉下。
module.exports = function desktopLace(){
  const count=24, step=(1126-58)/count;
  function edge(x) {
    const s=Math.min(x,1184-x);
    return 142-4.8*Math.cos((x-592)*Math.PI/390)-16*Math.exp(-(s-58)/40);
  }
  const loops=[];
  for(let i=0;i<count;i++) {
    const x=58+(i+.5)*step;
    const angle=Math.atan((edge(x+step/2)-edge(x-step/2))/step)*180/Math.PI;
    loops.push(`<use href="#loop" transform="translate(${x.toFixed(2)} ${edge(x).toFixed(2)}) rotate(${angle.toFixed(2)})"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1184 539" preserveAspectRatio="none" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <defs>
      <path id="loop" d="M-23 0 H23 M-23 6 H23 M-23 9 C-16 35 16 35 23 9 M-23 10 Q-16 5 -12 12 Q0 27 12 12 Q16 5 23 10 M-15 16 Q0 -1 15 16 M-22 14 Q-22 23 -17 22 Q-18 28 -11 27 Q-9 33 -4 30 Q0 36 4 30 Q9 33 11 27 Q18 28 17 22 Q22 23 22 14"/>
      <g id="thread">${loops.join('')}</g>
    </defs>
    <use href="#thread" stroke="#8d502f" opacity=".31" stroke-width="8" y="3"/>
    <use href="#thread" stroke="#e9c3a0" stroke-width="6.4"/>
    <use href="#thread" stroke="#ffefdb" stroke-width="5.4"/>
    <use href="#thread" stroke="#fffdf3" stroke-width="2.3" y="-1"/>
    <use href="#thread" stroke="#fff" stroke-width="1.6" stroke-dasharray="1.5 4.3" y="-1.6"/>
  </svg>`;
};
