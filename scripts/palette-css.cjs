// 派生日间色沿用樱粉的结构，直接从七个印花色生成控件和聊天令牌。
module.exports = function dayPalette(key, p) {
  const [cloth, bag, ink, seam, accent, edge, white] = p.print.map(x => '#'+x);
  const rgb = h => h.slice(1).match(/../g).map(v=>parseInt(v,16));
  const mix = (a,b,k) => '#'+rgb(a).map((v,i)=>Math.round(v*k+rgb(b)[i]*(1-k)).toString(16).padStart(2,'0')).join('');
  const light = mix(bag,'#ffffff',.36), muted=mix(ink,cloth,.65), link=mix(ink,accent,.52);
  const props = {
    paper:p.surface,'paper-alt':light,'card-bg':light+'f5',ink,'ink-muted':muted,
    accent:link,'accent-deep':edge,'accent-soft':accent,soft:cloth,seam,line:seam+'70','line-strong':seam+'bb',
    'composer-bg':light,'composer-border':seam,'composer-divider':seam,
    'shadow-soft':'0 3px 10px '+ink+'20','sticker-shadow':'drop-shadow(0 2px 3px '+ink+'38)',
    'badge-bg':cloth,'quote-color':link,'em-color':muted,
    'book-cover-1':cloth,'book-cover-2':bag,'book-edge-outer':seam,
    'book-spine-crease':ink+'38','book-stitch':seam,'book-page-1':light,'book-page-2':cloth,
    'cover-btn-bg':bag,'cover-btn-border':seam,'pill-bg':light,'pill-border':seam,
    'pocket-stitch':seam,'polaroid-bg':light,'polaroid-ink':ink,
    'fufu-svg-line':'svg-themed[clothesline,'+key+']','fufu-svg-btn':'svg-themed[toggle-button,'+key+']',
    'fufu-hand-edge':'svg-themed[hand-edge,'+key+']'
  };
  const smart={BodyColor:ink,EmColor:muted,UnderlineColor:link,QuoteColor:link,BlurTintColor:p.surface,
    ChatTintColor:p.surface,UserMesBlurTintColor:bag,BotMesBlurTintColor:p.surface,BorderColor:seam,
    ShadowColor:ink,FastUIBGColor:p.surface};
  const opacity={UserMesBlurTintColor:.94,BotMesBlurTintColor:0,ShadowColor:.12,BorderColor:.55};
  for(const [k,c] of Object.entries(smart)) props['SmartTheme'+k]='rgba('+rgb(c).join(', ')+', '+(opacity[k]??1)+') !important';
  rgb(link).forEach((v,i)=>props['SmartThemeCheckboxBgColor'+'RGB'[i]]=v+' !important');
  const sheet={bg:bag,alt:light,ink,muted,accent:link,soft:cloth,line:seam};
  const css=(map,prefix='')=>Object.entries(map).map(([k,v])=>'--'+prefix+k+':'+v+';').join('');
  return {
    svg:{base:cloth,outline:ink,seam,highlight:white,accent},
    root:'html.fufu-native[data-fufu-theme][data-fufu-palette="'+key+'"]{'+css(props)+'}',
    sheet:'#fufu-control-sheet[data-sheet-theme="'+key+'"]{'+css(sheet,'fufu-sheet-')+'}'
  };
};
