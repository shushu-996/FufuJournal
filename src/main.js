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
    sakura: '#fff4f5',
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

  // 2. 输入框 5 态趴趴猫（shortcat/typing/wait/happy/fail，一次一只，聊天页显示）
  const sendForm = D.getElementById('send_form');
  const textarea = D.getElementById('send_textarea');
  let catEl = null;
  let catTimer = 0;
  let generating = false;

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

  // 4. 欢迎页手账封面增强（严格复用原生事件：点击拍立得直接续聊、临时聊天/选角色/API/角色管理/扩展全走原生入口）
  const SPRIG_SVG =
    '<svg viewBox="0 0 28 14" fill="none" aria-hidden="true">' +
    '<path d="M2 10 Q14 9 25 5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity=".75"/>' +
    '<ellipse cx="10" cy="6.2" rx="3.2" ry="1.6" transform="rotate(-22 10 6.2)" fill="currentColor" opacity=".72"/>' +
    '<ellipse cx="17.5" cy="4.4" rx="3" ry="1.5" transform="rotate(-26 17.5 4.4)" fill="currentColor" opacity=".72"/>' +
    '<ellipse cx="15.5" cy="9.8" rx="2.8" ry="1.4" transform="rotate(18 15.5 9.8)" fill="currentColor" opacity=".62"/>' +
    '</svg>';

  function syncWelcomeState() {
    const wp = chat?.querySelector(':scope > .welcomePanel');
    const isVisible = !!wp && !wp.classList.contains('hidden');
    root.classList.toggle('fufu-welcome-open', isVisible);
    if (!wp) return;

    // 4a. 顶部睡书芙芙贴纸 + 书法标题 + 弯弧小雏菊
    const headerTitle = wp.querySelector(':scope > .welcomeHeaderTitle');
    if (headerTitle && !headerTitle.querySelector('#fufu-welcome-hero')) {
      const hero = D.createElement('div');
      hero.id = 'fufu-welcome-hero';
      hero.setAttribute('aria-hidden', 'true');
      hero.innerHTML =
        '<div class="fufu-hero-art">' +
        '<svg class="fufu-hero-sparkles" viewBox="0 0 220 156" fill="none">' +
        '<path d="M24 58a10 10 0 1 0 11 14 8 8 0 1 1-11-14Z" fill="#ffd978" stroke="#c88c34" stroke-width="1.4"/>' +
        '<path d="M18 88c1-4 1.5-4.5 5-5-3.5-.5-4-1-5-5-1 4-1.5 4.5-5 5 3.5.5 4 1 5 5Z" fill="#ffd978" stroke="#c88c34" stroke-width="1"/>' +
        '<path d="M202 52c1-4 1.5-4.5 5-5-3.5-.5-4-1-5-5-1 4-1.5 4.5-5 5 3.5.5 4 1 5 5Z" fill="#ffd978" stroke="#c88c34" stroke-width="1"/>' +
        '</svg></div>' +
        '<div class="fufu-hero-title">芙芙的手账</div>' +
        '<div class="fufu-title-flourish">' +
        '<svg viewBox="0 0 240 24" fill="none">' +
        '<path d="M12 10 C30 22, 82 14, 120 12 C158 14, 210 22, 228 10" stroke="var(--accent)" stroke-width="1.5" stroke-linecap="round" opacity=".75"/>' +
        '</svg></div>';
      headerTitle.prepend(hero);
    }

    // 4b. 右侧「全部记录 ›」按钮（控制展开全部原生最近聊天）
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

    // 4c. 下方弧形蕾丝口袋（临时聊天 + 燕尾布搭扣「选角色 ›」+ 3 枚原生快捷抽屉入口）
    if (!wp.querySelector('#fufu-welcome-pocket')) {
      const pocket = D.createElement('div');
      pocket.id = 'fufu-welcome-pocket';
      pocket.innerHTML =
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
        '<button type="button" class="fufu-pill-btn fufu-temp-btn" data-fufu-action="temp"><i class="fa-solid fa-comment-dots" aria-hidden="true"></i><span>临时聊天</span></button>' +
        '<button type="button" id="fufu-welcome-clasp" data-fufu-action="chars"><i class="fa-regular fa-image" aria-hidden="true"></i><span>选角色 ›</span></button>' +
        '</div>' +
        '<div class="fufu-pocket-shortcuts">' +
        '<button type="button" class="fufu-pill-btn" data-fufu-action="api"><i class="fa-solid fa-plug" aria-hidden="true"></i><span>API 连接</span></button>' +
        '<button type="button" class="fufu-pill-btn" data-fufu-action="chars"><i class="fa-regular fa-address-card" aria-hidden="true"></i><span>角色管理</span></button>' +
        '<button type="button" class="fufu-pill-btn" data-fufu-action="ext"><i class="fa-solid fa-cubes" aria-hidden="true"></i><span>扩展</span></button>' +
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

  // 5. 世界书猫耳灯状态同步（只读原生状态，不改宿主数据）
  const wiList = D.getElementById('world_popup_entries_list');
  function syncWorldLamps() {
    if (!wiList) return;
    for (const entry of wiList.querySelectorAll('.world_entry')) {
      const sel = entry.querySelector('select[name="entryStateSelector"]');
      if (!sel) continue;
      const val = String(sel.value || '');
      entry.dataset.fufuLamp = val === 'constant' ? 'constant' : 'selective';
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
      chatObs.disconnect();
      wiObs.disconnect();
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
