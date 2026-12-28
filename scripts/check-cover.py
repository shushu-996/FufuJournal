from pathlib import Path
import json,sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=root/'实机'
out.mkdir(exist_ok=True)
code=json.loads((root/'芙芙的手账-双端试读.json').read_text('utf8'))['content'].split('\n// 芙芙的手账 · 小魔棒控制面板')[0]
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 desktop='--desktop' in sys.argv
 hidpi=desktop and '--hidpi' in sys.argv
 page=b.new_page(viewport=dict(width=1440,height=900) if desktop else dict(width=361,height=844),device_scale_factor=1 if desktop and not hidpi else 2,locale='zh-CN',has_touch=not desktop,is_mobile=not desktop,service_workers='block')
 page.on('pageerror',lambda e:print(str(e)[:100]))
 names=['白川律','夏知遥','陆星野','很长的测试名字','桃子','六月','小雨','夏天','九月','冬天']
 page.goto('http://127.0.0.1:8000/',wait_until='domcontentloaded')
 page.wait_for_selector('#chat > .welcomePanel',timeout=15000)
 page.wait_for_timeout(3800)
 page.evaluate("""()=>{document.querySelectorAll("#fufu-theme-style,#fufu-print-colors,#fufu-composer-cat,#fufu-welcome-hero,#fufu-page-edges,#fufu-cover-seam,#fufu-all-chats-btn,#fufu-welcome-pocket").forEach(e=>e.remove())}""")
 page.evaluate(r"""code=>{window.stopTest=new AbortController();new Function(code+'\nstartFufuTheme(window.stopTest.signal,{})')()}""",code)
 page.wait_for_timeout(400)
 # Only use sample names and artwork in saved captures.
 import base64
 # Reference portrait windows for visual comparison only. No fixture data is installed.
 source=base64.b64encode((root/'Fufu3/screens/01-樱粉欢迎.png').read_bytes()).decode()
 art=[]
 for x,y,angle in [(206,1006,9.5),(444,990,0),(679,1008,-8.5)]:
  svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-99 -94 198 188"><image href="data:image/png;base64,{source}" width="887" height="1774" transform="rotate({angle}) translate({-x} {-y})"/></svg>'
  art.append('data:image/svg+xml;base64,'+base64.b64encode(svg.encode()).decode())
 page.evaluate("""([art,names])=>document.querySelectorAll('.recentChat').forEach((e,i)=>{
 e.querySelector('.characterName').textContent=names[i%names.length];
 e.querySelectorAll('img').forEach(img=>img.src=art[i%3]);
 e.querySelectorAll('.chatName span,.chatMessage').forEach(x=>x.textContent='示例')
 })""",[art,names])
 common={}
 def shot(name):
  assert page.locator("#fufu-theme-style").count()==1
  page.wait_for_timeout(300)
  print(name,page.evaluate("""()=>[...document.querySelectorAll('#chat,.welcomePanel,.welcomeHeaderTitle,.welcomeHeader,.welcomeRecent,#fufu-welcome-pocket,#send_form')].map(e=>{let r=e.getBoundingClientRect();return [e.id||e.className,...[r.x,r.y,r.width,r.height,e.scrollHeight-e.clientHeight].map(Math.round)]})"""))
  hits=page.evaluate("""()=>[...document.querySelectorAll('#top-settings-holder > .drawer > .drawer-toggle > .drawer-icon, #fufu-welcome-pocket button, .recentChatList > .recentChat, #fufu-all-chats-btn')].filter(e=>e.checkVisibility({visibilityProperty:true})).filter(e=>{
   const r=e.getBoundingClientRect()
   return !e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }).map(e=>e.id||e.className)""")
  assert not hits,hits
  assert page.locator('#fufu-composer-cat').is_hidden()
  layers=page.evaluate("""()=>{
   const style=(s,p=null)=>getComputedStyle(document.querySelector(s),p)
   const c='#fufu-welcome-clasp'
   const icons=[...document.querySelectorAll('#top-settings-holder > .drawer > .drawer-toggle > .drawer-icon')].filter(e=>getComputedStyle(e).backgroundImage!='none')
   return [style(c,'::before').backgroundImage,style(c,'::after').backgroundImage,
    style('.fufu-clasp-print','::before').maskImage,style('.fufu-pocket-shortcuts','::after').backgroundImage,
    style('.fufu-sewn-lace',innerWidth>768?'::after':null).backgroundImage,icons.filter(e=>getComputedStyle(e).filter.includes('255, 255, 255')).length]
  }""")
  assert layers[-1]>=9 and all(x!='none' for x in layers[:-1]),name
  assert common.setdefault('parts',layers[:4])==layers[:4],name
  night=page.locator('html.fufu-night').count()
  assert common.setdefault(('trim',night),layers[4])==layers[4],name
  materials=page.evaluate("""()=>{
   const read=(sel,p)=>getComputedStyle(document.querySelector(sel),p);
   const front=read('#fufu-welcome-pocket','::before'),back=read('.welcomeRecent','::after');
   return [read('.fufu-hero-art').backgroundImage,front.backgroundImage===back.backgroundImage,
     front.clipPath,front.filter.includes('fufu-dye-hide'),back.filter.includes('fufu-dye-lining'),
     read('#leftNavDrawerIcon').filter.includes('fufu-aged-ink')]
  }""")
  assert common.setdefault('art',materials[0])==materials[0] and materials[1],name
  assert common.setdefault('cut',materials[2])==materials[2] and materials[3:]==[bool(night)]*3,name
  if night:
   assert page.evaluate('''()=>{
    const style=(s,p)=>getComputedStyle(document.querySelector(s),p)
    const trim=style('.fufu-sewn-lace',innerWidth>768?'::before':null), studs=style('.fufu-pocket-shortcuts','::before')
    return trim.backgroundImage===style('.welcomeRecent','::before').backgroundImage &&
      new Set([trim.backgroundImage,studs.backgroundImage,style('#fufu-welcome-pocket','::before').backgroundImage]).size===3 &&
      (innerWidth>768 || trim.maskImage==='none') && studs.maskImage==='none' && trim.filter.includes('fufu-dye-thread')
   }'''),name
  if not night and page.locator("html.fufu-dyed").count():
   fills=page.evaluate("""()=>['#fufu-all-chats-btn','.fufu-temp-btn','.recentChatsSettings','.hideRecentChats'].map(s=>getComputedStyle(document.querySelector(s)).backgroundColor)""")
   assert len(set(fills))==1,fills
   print('Day buttons',name,fills[0])
  if name=='sea':
   shadows=page.evaluate("""()=>['.welcomePanel','#fufu-page-edges','#fufu-welcome-clasp','#send_form'].map(s=>{
    const strap=s.endsWith('clasp'), css=getComputedStyle(document.querySelector(s),strap?'::before':null)
    return strap?css.filter:css.boxShadow
   })""")
   assert all(('35, 65, 104' in s or '0.137255 0.254902 0.407843' in s) for s in shadows),shadows
   print('sea shadows',shadows)

  assert page.locator('#chat').evaluate('e=>e.scrollHeight-e.clientHeight')==0
  if desktop:
   assert 'image/svg+xml' in layers[4]
   print('PC pocket width',page.locator('#fufu-welcome-pocket').evaluate("e=>getComputedStyle(e,'::before').width"))
  page.screenshot(path=out/(name+('-2x' if hidpi else '')+'.png'))
 if desktop:
  shot('1440')
  page.evaluate('''()=>document.dispatchEvent(new CustomEvent("fufu-prefs-change",{detail:{theme:"cocoa"}}))''')
  shot('cocoa-1440')
  for theme in ['sea','midnight']:
   page.evaluate('''t=>document.dispatchEvent(new CustomEvent("fufu-prefs-change",{detail:{theme:t}}))''',theme)
   shot(theme+'-1440')
  sys.exit()
 shot('361')
 page.set_viewport_size(dict(width=444,height=888))
 shot("sakura-reference")
 for w,h in [(422,844),(320,650),(390,844)]:
  page.set_viewport_size(dict(width=w,height=h))
  shot(str(w))
 page.set_viewport_size(dict(width=361,height=844))
 page.wait_for_timeout(350)
 page.locator('#fufu-all-chats-btn').click()
 page.wait_for_timeout(500)
 assert page.locator('.recentChat:visible').count()==page.locator('.recentChat').count()
 print('expanded',page.locator('.recentChat:visible').count())
 page.locator('#fufu-all-chats-btn').click()
 assert page.locator('.recentChat:visible').count()==3
 for btn,drawer in [('chars','#right-nav-panel'),('api','#rm_api_block'),('ext','#rm_extensions_block')]:
  page.locator('[data-fufu-action='+btn+']').first.click(timeout=2000)
  page.wait_for_timeout(500)
  assert page.locator(drawer).is_visible(),btn
  print(btn,"OK")
  page.keyboard.press('Escape')
  page.wait_for_timeout(400)

 for theme in ['cocoa','midnight','sea']:
  page.evaluate('''t=>{document.activeElement.blur(); document.dispatchEvent(new CustomEvent("fufu-prefs-change",{detail:{theme:t}}))}''',theme)
  shot(theme)
  if theme=='cocoa':
   for w,h in [(320,650),(422,844)]:
    page.set_viewport_size(dict(width=w,height=h))
    shot('cocoa-'+str(w))
   page.set_viewport_size(dict(width=361,height=844))
   page.get_by_role('button',name='选角色',exact=True).click(timeout=2500)
   page.wait_for_selector('#right-nav-panel',state='visible',timeout=2500)
   page.keyboard.press('Escape')
   page.wait_for_timeout(500)
   print('cocoa clasp OK')
  print(theme,page.locator('#chat').evaluate('e=>e.scrollHeight-e.clientHeight'))
 page.evaluate("()=>{document.dispatchEvent(new CustomEvent('fufu-prefs-change',{detail:{theme:'sakura'}})); document.querySelector('.welcomePanel').classList.add('recentHidden')}")
 assert page.locator('.showRecentChats').is_visible() and not page.locator('.hideRecentChats').is_visible()
 page.evaluate("()=>{document.querySelector('.welcomePanel').classList.remove('recentHidden');window.stopTest.abort()}")
 assert not page.locator('#fufu-welcome-hero,#fufu-welcome-pocket,#fufu-all-chats-btn,#fufu-theme-style,#fufu-page-edges,#fufu-cover-seam,#fufu-print-colors').count()
 page.evaluate('''()=>{document.querySelectorAll('.recentChat:not(:first-child),.showMoreChats').forEach(e=>e.remove())}''')
 page.evaluate(r"""code=>{window.stopTest=new AbortController();new Function(code+'\nstartFufuTheme(window.stopTest.signal,{})')()}""",code)
 shot('single')
 page.evaluate('()=>window.stopTest.abort()')
 page.evaluate('''()=>{document.querySelector('.recentChatList').innerHTML='<div class="noRecentChat">暂无最近聊天</div>'}''')
 page.evaluate(r"""code=>{window.stopTest=new AbortController();new Function(code+'\nstartFufuTheme(window.stopTest.signal,{})')()}""",code)
 assert '第一页' in page.locator('.fufu-pocket-hint').inner_text()
 shot('empty')
 page.evaluate("()=>document.querySelector('.welcomePanel').remove()")
 page.wait_for_selector('#fufu-composer-cat',state='visible',timeout=2500)
 assert page.locator('#fufu-composer-cat').count()==1
 print('chat cat OK')
