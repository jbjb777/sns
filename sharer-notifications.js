/* 페이지 이동 후에도 유지되는 Sharer 공통 인앱 알림 및 DM 감지기 */
(function () {
  'use strict';

  const API_BASE = 'https://sharer-api.alexeom97.workers.dev/api';
  const QUEUE_KEY = 'sharer:toast-queue:v1';
  const CURSOR_PREFIX = 'sharer:dm-cursors:v1:';
  const READY_PREFIX = 'sharer:dm-ready:v1:';
  const TOAST_MAX_AGE = 7000;
  let toastHost, bubbleHost, activeToast, dmTimer, isPolling = false;
  let dmBubbleTimer = null;

  const getUser = () => { try { return JSON.parse(localStorage.getItem('snsUser') || 'null'); } catch (_) { return null; } };
  const escapeText = value => String(value || '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#039;' })[char]);
  const queue = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
      return Array.isArray(saved) ? saved.filter(item => item && Date.now() - item.createdAt < TOAST_MAX_AGE) : [];
    } catch (_) { return []; }
  };
  const saveQueue = items => { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(items.slice(-8))); } catch (_) {} };

  function ensureHost() {
    if (toastHost || !document.body) return toastHost;
    toastHost = document.createElement('div');
    toastHost.id = 'sharerNotificationHost';
    toastHost.setAttribute('aria-live', 'polite');
    toastHost.innerHTML = `<style>
      #sharerNotificationHost{position:fixed;top:max(12px,env(safe-area-inset-top));left:50%;z-index:2147483647;width:min(420px,calc(100vw - 24px));pointer-events:none;transform:translateX(-50%);font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Segoe UI",sans-serif}
      .sharer-toast{display:flex;align-items:center;gap:11px;width:100%;margin-bottom:9px;padding:13px 14px;border:1px solid rgba(255,255,255,.16);border-radius:18px;background:rgba(28,28,30,.92);color:#fff;box-shadow:0 16px 42px rgba(0,0,0,.32);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);pointer-events:auto;opacity:0;transform:translateY(-28px) scale(.97);transition:opacity .28s ease,transform .34s cubic-bezier(.22,1,.36,1)}
      .sharer-toast.show{opacity:1;transform:translateY(0) scale(1)}.sharer-toast.leave{opacity:0;transform:translateY(-18px) scale(.98)}
      .sharer-toast__icon{width:auto;height:auto;max-width:20px;max-height:20px;flex:0 0 20px;display:block;object-fit:contain;object-position:center;border-radius:30%;background:rgba(255,255,255,.13)}
      .sharer-toast__body{min-width:0;flex:1}.sharer-toast__title{font-size:13px;font-weight:750;line-height:1.25}.sharer-toast__text{margin-top:2px;font-size:13px;line-height:1.35;color:rgba(255,255,255,.78);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sharer-toast__close{width:28px;height:28px;flex:0 0 28px;border:0;border-radius:50%;background:transparent;color:rgba(255,255,255,.72);font-size:20px;line-height:1;cursor:pointer}.sharer-toast__close:hover{background:rgba(255,255,255,.12);color:#fff}
      html[data-theme="light"] .sharer-toast{background:rgba(255,255,255,.94);border-color:rgba(0,0,0,.09);color:#101114;box-shadow:0 14px 35px rgba(0,0,0,.15)}html[data-theme="light"] .sharer-toast__text,html[data-theme="light"] .sharer-toast__close{color:rgba(0,0,0,.58)}html[data-theme="light"] .sharer-toast__close:hover{background:rgba(0,0,0,.07);color:#000}
      @media(max-width:768px){#sharerNotificationHost{top:max(8px,env(safe-area-inset-top));width:calc(100vw - 18px)}.sharer-toast{border-radius:16px;padding:12px 13px}}
      #sharerDmBubbleHost{position:fixed;z-index:2147483646;pointer-events:none;overflow:visible;left:68px;top:50%;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Segoe UI",sans-serif}
      .sharer-dm-bubble{position:relative;display:flex;align-items:center;pointer-events:auto;cursor:pointer;opacity:0;transform:scale(0);transform-origin:0 50%;animation:sharerDmIn .38s cubic-bezier(.22,1.25,.32,1) forwards;will-change:transform,opacity}
      .sharer-dm-bubble.leave{animation:sharerDmOut .32s cubic-bezier(.45,0,.7,.2) forwards}
      .sharer-dm-tail{flex:0 0 14px;width:14px;height:48px;display:block;margin-right:-6px;position:relative;z-index:0}
      .sharer-dm-body{background:#ff4d3a;border-radius:16px;display:flex;align-items:center;padding:6px 10px 6px 8px;position:relative;z-index:1}
      .sharer-dm-faces{display:flex;align-items:center;position:relative;z-index:1}
      .sharer-dm-face{width:36px;height:36px;border-radius:50%;object-fit:cover;background:#1a1a1a;border:2px solid #ff4d3a;margin-left:-12px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:800;color:#fff;box-sizing:border-box}
      .sharer-dm-face:first-child{margin-left:0}
      @keyframes sharerDmIn{from{opacity:0;transform:scale(0)}to{opacity:1;transform:scale(1)}}
      @keyframes sharerDmOut{from{opacity:1;transform:scale(1)}to{opacity:0;transform:scale(0)}}
      .sharer-dm-bubble--top{flex-direction:column;transform-origin:50% 0}
      .sharer-dm-bubble--top .sharer-dm-tail{flex:0 0 14px;width:48px;height:14px;margin:0 auto -6px;align-self:center;z-index:0}
      @media(max-width:768px){#sharerDmBubbleHost{left:50%!important;top:max(14px,env(safe-area-inset-top))!important;transform:translateX(-50%)!important}}
    </style>`;
    document.body.appendChild(toastHost);
    bubbleHost = document.createElement('div');
    bubbleHost.id = 'sharerDmBubbleHost';
    document.body.appendChild(bubbleHost);
    return toastHost;
  }

  function ensureBubbleHost() {
    ensureHost();
    return bubbleHost;
  }

  function sidebarFrame() {
    return document.getElementById('sidebarFrame') || document.querySelector('iframe[src*="sidebar"]');
  }

  function placeBubbleHost(rect) {
    const host = ensureBubbleHost();
    const iframe = sidebarFrame();
    const mobile = window.innerWidth <= 768;
    if (mobile) {
      host.style.left = '';
      host.style.top = '';
      host.style.transform = '';
      return;
    }
    if (iframe && rect) {
      const ir = iframe.getBoundingClientRect();
      host.style.left = Math.round(ir.left + rect.left + rect.width - 2) + 'px';
      host.style.top = Math.round(ir.top + rect.top + rect.height / 2) + 'px';
      host.style.transform = 'translateY(-50%)';
      return;
    }
    if (iframe) {
      const ir = iframe.getBoundingClientRect();
      host.style.left = Math.round(ir.right - 4) + 'px';
      host.style.top = Math.round(ir.top + ir.height * 0.58) + 'px';
      host.style.transform = 'translateY(-50%)';
    }
  }

  function showDmBubble(item) {
    if (!item.avatars || !item.avatars.length) return;
    const host = ensureBubbleHost();
    placeBubbleHost(null);
    const iframe = sidebarFrame();
    if (iframe && iframe.contentWindow && window.innerWidth > 768) {
      try { iframe.contentWindow.postMessage({ type: 'sharer-query-dm-rect' }, '*'); } catch (_) {}
    }
    const mobile = window.innerWidth <= 768;
    let bubble = host.querySelector('.sharer-dm-bubble');
    const existed = !!bubble;
    const wasLeaving = !!(bubble && bubble.classList.contains('leave'));
    if (!bubble) {
      bubble = document.createElement('div');
      bubble.setAttribute('role', 'status');
      host.appendChild(bubble);
    }
    bubble.className = mobile ? 'sharer-dm-bubble sharer-dm-bubble--top' : 'sharer-dm-bubble';
    const faces = item.avatars.slice(0, 3).map(av => {
      if (av && av.url) return `<img class="sharer-dm-face" src="${escapeText(av.url)}" alt="">`;
      return `<div class="sharer-dm-face">${escapeText((av && av.letter) || '?')}</div>`;
    }).join('');
    const tail = mobile
      ? `<svg class="sharer-dm-tail" viewBox="0 0 48 14" aria-hidden="true"><path fill="#ff4d3a" stroke="#ff4d3a" stroke-linejoin="round" stroke-width="3" d="M15 13 L24 2 L33 13 Z"/></svg>`
      : `<svg class="sharer-dm-tail" viewBox="0 0 14 48" aria-hidden="true"><path fill="#ff4d3a" stroke="#ff4d3a" stroke-linejoin="round" stroke-width="3" d="M13 15 L2 24 L13 33 Z"/></svg>`;
    bubble.innerHTML = `${tail}<div class="sharer-dm-body"><div class="sharer-dm-faces">${faces}</div></div>`;
    bubble.onclick = () => { location.href = item.roomId ? `dm.html?room=${encodeURIComponent(item.roomId)}` : 'dm.html'; };
    if (!existed || wasLeaving) {
      bubble.style.animation = 'none';
      void bubble.offsetWidth;
      bubble.style.animation = '';
    }
    if (dmBubbleTimer) clearTimeout(dmBubbleTimer);
    dmBubbleTimer = setTimeout(() => {
      bubble.classList.add('leave');
      setTimeout(() => { if (bubble.parentNode) bubble.remove(); }, 320);
    }, 3000);
  }

  function dismiss(toast, id) {
    if (!toast || toast.dataset.closing) return;
    toast.dataset.closing = '1';
    toast.classList.add('leave');
    saveQueue(queue().filter(item => item.id !== id));
    setTimeout(() => { toast.remove(); if (activeToast === toast) activeToast = null; showNext(); }, 280);
  }

  function showNext() {
    if (activeToast || !document.body) return;
    const items = queue();
    // DM 안에서 현재 보고 있는 방의 메시지는 이미 화면에 있으므로 배너를 띄우지 않는다.
    const visibleItems = items.filter(item => !item.roomId || !isOpenDmRoom(item.roomId));
    if (visibleItems.length !== items.length) saveQueue(visibleItems);
    const item = visibleItems[0];
    if (!item) return;
    const toast = document.createElement('div');
    toast.className = `sharer-toast sharer-toast--${item.type || 'info'}`;
    toast.setAttribute('role', 'status');
    const iconName = item.type === 'success' ? 'success' : item.type === 'error' ? 'error' : item.type === 'message' ? 'message' : 'info';
    toast.innerHTML = `<img class="sharer-toast__icon" src="notification-icons/${iconName}.png" alt=""><div class="sharer-toast__body"><div class="sharer-toast__title">${escapeText(item.title || 'Sharer')}</div><div class="sharer-toast__text">${escapeText(item.message)}</div></div><button class="sharer-toast__close" aria-label="닫기">×</button>`;
    ensureHost().appendChild(toast);
    activeToast = toast;
    requestAnimationFrame(() => toast.classList.add('show'));
    toast.querySelector('.sharer-toast__close').addEventListener('click', event => { event.stopPropagation(); dismiss(toast, item.id); });
    if (item.roomId) toast.addEventListener('click', () => { dismiss(toast, item.id); location.href = `dm.html?room=${encodeURIComponent(item.roomId)}`; });
    setTimeout(() => dismiss(toast, item.id), item.duration || 4500);
  }

  function notify(message, options) {
    const opts = typeof options === 'string' ? { type: options } : (options || {});
    if (!message) return;
    if (window.top !== window) {
      try { window.parent.postMessage({ type: 'sharer-global-notification', message, options: opts }, '*'); return; } catch (_) {}
    }
    const item = { id: opts.id || `toast-${Date.now()}-${Math.random().toString(36).slice(2)}`, message: String(message), title: opts.title || (opts.type === 'message' ? '새 메시지' : '안내'), type: opts.type || 'info', roomId: opts.roomId || '', createdAt: Date.now(), duration: opts.duration || 4500, avatars: opts.avatars || [], count: opts.count || 1 };
    if (item.type === 'message') return;
    const items = queue();
    if (!items.some(old => old.id === item.id || (old.message === item.message && Date.now() - old.createdAt < 800))) { items.push(item); saveQueue(items); showNext(); }
  }

  async function request(path) {
    const response = await fetch(API_BASE + path, { headers: { 'Content-Type': 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.status === 204 ? null : response.json();
  }
  const loadCursors = userId => { try { return JSON.parse(localStorage.getItem(CURSOR_PREFIX + userId) || '{}'); } catch (_) { return {}; } };
  const saveCursors = (userId, cursors) => { try { localStorage.setItem(CURSOR_PREFIX + userId, JSON.stringify(cursors)); } catch (_) {} };

  function isOpenDmRoom(roomId) {
    if (!/\/dm\.html$/.test(location.pathname)) return false;
    return Array.from(document.querySelectorAll('.room-item.active')).some(element => element.dataset.roomId === String(roomId));
  }

  async function showUnreadDmBubbleOnce() {
    const user = getUser();
    if (!user?.id || window.top !== window) return;
    if (sessionStorage.getItem('sharerDmBubbleShown')) return;
    if (/\/dm\.html$/.test(location.pathname)) {
      sessionStorage.setItem('sharerDmBubbleShown', '1');
      return;
    }
    sessionStorage.setItem('sharerDmBubbleShown', '1');
    try {
      const memberships = await request(`/dm_room_members?user_id=eq.${encodeURIComponent(user.id)}&select=room_id`);
      const roomIds = [...new Set((memberships || []).map(item => item.room_id).filter(Boolean))];
      const lastMsgs = [];
      for (const roomId of roomIds) {
        const messages = await request(`/dm_messages?room_id=eq.${encodeURIComponent(roomId)}&order=created_at.desc&limit=1&select=id,room_id,sender_id,content`);
        const latest = messages && messages[0];
        if (!latest || latest.sender_id === user.id || !latest.content || latest.content.startsWith('[SYSTEM]')) continue;
        const reads = await request(`/dm_read?message_id=eq.${latest.id}&user_id=eq.${encodeURIComponent(user.id)}&select=message_id`);
        if (reads && reads.length) continue;
        lastMsgs.push(latest);
      }
      if (!lastMsgs.length) return;
      const avatars = [];
      const seen = {};
      for (const message of lastMsgs) {
        if (seen[message.sender_id]) continue;
        seen[message.sender_id] = true;
        let avatar = { letter: '?' };
        try {
          const people = await request(`/users?id=eq.${encodeURIComponent(message.sender_id)}&select=nickname,profile_image&limit=1`);
          const nick = people?.[0]?.nickname || '?';
          avatar = people?.[0]?.profile_image ? { url: people[0].profile_image } : { letter: nick[0].toUpperCase() };
        } catch (_) {}
        avatars.push(avatar);
      }
      showDmBubble({ avatars, roomId: lastMsgs[0].room_id });
    } catch (error) { console.warn('[notifications] unread DM bubble failed', error); }
  }

  const avatarCache = {};
  async function avatarsFor(messages) {
    const ids = [];
    const seen = {};
    for (const message of messages) {
      if (seen[message.sender_id]) continue;
      seen[message.sender_id] = true;
      ids.push(message.sender_id);
    }
    await Promise.all(ids.map(async (senderId) => {
      if (avatarCache[senderId]?.url || avatarCache[senderId]?.letter && avatarCache[senderId].letter !== '?') return;
      let avatar = { letter: '?' };
      try {
        const people = await request(`/users?id=eq.${encodeURIComponent(senderId)}&select=nickname,profile_image&limit=1`);
        const nick = people?.[0]?.nickname || '?';
        avatar = people?.[0]?.profile_image ? { url: people[0].profile_image } : { letter: nick[0].toUpperCase() };
      } catch (_) {}
      avatarCache[senderId] = avatar;
    }));
    return ids.map(id => avatarCache[id] || { letter: '?' });
  }

  function pingSidebarUnread() {
    const iframe = sidebarFrame();
    if (iframe && iframe.contentWindow) {
      try { iframe.contentWindow.postMessage({ type: 'dmUnreadUpdate', hasUnread: true }, '*'); } catch (_) {}
      try { iframe.contentWindow.postMessage({ type: 'forceDmUnreadCheck' }, '*'); } catch (_) {}
    }
  }

  async function pollDirectMessages() {
    const user = getUser();
    if (!user?.id || document.hidden || isPolling || window.top !== window) return;
    isPolling = true;
    try {
      const memberships = await request(`/dm_room_members?user_id=eq.${encodeURIComponent(user.id)}&select=room_id`);
      const roomIds = [...new Set((memberships || []).map(item => item.room_id).filter(Boolean))];
      const cursors = loadCursors(user.id);
      const initialized = localStorage.getItem(READY_PREFIX + user.id) === '1';
      const lastMsgs = await Promise.all(roomIds.map(async (roomId) => {
        try {
          const messages = await request(`/dm_messages?room_id=eq.${encodeURIComponent(roomId)}&order=created_at.desc&limit=1&select=id,room_id,sender_id,content,created_at`);
          return { roomId, latest: messages && messages[0] };
        } catch (_) { return { roomId, latest: null }; }
      }));
      const newMessages = [];
      for (const { roomId, latest } of lastMsgs) {
        if (!latest) continue;
        const previous = cursors[roomId];
        if (initialized && previous && latest.id !== previous.id && new Date(latest.created_at).getTime() > (previous.createdAt || 0)) newMessages.push(latest);
        cursors[roomId] = { id: latest.id, createdAt: new Date(latest.created_at).getTime() || Date.now() };
      }
      saveCursors(user.id, cursors);
      localStorage.setItem(READY_PREFIX + user.id, '1');
      const incoming = newMessages.filter(message =>
        message.sender_id !== user.id &&
        message.content &&
        !message.content.startsWith('[SYSTEM] ') &&
        !message.content.startsWith('[EMOTION]') &&
        !isOpenDmRoom(message.room_id)
      );
      if (incoming.length) {
        pingSidebarUnread();
        const roomId = incoming[incoming.length - 1].room_id;
        const quick = [];
        const seen = {};
        for (const message of incoming) {
          if (seen[message.sender_id]) continue;
          seen[message.sender_id] = true;
          quick.push(avatarCache[message.sender_id] || { letter: '?' });
        }
        showDmBubble({ avatars: quick, roomId });
        avatarsFor(incoming).then(avatars => showDmBubble({ avatars, roomId }));
      }
    } catch (error) { console.warn('[notifications] DM polling failed', error); }
    finally { isPolling = false; }
  }

  function start() {
    showNext();
    showUnreadDmBubbleOnce();
    pollDirectMessages();
    dmTimer = setInterval(pollDirectMessages, 1000);
    window.addEventListener('focus', pollDirectMessages);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { showNext(); pollDirectMessages(); } });
    window.addEventListener('message', event => {
      const data = event.data || {};
      if (data.type === 'sharer-dm-rect') placeBubbleHost(data);
      if (data.type === 'sharer-global-notification') notify(data.message, data.options);
    });
  }

  window.SharerNotify = notify;
  window.alert = message => notify(String(message || ''), { type: 'error', title: '안내' });
  window.addEventListener('storage', event => { if (event.key === QUEUE_KEY) showNext(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
