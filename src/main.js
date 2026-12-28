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
    sakura: '#fff6f5',
    cocoa: '#201d1b',
    midnight: '#171d2b',
    sea: '#f3f9ff',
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

  // 监听来自控制面板的实时偏好更新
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

  // 2. 输入框 5 态趴趴猫（shortcat/typing/wait/happy/fail，一次一只）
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

  // 4. 欢迎页布搭扣（仅挂载在已有 .welcomePanel 底部，绝不伪造示例角色）
  function mountWelcomeClasp() {
    const wp = chat?.querySelector(':scope > .welcomePanel');
    if (!wp || wp.querySelector('#fufu-welcome-clasp')) return;
    const btn = D.createElement('button');
    btn.id = 'fufu-welcome-clasp';
    btn.type = 'button';
    btn.textContent = '选角色 ›';
    btn.setAttribute('aria-label', '打开角色相册');
    btn.addEventListener(
      'click',
      () => {
        D.getElementById('rightNavDrawerIcon')?.click();
      },
      { signal: cleanup.signal }
    );
    wp.append(btn);
  }
  mountWelcomeClasp();

  const chatObs = new W.MutationObserver((records) => {
    for (const r of records) {
      for (const node of r.addedNodes) {
        if (node.nodeType === 1 && node.matches('.welcomePanel')) mountWelcomeClasp();
      }
    }
  });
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
      D.getElementById('fufu-welcome-clasp')?.remove();
      personaDrawer?.classList.remove('fufu-face-open');
      if (wiList) {
        for (const entry of wiList.querySelectorAll('.world_entry[data-fufu-lamp]')) {
          delete entry.dataset.fufuLamp;
        }
      }
      style.remove();
      root.classList.remove('fufu-native');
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
