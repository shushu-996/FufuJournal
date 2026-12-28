// V3 口袋在母版坐标中分层。日间原件不重采样，夜间保留同一根滚边和原有绣线。
const {execFileSync} = require('node:child_process');
const path = require('node:path');

module.exports = function exportPocket(source, dir) {
  const w=1184, h=539, size=w+'x'+h;
  const run=args=>execFileSync('magick',args,{maxBuffer:w*h*5});
  if (run(['identify','-format','%wx%h',source]).toString()!==size) throw Error('请按新版口袋校正卷边坐标');
  const raw=run([source,'-depth','8','rgba:-']);
  const body=Buffer.from(raw), trim=Buffer.alloc(raw.length), studs=Buffer.alloc(raw.length);
  const piping=run(['-size',size,'xc:black','-fill','white','-stroke','none','-draw',
    "path 'M8 10H116V36 C111 23 36 40 34 74 C32 112 119 133 232 129 Q592 112 952 129 C1065 133 1152 112 1150 74 C1148 40 1073 23 1068 36 V10 H1176 V76 Q1168 134 1033 146 C890 156 742 140 592 140 C442 140 294 156 151 146 Q16 134 8 76Z'",
    '-depth','8','gray:-']);
  const clamp=x=>Math.max(0,Math.min(1,x));
  const mix=(a,b,t)=>Math.round(a+(b-a)*clamp(t));
  for(let x=0;x<w;x++) {
    const side=Math.min(x,w-1-x);
    // 逐列沿蕾丝底部的投影找波峰和波谷，透孔由线材与衬底的蓝通道差分开。
    const offset=4*Math.cos((x-210)*Math.PI/380);
    const limit=side<94 ? 159 : 177+offset;
    let bottom=limit, min=256;
    for(let y=Math.round(limit)-9;y<=limit+6;y++) {
      const b=raw[4*(w*y+x)+2];
      if(b<min){min=b;bottom=y;}
    }
    for(let y=0;y<=202;y++) {
      const i=y*w+x, k=4*i, alpha=raw[k+3];
      if (!alpha) continue;
      const distance=Math.hypot(x-(x<w/2?58.25:1125.6),y-145.6);
      const metal=clamp(17.4-distance);
      if(metal) {
        raw.copy(studs,k,k,k+4);
        studs[k+3]=Math.round(metal*alpha);
      }
      const roll=piping[i]/255;
      const cord=side>54 && y>=131+offset && y<=bottom ?
        clamp((raw[k+2]-177)/38)*clamp((bottom-y)/2.5) : 0;
      const opacity=clamp(Math.max(roll,cord)*(1-metal));
      if(opacity) {
        raw.copy(trim,k,k,k+4);
        trim[k+3]=Math.round(opacity*alpha);
      }
      // 覆盖原缝带和铆钉投影，镂空处只露出连续袋布。保留两侧纵向针脚。
      if (side>40 && y>=119) {
        const sample=4*((y+128)*w+x);
        const t=clamp((y-119)/7)*clamp((202-y)/10);
        for(let j=0;j<3;j++) body[k+j]=mix(raw[k+j],raw[sample+j],t);
      } else if (y<128 && side>14) {
        // 卷边下仅保留内衬的缓变明暗，防止针脚映成亮斑。
        for(let j=0;j<3;j++) body[k+j]=Math.max(body[k+j],j===1?194:155);
      }
    }
  }
  // 封住绣线内部不足一针宽的针孔，大的镂空保留。只处理透明度，不扩张轮廓。
  const matte=execFileSync('magick',['-size',size,'-depth','8','rgba:-','-alpha','extract',
    '-morphology','Close','Disk:3','-blur','0x0.65','-depth','8','gray:-'],{input:trim});
  for(let y=116;y<188;y++) for(let x=36;x<w-36;x++) {
    const i=y*w+x, k=4*i, side=Math.min(x,w-1-x);
    // 将两端的最后一针收在铆钉下，避免方形断口。
    const tuck=clamp(1.1-Math.hypot((side-68)/15,(y-142)/20))*5;
    const alpha=Math.min(255,Math.max(mix(trim[k+3],matte[i],.82),Math.round(tuck*255)));
    if(alpha>trim[k+3]) {
      const added=1-trim[k+3]/alpha;
      for(let j=0;j<3;j++) trim[k+j]=mix(trim[k+j],[232,205,173][j],added);
    }
    trim[k+3]=alpha;
  }
  for(const [name,data] of Object.entries({'bag-cloth':body,'bag-trim':trim,'bag-studs':studs})) {
    execFileSync('magick',['-size',size,'-depth','8','rgba:-','-strip','-quality','96',path.join(dir,name+'.webp')],{input:data});
  }
};
