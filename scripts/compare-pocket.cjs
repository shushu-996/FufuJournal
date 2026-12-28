// 只排版已保存的酒馆截图。四个视口均为 361×844，DPR 2，不调色、不锐化。
const {execFileSync}=require('node:child_process');
const path=require('node:path');
const out=path.resolve(__dirname,'../实机');
const colors=[['361','樱粉','#f6a7af'],['sea','海盐蓝','#85aed5'],['cocoa','暖黑','#805237'],['midnight','午夜蓝','#364c7b']];
function compare(detail) {
  const args=['-size',detail?'1392x2000':'1392x1510','xc:#f7f5f1','-font','C:/Windows/Fonts/msyhbd.ttc','-pointsize','28'];
  for (let i=0;i<4;i++) {
    const [file,label,swatch]=colors[i];
    const x=36,y=detail?i*496+17:i*374+17;
    args.push('-fill',swatch,'-draw',`circle ${x+12},${y+16} ${x+23},${y+16}`,
      '-fill','#382f2c','-annotate',`+${x+38}+${y+26}`,label);
    const crops=detail?[[31,1090,162,104,0],[529,1090,162,104,672]]:[[31,1045,660,150,0]];
    for(const [left,top,w,h,offset] of crops) {
      args.push('(',path.join(out,file+'.png'),'-crop',`${w}x${h}+${left}+${top}`,'+repage',
        '-filter','Triangle','-resize',detail?'400%':'200%',')','-geometry',`+${x+offset}+${y+43}`,'-composite');
    }
  }
  execFileSync('magick',[...args,path.join(out,detail?'金扣转角-四倍.png':'袋口四色-两倍.png')]);
}
compare(false);
compare(true);
