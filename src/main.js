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

  const style = D.createElement('style');
  style.id = 'fufu-theme-style';
  style.textContent = FUFU_CSS;
  D.head.append(style);

  const print = createFufuPrint(D, root);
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
    const theme = Object.hasOwn(FUFU_PALETTES, prefs.theme) ? prefs.theme : 'sakura';
    root.classList.add('fufu-native');
    root.dataset.fufuTheme = FUFU_PALETTES[theme].base;
    root.dataset.fufuPalette = theme;
    print.apply(theme);
    root.dataset.fufuWelcomeArt = prefs.welcomeArt === 'flower' ? 'flower' : 'walk';
    root.dataset.fufuCharAvatar = prefs.charAvatar || 'small';
    root.dataset.fufuUserAvatar = prefs.userAvatar || 'small';
    root.style.setProperty('--fufu-char-avatar-h', Math.round(Number(prefs.charHeight) || 230) + 'px');
    root.style.setProperty('--fufu-user-avatar-h', Math.round(Number(prefs.userHeight) || 210) + 'px');
    root.style.setProperty('--fufu-char-avatar-pos', Math.max(0, Math.min(100, Number(prefs.charPos) || 25)) + '%');
    root.style.setProperty('--fufu-user-avatar-pos', Math.max(0, Math.min(100, Number(prefs.userPos) || 25)) + '%');
    if (meta) {
      ownMeta = FUFU_PALETTES[theme].surface;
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
  let origPlaceholder = textarea?.placeholder || '';
  const indicator = D.querySelector('#rm_api_block .online_status_indicator');
  const connectedText = textarea ? textarea.getAttribute('connected_text') : null;
  let catEl = null;
  let catTimer = 0;
  let generating = false;

  function syncPlaceholder() {
    if (!textarea) return;
    const cur = textarea.placeholder;
    const ours = cur === '写点什么…' || cur === '未连接 API';
    if (!ours) {
      if (cur !== connectedText && cur !== textarea.getAttribute('no_connection_text') &&
          !/输入想发送的消息|Type a message|未连接.*API|Not connected to API/i.test(cur)) return;
      origPlaceholder = cur;
    }
    const offline = indicator ? !indicator.classList.contains('success') :
      origPlaceholder === textarea.getAttribute('no_connection_text');
    const label = root.classList.contains('fufu-welcome-open') ? (offline ? '未连接 API' : '写点什么…') :
      origPlaceholder === textarea.getAttribute('no_connection_text') ? origPlaceholder : '写点什么…';
    if (cur !== label) textarea.placeholder = label;
  }
  const phObs = new W.MutationObserver(syncPlaceholder);
  if (textarea) phObs.observe(textarea, { attributes: true, attributeFilter: ['placeholder'] });
  if (indicator) phObs.observe(indicator, { attributes: true, attributeFilter: ['class'] });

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
  function syncWelcomeState() {
    const wp = chat?.querySelector(':scope > .welcomePanel');
    const isVisible = !!wp && !wp.classList.contains('hidden');
    root.classList.toggle('fufu-welcome-open', isVisible);
    syncPlaceholder();
    if (!wp) return;

    const headerTitle = wp.querySelector(':scope > .welcomeHeaderTitle');
    if (headerTitle && !headerTitle.querySelector('#fufu-welcome-hero')) {
      const hero = D.createElement('div');
      hero.id = 'fufu-welcome-hero';
      hero.setAttribute('role', 'img');
      hero.setAttribute('aria-label', '芙芙的手账');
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
      allBtn.setAttribute('aria-expanded', 'false');
      allBtn.textContent = '全部记录 ›';
      allBtn.addEventListener(
        'click',
        () => {
          const expanded = wp.classList.toggle('fufu-expanded-chats');
          const more = wp.querySelector('.recentChatList > .showMoreChats');
          if (more && expanded !== more.classList.contains('rotated')) more.click();
          allBtn.setAttribute('aria-expanded', String(expanded));
          allBtn.textContent = expanded ? '收起记录 ▴' : '全部记录 ›';
        },
        { signal: cleanup.signal }
      );
      shortcuts.append(allBtn);
    }

    if (!wp.querySelector('#fufu-welcome-pocket')) {
      const pocket = D.createElement('div');
      pocket.id = 'fufu-welcome-pocket';
      pocket.innerHTML = `
        <i class="fufu-sewn-lace" aria-hidden="true"></i>
        <div class="fufu-pocket-hint"><span>点击照片继续聊天</span></div>
        <button type="button" class="fufu-pill-btn fufu-temp-btn" data-fufu-action="temp"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19C-3 13 2 2 12 2s15 11 7 17q-4 3-10 1l-6 2Z"/><path stroke-width="3" d="M7.5 11.5h.01m4.49 0h.01m4.49 0h.01"/></svg>临时聊天</button>
        <button type="button" id="fufu-welcome-clasp" data-fufu-action="chars" aria-label="选角色"><span class="fufu-clasp-print" aria-hidden="true"></span></button>
        <div class="fufu-pocket-shortcuts">
          <button type="button" class="fufu-pill-btn" data-fufu-action="api"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 7V2m8 5V2M4 7h16v2H4zm2 2v3a6 6 0 0012 0V9m-7 9v3a1 1 0 002 0v-3"/><path fill="currentColor" fill-opacity=".66" d="M6 10h12v2a6 6 0 01-12 0Z"/></svg>API 连接</button>
          <button type="button" class="fufu-pill-btn" data-fufu-action="chars"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="2"/><circle cx="7.5" cy="10" r="1.7" fill="currentColor"/><path d="M4.5 16q3-4 6 0ZM14 9h5m-5 3h5m-5 3h5"/></svg>角色管理</button>
          <button type="button" class="fufu-pill-btn" data-fufu-action="ext"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1l5.5 3v6l5.5 3v6L17.5 22 12 19l-5.5 3L1 19v-6l5.5-3V4ZM6.5 4 12 7l5.5-3M12 7v6l5.5-3m-11 0 5.5 3v6M1 13l5.5 3 5.5-3 5.5 3 5.5-3M6.5 16v6m11-6v6"/></svg>扩展</button>
        </div>`;

      pocket.addEventListener(
        'click',
        (ev) => {
          const btn = ev.target?.closest?.('[data-fufu-action]');
          if (!btn) return;
          const act = btn.dataset.fufuAction;
          if (act === 'temp') wp.querySelector('.openTemporaryChat')?.click();
          else if (act === 'chars') {
            const panel = D.getElementById('right-nav-panel');
            if (!panel?.classList.contains('openDrawer')) D.getElementById('rightNavDrawerIcon')?.click();
            D.getElementById('rm_button_characters')?.click();
          }
          else if (act === 'api') D.getElementById('API-status-top')?.click();
          else if (act === 'ext') D.querySelector('#extensions-settings-button .drawer-icon')?.click();
        },
        { signal: cleanup.signal }
      );
      const hint = pocket.querySelector('.fufu-pocket-hint > span');
      if (!wp.querySelector('.recentChat')) hint.textContent = '选个角色，写下第一页';
      const pages = D.createElement('i');
      pages.id = 'fufu-page-edges';
      pages.setAttribute('aria-hidden', 'true');
      // 无 viewBox，针距与线宽使用 CSS 像素，不随长屏纵向拉伸。
      const seam = D.createElementNS('http://www.w3.org/2000/svg', 'svg');
      seam.id = 'fufu-cover-seam';
      seam.setAttribute('aria-hidden', 'true');
      for (const layer of ['groove', 'channel', 'thread', 'holes']) {
        const rect = D.createElementNS(seam.namespaceURI, 'rect');
        rect.setAttribute('class', layer);
        seam.append(rect);
      }
      wp.append(pages, seam, pocket);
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
      if (textarea && ['写点什么…', '未连接 API'].includes(textarea.placeholder)) {
        textarea.placeholder = origPlaceholder || connectedText || '';
      }
      catEl?.remove();
      D.getElementById('fufu-welcome-hero')?.remove();
      D.getElementById('fufu-all-chats-btn')?.remove();
      D.getElementById('fufu-welcome-pocket')?.remove();
      D.getElementById('fufu-page-edges')?.remove();
      D.getElementById('fufu-cover-seam')?.remove();
      chat?.querySelector(':scope > .welcomePanel')?.classList.remove('fufu-expanded-chats');
      personaDrawer?.classList.remove('fufu-face-open');
      if (wiList) {
        for (const entry of wiList.querySelectorAll('.world_entry[data-fufu-lamp]')) {
          delete entry.dataset.fufuLamp;
        }
      }
      print.remove();
      style.remove();
      root.classList.remove('fufu-native', 'fufu-welcome-open');
      delete root.dataset.fufuTheme;
      delete root.dataset.fufuPalette;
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
