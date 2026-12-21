/* 팔로우 상태, 버튼, 목록 조회를 페이지들이 같이 씁니다. */
(function () {
  'use strict';

  var API_BASE = 'https://sharer-api.alexeom97.workers.dev/api';

  function currentUser() {
    try { return JSON.parse(localStorage.getItem('snsUser') || 'null'); } catch (e) { return null; }
  }

  async function api(endpoint, options) {
    var opts = options || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    var res = await fetch(API_BASE + endpoint, Object.assign({}, opts, { headers: headers }));
    if (!res.ok) {
      var text = '';
      try { text = await res.text(); } catch (e) {}
      var err = new Error('API 오류 (' + res.status + '): ' + text);
      err.status = res.status;
      throw err;
    }
    if (res.status === 204) return null;
    var body = await res.text();
    if (!body) return null;
    try { return JSON.parse(body); } catch (e) { return null; }
  }

  function ensureStyle() {
    if (document.getElementById('sharer-follow-style')) return;
    var style = document.createElement('style');
    style.id = 'sharer-follow-style';
    style.textContent = [
      '.sharer-follow-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;background:var(--t1,#fff);color:var(--bg,#000);border:1px solid var(--t1,#fff);cursor:pointer;font-size:12px;font-weight:700;padding:6px 12px;border-radius:10px;font-family:inherit;line-height:1;white-space:nowrap;transition:opacity .15s,transform .2s cubic-bezier(.34,1.56,.64,1),background .15s,color .15s,border-color .15s}',
      '.sharer-follow-btn svg{width:14px;height:14px;flex-shrink:0;display:block}',
      '.sharer-follow-btn:hover{opacity:.88;transform:scale(1.04)}',
      '.sharer-follow-btn:active{transform:scale(.94)}',
      '.sharer-follow-btn.is-following{background:transparent;color:var(--t1,#fff);border-color:var(--border2,#2a2a2a)}',
      '.sharer-follow-btn.is-compact{padding:5px 10px;font-size:11px}',
      '.sharer-follow-btn.is-compact svg{width:13px;height:13px}',
      '.post-header-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}',
      '.short-author-info .sharer-follow-btn{margin-left:4px}',
      '.profile-follow-btn{margin-right:8px;align-self:stretch;height:auto;padding:0 14px;font-size:13px}',
      '.profile-follow-btn svg{width:15px;height:15px}',
      '.stat-item.is-link{cursor:pointer}',
      '.stat-item.is-link:hover .stat-number,.stat-item.is-link:hover .stat-label{opacity:.8}'
    ].join('');
    document.head.appendChild(style);
  }

  var ICON_PLUS = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-plus preview-icon"><path d="M5 12h14"/><path d="M12 5v14"/></svg>';
  var ICON_CHECK = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-check preview-icon"><path d="M20 6 9 17l-5-5"/></svg>';

  function buttonInner(following) {
    return (following ? ICON_CHECK : ICON_PLUS) + '<span>' + (following ? '팔로잉' : '팔로우') + '</span>';
  }

  function buttonHtml(userId, following, extraClass) {
    var me = currentUser();
    if (!userId || (me && String(me.id) === String(userId))) return '';
    var on = !!following;
    return '<button type="button" class="sharer-follow-btn' + (on ? ' is-following' : '') + (extraClass ? ' ' + extraClass : '') + '" data-follow-id="' + String(userId).replace(/"/g, '') + '" data-following="' + (on ? '1' : '0') + '">' + buttonInner(on) + '</button>';
  }

  function paintButton(btn, following) {
    if (!btn) return;
    btn.dataset.following = following ? '1' : '0';
    btn.classList.toggle('is-following', !!following);
    btn.innerHTML = buttonInner(!!following);
  }

  function paintAll(userId, following) {
    document.querySelectorAll('.sharer-follow-btn[data-follow-id="' + String(userId).replace(/"/g, '') + '"]').forEach(function (btn) {
      paintButton(btn, following);
    });
  }

  async function followingSet(userIds) {
    var me = currentUser();
    var set = new Set();
    if (!me || !me.id || !userIds || !userIds.length) return set;
    var ids = Array.from(new Set(userIds.map(String).filter(Boolean)));
    if (!ids.length) return set;
    try {
      var rows = await api('/follows?follower_id=eq.' + encodeURIComponent(me.id) + '&following_id=in.(' + ids.map(encodeURIComponent).join(',') + ')&select=following_id');
      (rows || []).forEach(function (r) { if (r && r.following_id) set.add(String(r.following_id)); });
    } catch (e) {}
    return set;
  }

  async function isFollowing(userId) {
    var me = currentUser();
    if (!me || !me.id || !userId || String(me.id) === String(userId)) return false;
    try {
      var rows = await api('/follows?follower_id=eq.' + encodeURIComponent(me.id) + '&following_id=eq.' + encodeURIComponent(userId) + '&select=following_id&limit=1');
      return !!(rows && rows.length);
    } catch (e) { return false; }
  }

  async function counts(userId) {
    var out = { followers: 0, following: 0 };
    if (!userId) return out;
    try {
      var pair = await Promise.all([
        api('/follows?following_id=eq.' + encodeURIComponent(userId) + '&select=follower_id'),
        api('/follows?follower_id=eq.' + encodeURIComponent(userId) + '&select=following_id')
      ]);
      out.followers = (pair[0] || []).length;
      out.following = (pair[1] || []).length;
    } catch (e) {}
    return out;
  }

  async function list(userId, tab) {
    if (!userId) return [];
    var followingTab = tab === 'following';
    var rows = followingTab
      ? await api('/follows?follower_id=eq.' + encodeURIComponent(userId) + '&select=following_id,created_at&order=created_at.desc')
      : await api('/follows?following_id=eq.' + encodeURIComponent(userId) + '&select=follower_id,created_at&order=created_at.desc');
    var ids = (rows || []).map(function (r) { return followingTab ? r.following_id : r.follower_id; }).filter(Boolean);
    if (!ids.length) return [];
    var users = await api('/users?id=in.(' + ids.map(encodeURIComponent).join(',') + ')&select=id,nickname,profile_image');
    var map = {};
    (users || []).forEach(function (u) { map[u.id] = u; });
    return ids.map(function (id) {
      return map[id] || { id: id, nickname: id, profile_image: null };
    });
  }

  async function notifyFollow(targetId) {
    var me = currentUser();
    if (!me || !targetId || String(me.id) === String(targetId)) return;
    try {
      await api('/notification', {
        method: 'POST',
        body: JSON.stringify({
          user: targetId,
          detail: (me.nickname || me.id) + '님이 당신을 팔로우했습니다',
          link: 'user.html?id=' + encodeURIComponent(me.id) + '&nickname=' + encodeURIComponent(me.nickname || me.id),
          isread: 0,
          created_at: new Date().toISOString()
        })
      });
    } catch (e) {}
  }

  async function follow(userId) {
    var me = currentUser();
    if (!me || !me.id) {
      location.href = 'login.html';
      return false;
    }
    if (String(me.id) === String(userId)) return false;
    var created = true;
    try {
      await api('/follows', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ following_id: userId })
      });
    } catch (e) {
      if (e.status !== 409) throw e;
      created = false;
    }
    if (created) notifyFollow(userId);
    paintAll(userId, true);
    return true;
  }

  async function unfollow(userId) {
    var me = currentUser();
    if (!me || !me.id) {
      location.href = 'login.html';
      return false;
    }
    await api('/follows?follower_id=eq.' + encodeURIComponent(me.id) + '&following_id=eq.' + encodeURIComponent(userId), {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' }
    });
    paintAll(userId, false);
    return true;
  }

  async function toggle(userId, btn) {
    var following = btn && btn.dataset.following === '1';
    if (btn) btn.disabled = true;
    try {
      if (following) await unfollow(userId);
      else await follow(userId);
      return !following;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  var bound = false;
  function bind(root) {
    ensureStyle();
    if (!root && bound) return;
    if (!root) bound = true;
    (root || document).addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('.sharer-follow-btn');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      var id = btn.getAttribute('data-follow-id');
      if (!id) return;
      toggle(id, btn).catch(function (err) {
        console.error('팔로우 처리 실패', err);
      });
    });
  }

  ensureStyle();

  window.SharerFollow = {
    currentUser: currentUser,
    buttonHtml: buttonHtml,
    paintButton: paintButton,
    paintAll: paintAll,
    followingSet: followingSet,
    isFollowing: isFollowing,
    counts: counts,
    list: list,
    follow: follow,
    unfollow: unfollow,
    toggle: toggle,
    bind: bind
  };
})();
