// 芙芙的手账 · 核心运行时（可完整启停、无痕恢复原生主题与用户自定义 CSS）
function startFufuTheme(themeSignal, initialPrefs) {
  const W = window.parent;
  const D = W.document;
  const root = D.documentElement;
  const cleanup = new W.AbortController();
  const abortAll = () => cleanup.abort();

  if (themeSignal) {
    if (themeSignal.aborted) return;
    themeSignal.addEventListener('abort', abortAll, { once: true });
  } else {
    window.addEventListener('pagehide', abortAll, { once: true });
  }

  const THEME_META = {
    sakura: '#fff3f4',
    cocoa: '#1c1917',
    midnight: '#141b29',
    sea: '#f2f8ff',
  };

  const style = D.createElement('style');
  style.id = 'fufu-theme-style';
  style.textContent = FUFU_CSS;
  D.head.append(style);

  const meta = D.querySelector('meta[name=theme-color]');
  const prevMeta = meta ? meta.getAttribute('content') : null;
  let ownMeta = null;

  const prefs = {
    theme: 'sakura',
    welcomeArt: 'walk',
    charAvatar: 'small',
    userAvatar: 'small',
    charHeight: 230,
    userHeight: 210,
    charPos: 25,
    userPos: 25,
    ...(initialPrefs || {}),
  };

  function applyPrefs(next) {
    if (next) Object.assign(prefs, next);
    const theme = Object.hasOwn(THEME_META, prefs.theme) ? prefs.theme : 'sakura';
    root.classList.add('fufu-native');
    root.dataset.fufuTheme = theme;
    root.dataset.fufuWelcomeArt = prefs.welcomeArt === 'flower' ? 'flower' : 'walk';
    root.dataset.fufuCharAvatar = prefs.charAvatar || 'small';
    root.dataset.fufuUserAvatar = prefs.userAvatar || 'small';
    root.style.setProperty('--fufu-char-avatar-h', Math.round(Number(prefs.charHeight) || 230) + 'px');
    root.style.setProperty('--fufu-user-avatar-h', Math.round(Number(prefs.userHeight) || 210) + 'px');
    root.style.setProperty('--fufu-char-avatar-pos', Math.max(0, Math.min(100, Number(prefs.charPos) || 25)) + '%');
    root.style.setProperty('--fufu-user-avatar-pos', Math.max(0, Math.min(100, Number(prefs.userPos) || 25)) + '%');
    if (meta) {
      ownMeta = THEME_META[theme];
      meta.content = ownMeta;
    }
  }

  applyPrefs(prefs);

  function on(el, type, fn, opts) {
    el?.addEventListener(type, fn, { signal: cleanup.signal, ...opts });
  }

  function onTavernEvent(name, fn) {
    if (typeof eventOn !== 'function' || typeof tavern_events === 'undefined' || !tavern_events[name]) return;
    const binding = eventOn(tavern_events[name], fn);
    cleanup.signal.addEventListener(
      'abort',
      () => {
        if (binding && typeof binding.stop === 'function') binding.stop();
        else if (typeof eventRemoveListener === 'function') eventRemoveListener(tavern_events[name], fn);
      },
      { once: true }
    );
  }

  on(D, 'fufu-prefs-change', (ev) => {
    if (ev?.detail) applyPrefs(ev.detail);
  });

  // 1. 顶栏第 8 格芙芙表情联动（抽屉打开微笑，关闭恢复）
  const personaDrawer = D.querySelector('#PersonaManagement')?.closest('.drawer');
  const personaIcon = personaDrawer?.querySelector('.drawer-icon.fa-face-smile');
  const personaContent = personaDrawer?.querySelector('.drawer-content');
  function syncFaceState() {
    if (!personaDrawer) return;
    const open =
      !!personaIcon?.classList.contains('openIcon') ||
      !!personaContent?.classList.contains('openDrawer');
    personaDrawer.classList.toggle('fufu-face-open', open);
  }
  syncFaceState();
  const faceObs = new W.MutationObserver(syncFaceState);
  if (personaIcon) faceObs.observe(personaIcon, { attributes: true, attributeFilter: ['class'] });
  if (personaContent) faceObs.observe(personaContent, { attributes: true, attributeFilter: ['class'] });

  // 2. 输入框 5 态趴趴猫 + 清爽占位提示（卸载时原样恢复原生 placeholder）
  const sendForm = D.getElementById('send_form');
  const textarea = D.getElementById('send_textarea');
  const origPlaceholder = textarea ? textarea.placeholder : '';
  const connectedText = textarea ? textarea.getAttribute('connected_text') : null;
  let catEl = null;
  let catTimer = 0;
  let generating = false;

  function syncPlaceholder() {
    if (!textarea) return;
    const cur = textarea.placeholder;
    if (cur === connectedText || /输入想发送的消息|Type a message/i.test(cur)) {
      textarea.placeholder = '写点什么…';
    }
  }
  syncPlaceholder();
  const phObs = new W.MutationObserver(syncPlaceholder);
  if (textarea) phObs.observe(textarea, { attributes: true, attributeFilter: ['placeholder'] });

  function setCatState(state, revertMs) {
    if (!catEl) return;
    W.clearTimeout(catTimer);
    catEl.dataset.fufuCat = state;
    if (revertMs > 0) {
      catTimer = W.setTimeout(() => {
        if (!generating && catEl) catEl.dataset.fufuCat = 'idle';
      }, revertMs);
    }
  }

  if (sendForm) {
    catEl = D.createElement('span');
    catEl.id = 'fufu-composer-cat';
    catEl.setAttribute('aria-hidden', 'true');
    catEl.dataset.fufuCat = 'idle';
    sendForm.append(catEl);
  }

  on(
    textarea,
    'input',
    () => {
      if (generating) return;
      if (textarea.value && textarea.value.trim().length > 0) setCatState('typing', 1600);
      else setCatState('idle', 0);
    },
    { passive: true }
  );

  onTavernEvent('GENERATION_STARTED', (type, _opts, dry) => {
    if (dry || type === 'quiet') return;
    generating = true;
    setCatState('wait', 0);
  });

  onTavernEvent('MESSAGE_RECEIVED', (_id, type) => {
    if (type === 'first_message') return;
    generating = false;
    setCatState('happy', 2400);
  });

  onTavernEvent('GENERATION_STOPPED', () => {
    const wasGenerating = generating;
    generating = false;
    if (wasGenerating) setCatState('fail', 2200);
    else setCatState('idle', 0);
  });

  onTavernEvent('GENERATION_ENDED', () => {
    if (!generating) return;
    generating = false;
    setCatState('happy', 2000);
  });

  // 3. 大头像拖动纵向裁切（角色侧 / 用户侧独立保存）
  const chat = D.getElementById('chat');
  let dragState = null;

  on(chat, 'pointerdown', (e) => {
    const img = e.target?.closest?.('.mes .avatar img');
    if (!img) return;
    const mes = img.closest('.mes');
    const isUser = mes?.getAttribute('is_user') === 'true';
    const mode = isUser ? prefs.userAvatar : prefs.charAvatar;
    if (mode !== 'large') return;
    dragState = {
      isUser,
      startY: e.clientY,
      startPos: isUser ? prefs.userPos : prefs.charPos,
      moved: false,
    };
  });

  on(
    W,
    'pointermove',
    (e) => {
      if (!dragState) return;
      const dy = e.clientY - dragState.startY;
      if (Math.abs(dy) > 4) dragState.moved = true;
      if (!dragState.moved) return;
      const nextPos = Math.max(0, Math.min(100, Math.round(dragState.startPos - dy * 0.45)));
      if (dragState.isUser) {
        prefs.userPos = nextPos;
        root.style.setProperty('--fufu-user-avatar-pos', nextPos + '%');
      } else {
        prefs.charPos = nextPos;
        root.style.setProperty('--fufu-char-avatar-pos', nextPos + '%');
      }
    },
    { passive: true }
  );

  on(W, 'pointerup', () => {
    if (!dragState) return;
    const moved = dragState.moved;
    dragState = null;
    if (moved) {
      D.dispatchEvent(
        new W.CustomEvent('fufu-avatar-pos-save', {
          detail: { charPos: prefs.charPos, userPos: prefs.userPos },
        })
      );
    }
  });

  // 4. 欢迎页手账封面增强（纤细线稿 SVG 图标 + 真实素材布贴与燕尾搭扣）
  const SPRIG_SVG =
    '<svg viewBox="0 0 28 14" fill="none" aria-hidden="true">' +
    '<path d="M2 10 Q14 9 25 5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity=".72"/>' +
    '<ellipse cx="10" cy="6.2" rx="3.1" ry="1.5" transform="rotate(-22 10 6.2)" fill="currentColor" opacity=".68"/>' +
    '<ellipse cx="17.5" cy="4.4" rx="2.9" ry="1.4" transform="rotate(-26 17.5 4.4)" fill="currentColor" opacity=".68"/>' +
    '<ellipse cx="15.5" cy="9.8" rx="2.6" ry="1.3" transform="rotate(18 15.5 9.8)" fill="currentColor" opacity=".58"/>' +
    '</svg>';

  const ICON_CHAT =
    '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M10 3.2c-4.1 0-7.2 2.7-7.2 6.2 0 1.6.7 3 1.9 4.1L3.7 16.8l3.5-1.1c.9.3 1.8.5 2.8.5 4.1 0 7.2-2.7 7.2-6.2S14.1 3.2 10 3.2Z"/>' +
    '<circle cx="7.4" cy="9.4" r=".7" fill="currentColor"/><circle cx="10" cy="9.4" r=".7" fill="currentColor"/><circle cx="12.6" cy="9.4" r=".7" fill="currentColor"/>' +
    '</svg>';

  const ICON_FRAME =
    '<svg viewBox="0 0 22 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="2" y="2" width="18" height="14" rx="2.5"/>' +
    '<circle cx="7.2" cy="6.8" r="1.4"/>' +
    '<path d="M3.5 14l4.8-4.6 3.2 3 2.7-2.6 4.3 4.2"/>' +
    '</svg>';

  const ICON_PLUG =
    '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M7.5 3.2v3.6M12.5 3.2v3.6M5.5 6.8h9v2.7a4.5 4.5 0 0 1-9 0V6.8ZM10 14v3.2"/>' +
    '</svg>';

  const ICON_CARD =
    '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="2.4" y="4" width="15.2" height="12" rx="2.2"/>' +
    '<circle cx="7.2" cy="9" r="1.6"/><path d="M5 13.4c.5-1.2 1.3-1.8 2.2-1.8s1.7.6 2.2 1.8M11.6 8.4h3.6M11.6 11.4h3.6"/>' +
    '</svg>';

  const ICON_CUBES =
    '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M10 3l4.2 2.2v4.3L10 11.7 5.8 9.5V5.2L10 3Z"/>' +
    '<path d="M5.8 9.5L2.6 11.2v4.1l3.6 1.9 3.8-2M14.2 9.5l3.2 1.7v4.1l-3.6 1.9-3.8-2V11.7"/>' +
    '</svg>';

  function syncWelcomeState() {
    const wp = chat?.querySelector(':scope > .welcomePanel');
    const isVisible = !!wp && !wp.classList.contains('hidden');
    root.classList.toggle('fufu-welcome-open', isVisible);
    if (!wp) return;

    const headerTitle = wp.querySelector(':scope > .welcomeHeaderTitle');
    if (headerTitle && !headerTitle.querySelector('#fufu-welcome-hero')) {
      const hero = D.createElement('div');
      hero.id = 'fufu-welcome-hero';
      hero.setAttribute('aria-hidden', 'true');
      hero.innerHTML =
        '<div class="fufu-hero-art">' +
        '<svg class="fufu-hero-sparkles" viewBox="0 0 220 178" fill="none">' +
        '<path d="M16 68a10 10 0 1 0 11 14 8 8 0 1 1-11-14Z" fill="#ffd978" stroke="#c88c34" stroke-width="1.4"/>' +
        '<path d="M12 100c1-4 1.5-4.5 5-5-3.5-.5-4-1-5-5-1 4-1.5 4.5-5 5 3.5.5 4 1 5 5Z" fill="#ffd978" stroke="#c88c34" stroke-width="1"/>' +
        '<path d="M206 58c1-4 1.5-4.5 5-5-3.5-.5-4-1-5-5-1 4-1.5 4.5-5 5 3.5.5 4 1 5 5Z" fill="#ffd978" stroke="#c88c34" stroke-width="1"/>' +
        '</svg></div>' +
        '<div class="fufu-hero-title">芙芙的手账</div>' +
        '<div class="fufu-title-flourish">' +
        '<svg viewBox="0 0 240 24" fill="none">' +
        '<path d="M10 10 C30 22, 82 14, 120 12 C158 14, 210 22, 230 10" stroke="var(--accent)" stroke-width="1.4" stroke-linecap="round" opacity=".72"/>' +
        '</svg></div>';
      headerTitle.prepend(hero);
    }

    const shortcuts = wp.querySelector(':scope > .welcomeHeader > .welcomeShortcuts');
    if (shortcuts && !shortcuts.querySelector('#fufu-all-chats-btn')) {
      const allBtn = D.createElement('button');
      allBtn.id = 'fufu-all-chats-btn';
      allBtn.type = 'button';
      allBtn.textContent = '全部记录 ›';
      allBtn.addEventListener(
        'click',
        () => {
          const expanded = wp.classList.toggle('fufu-expanded-chats');
          allBtn.textContent = expanded ? '收起记录 ▴' : '全部记录 ›';
          const nativeMore = wp.querySelector('.recentChatList > .showMoreChats');
          if (expanded && nativeMore && !nativeMore.classList.contains('rotated')) {
            nativeMore.click();
          }
        },
        { signal: cleanup.signal }
      );
      shortcuts.append(allBtn);
    }

    if (!wp.querySelector('#fufu-welcome-pocket')) {
      const pocket = D.createElement('div');
      pocket.id = 'fufu-welcome-pocket';
      pocket.innerHTML =
        '<svg class="fufu-pocket-curve" viewBox="0 0 320 28" preserveAspectRatio="none" aria-hidden="true">' +
        '<path d="M0 28 L0 8 Q0 0 10 2 Q160 18 310 2 Q320 0 320 8 L320 28 Z" fill="var(--pocket-bg)"/>' +
        '<path d="M0.6 28 L0.6 8 Q0.6 0.6 10 2.4 Q160 18.2 310 2.4 Q319.4 0.6 319.4 8 L319.4 28" fill="none" stroke="var(--pocket-border)" stroke-width="1.2"/>' +
        '<path d="M7 28 L7 12 Q7 6 14 7.5 Q160 22 306 7.5 Q313 6 313 12 L313 28" fill="none" stroke="var(--pocket-stitch)" stroke-width="1.1" stroke-dasharray="4 3.5"/>' +
        '</svg>' +
        '<i class="fufu-pocket-lace" aria-hidden="true"></i>' +
        '<i class="fufu-rivet fufu-rivet-l" aria-hidden="true"></i>' +
        '<i class="fufu-rivet fufu-rivet-r" aria-hidden="true"></i>' +
        '<div class="fufu-pocket-hint">' +
        SPRIG_SVG +
        '<span>点击照片继续聊天</span>' +
        '<span style="transform:scaleX(-1);display:inline-flex">' +
        SPRIG_SVG +
        '</span></div>' +
        '<div class="fufu-pocket-main">' +
        '<button type="button" class="fufu-pill-btn fufu-temp-btn" data-fufu-action="temp">' + ICON_CHAT + '<span>临时聊天</span></button>' +
        '<button type="button" id="fufu-welcome-clasp" data-fufu-action="chars">' + ICON_FRAME + '<span>选角色 ›</span></button>' +
        '</div>' +
        '<div class="fufu-pocket-shortcuts">' +
        '<button type="button" class="fufu-pill-btn" data-fufu-action="api">' + ICON_PLUG + '<span>API 连接</span></button>' +
        '<button type="button" class="fufu-pill-btn" data-fufu-action="chars">' + ICON_CARD + '<span>角色管理</span></button>' +
        '<button type="button" class="fufu-pill-btn" data-fufu-action="ext">' + ICON_CUBES + '<span>扩展</span></button>' +
        '</div>';

      pocket.addEventListener(
        'click',
        (ev) => {
          const btn = ev.target?.closest?.('[data-fufu-action]');
          if (!btn) return;
          const act = btn.dataset.fufuAction;
          if (act === 'temp') wp.querySelector('.openTemporaryChat')?.click();
          else if (act === 'chars') D.getElementById('rightNavDrawerIcon')?.click();
          else if (act === 'api') D.getElementById('API-status-top')?.click();
          else if (act === 'ext') D.querySelector('#extensions-settings-button .drawer-icon')?.click();
        },
        { signal: cleanup.signal }
      );
      wp.append(pocket);
    }
  }
  syncWelcomeState();

  const chatObs = new W.MutationObserver(() => syncWelcomeState());
  if (chat) chatObs.observe(chat, { childList: true });

  // 5. 世界书猫耳灯状态同步
  const wiList = D.getElementById('world_popup_entries_list');
  function syncWorldLamps() {
    if (!wiList) return;
    for (const entry of wiList.querySelectorAll('.world_entry')) {
      const sel = entry.querySelector('select[name="entryStateSelector"]');
      if (!sel) continue;
      entry.dataset.fufuLamp = String(sel.value || '') === 'constant' ? 'constant' : 'selective';
    }
  }
  const wiObs = new W.MutationObserver(syncWorldLamps);
  if (wiList) {
    syncWorldLamps();
    wiObs.observe(wiList, { childList: true, subtree: true });
    on(wiList, 'change', syncWorldLamps, { passive: true });
  }

  // 6. 完整无痕卸载清理
  cleanup.signal.addEventListener(
    'abort',
    () => {
      W.clearTimeout(catTimer);
      faceObs.disconnect();
      phObs.disconnect();
      chatObs.disconnect();
      wiObs.disconnect();
      if (textarea && textarea.placeholder === '写点什么…') {
        textarea.placeholder = origPlaceholder || connectedText || '';
      }
      catEl?.remove();
      D.getElementById('fufu-welcome-hero')?.remove();
      D.getElementById('fufu-all-chats-btn')?.remove();
      D.getElementById('fufu-welcome-pocket')?.remove();
      chat?.querySelector(':scope > .welcomePanel')?.classList.remove('fufu-expanded-chats');
      personaDrawer?.classList.remove('fufu-face-open');
      if (wiList) {
        for (const entry of wiList.querySelectorAll('.world_entry[data-fufu-lamp]')) {
          delete entry.dataset.fufuLamp;
        }
      }
      style.remove();
      root.classList.remove('fufu-native', 'fufu-welcome-open');
      delete root.dataset.fufuTheme;
      delete root.dataset.fufuWelcomeArt;
      delete root.dataset.fufuCharAvatar;
      delete root.dataset.fufuUserAvatar;
      root.style.removeProperty('--fufu-char-avatar-h');
      root.style.removeProperty('--fufu-user-avatar-h');
      root.style.removeProperty('--fufu-char-avatar-pos');
      root.style.removeProperty('--fufu-user-avatar-pos');
      if (meta && ownMeta && meta.content === ownMeta) {
        if (prevMeta === null) meta.removeAttribute('content');
        else meta.content = prevMeta;
      }
    },
    { once: true }
  );
}
