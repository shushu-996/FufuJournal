// 直接拼放原稿和酒馆截图的局部，按宽度等比例缩放。
const {execFileSync}=require('node:child_process');
const path=require('node:path');
process.chdir(path.resolve(__dirname,'..'));
function board(size) {
  const args=['-size',size,'xc:#f6f3ef','-font','C:/Windows/Fonts/msyhbd.ttc','-pointsize','28','-fill','#3f332d'];
  return {
    title:(x,y,text)=>args.push('-annotate','+'+x+'+'+y,text),
    crop:(file,region,x,y,width)=>args.push('(',file+'.png','-crop',region,'+repage','-resize',width+'x',')','-geometry','+'+x+'+'+y,'-composite'),
    save:name=>execFileSync('magick',[...args,'实机/'+name+'.png'])
  };
}
const night=board('1660x886');
for(const [i,label,id] of [[0,'暖黑','cocoa'],[1,'午夜蓝','midnight']]){
  const y=i*435, ref='Fufu3/screens/0'+(i+2)+'-'+label+'欢迎', live='实机/'+id;
  night.title(24,y+42,label+'  ·  V3 原稿');
  night.title(842,y+42,label+'  ·  酒馆截图');
  night.crop(ref,'841x149+0+0',24,y+68,794);
  night.crop(live,'722x140+0+0',842,y+61,794);
  night.crop(ref,'775x165+34+1125',24,y+231,794);
  night.crop(live,'660x142+31+1050',842,y+231,794);
}
night.save('夜间原稿与新版');
const day=board('1376x658');
for(const [i,label,id] of [[0,'樱粉','361'],[1,'海盐蓝','sea'],[2,'薄荷绿（测试色）','薄荷绿-换色验证']]){
  const x=22+i*452, live='实机/'+id;
  day.title(x,41,label);
  day.crop(live,'180x87+522+155',x+92,64,248);
  day.crop(live,'255x89+425+830',x+24,204,384);
  day.crop(live,'223x85+81+1224',x+39,373,354);
  day.crop(live,'604x95+59+1329',x,554,432);
}
day.save('日间按钮对照');
