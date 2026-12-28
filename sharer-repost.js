/* 리포스트 상태와 버튼을 페이지들이 같이 씁니다. */
(function () {
  'use strict';

  var API_BASE = 'https://sharer-api.alexeom97.workers.dev/api';
  var ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-repeat-2" aria-hidden="true"><path d="m2 9 3-3 3 3"/><path d="M13 18H7a2 2 0 0 1-2-2V6"/><path d="m22 15-3 3-3-3"/><path d="M11 6h6a2 2 0 0 1 2 2v10"/></svg>';
  var state = {};
  var busy = {};

  function currentUser() {
    try { return JSON.parse(localStorage.getItem('snsUser') || 'null'); } catch (e) { return null; }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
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

  function inList(ids) { return ids.map(encodeURIComponent).join(','); }

  function chunks(arr, n) {
    var out = [];
    for (var i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
    return out;
  }

  function ensureStyle() {
    if (document.getElementById('sharer-repost-style')) return;
    var st = document.createElement('style');
    st.id = 'sharer-repost-style';
    st.textContent = [
      '.sharer-repost-btn{display:inline-flex;align-items:center;gap:7px;background:none;border:0;padding:5px 0;margin:0;color:var(--t3,#444);font:inherit;font-size:13px;font-weight:600;line-height:1;cursor:pointer;transition:color .15s,transform .2s cubic-bezier(.34,1.56,.64,1)}',
      '.sharer-repost-btn svg{width:19px;height:19px;flex-shrink:0;transition:transform .3s cubic-bezier(.34,1.56,.64,1)}',
      '.sharer-repost-btn:hover{color:var(--green,#4ade80)}',
      '.sharer-repost-btn:hover svg{transform:scale(1.18)}',
      '.sharer-repost-btn:active{transform:scale(.9)}',
      '.sharer-repost-btn.is-on{color:var(--green,#4ade80)}',
      '.sharer-repost-btn.is-on svg{stroke-width:2.5}',
      '.sharer-repost-btn.pop svg{animation:sharerRepostPop .45s cubic-bezier(.34,1.56,.64,1)}',
      '@keyframes sharerRepostPop{0%{transform:rotate(-90deg) scale(.6)}100%{transform:none}}'
    ].join('');
    document.head.appendChild(st);
  }

  function get(postId) {
    return state[String(postId)] || { count: 0, mine: false };
  }

  function paint(postId, pop) {
    var s = get(postId);
    document.querySelectorAll('[data-repost-id="' + String(postId).replace(/"/g, '') + '"]').forEach(function (btn) {
      btn.classList.toggle('is-on', s.mine);
      btn.setAttribute('aria-pressed', s.mine ? 'true' : 'false');
      btn.setAttribute('aria-label', s.mine ? '리포스트 취소' : '리포스트');
      var c = btn.querySelector('.sharer-repost-count');
      if (c) c.textContent = s.count;
      if (pop) {
        btn.classList.remove('pop');
        void btn.offsetWidth;
        btn.classList.add('pop');
      }
    });
  }

  function buttonHtml(postId, authorId, extraClass) {
    ensureStyle();
    var s = get(postId);
    return '<button type="button" class="sharer-repost-btn' + (s.mine ? ' is-on' : '') + (extraClass ? ' ' + extraClass : '') + '"' +
      ' data-repost-id="' + esc(postId) + '" data-repost-author="' + esc(authorId || '') + '"' +
      ' aria-pressed="' + (s.mine ? 'true' : 'false') + '" aria-label="' + (s.mine ? '리포스트 취소' : '리포스트') + '">' +
      ICON + '<span class="sharer-repost-count">' + s.count + '</span></button>';
  }

  function apply(ids, rows) {
    var me = currentUser();
    ids.forEach(function (id) { state[String(id)] = { count: 0, mine: false }; });
    (rows || []).forEach(function (r) {
      var s = state[String(r.post_id)];
      if (!s) return;
      s.count += 1;
      if (me && String(r.user_id) === String(me.id)) s.mine = true;
    });
    ids.forEach(function (id) { paint(id); });
  }

  async function load(postIds) {
    var ids = Array.from(new Set((postIds || []).filter(Boolean).map(String)));
    if (!ids.length) return [];
    try {
      var parts = await Promise.all(chunks(ids, 60).map(function (part) {
        return api('/reposts?post_id=in.(' + inList(part) + ')&select=post_id,user_id,created_at&order=created_at.desc');
      }));
      var rows = [].concat.apply([], parts.map(function (p) { return p || []; }));
      apply(ids.filter(function (id) { return !busy[id]; }), rows);
      return rows;
    } catch (e) {
      console.warn('리포스트 로드 실패:', e);
      return [];
    }
  }

  async function loadAll() {
    try {
      var rows = await api('/reposts?select=post_id,user_id,created_at&order=created_at.desc') || [];
      var ids = Array.from(new Set(rows.map(function (r) { return String(r.post_id); }).concat(Object.keys(state))));
      apply(ids.filter(function (id) { return !busy[id]; }), rows);
      return rows;
    } catch (e) {
      console.warn('리포스트 로드 실패:', e);
      return [];
    }
  }

  async function byUser(userId) {
    if (!userId) return [];
    try {
      return await api('/reposts?user_id=eq.' + encodeURIComponent(userId) + '&select=post_id,created_at&order=created_at.desc') || [];
    } catch (e) {
      console.warn('리포스트 목록 로드 실패:', e);
      return [];
    }
  }

  async function postsByIds(ids) {
    if (!ids.length) return [];
    var parts = await Promise.all(chunks(ids, 60).map(function (part) {
      return api('/posts?id=in.(' + inList(part) + ')&select=*');
    }));
    return [].concat.apply([], parts.map(function (p) { return p || []; }));
  }

  async function usersByIds(ids) {
    var map = {};
    if (!ids.length) return map;
    var parts = await Promise.all(chunks(ids, 60).map(function (part) {
      return api('/users?id=in.(' + inList(part) + ')&select=id,nickname,profile_image');
    }));
    parts.forEach(function (p) { (p || []).forEach(function (u) { map[String(u.id)] = u; }); });
    return map;
  }

  /* 내가 팔로우하는 사람이 리포스트한 게시물: { postId: [user, ...] } */
  async function followedReposts(rows) {
    var me = currentUser();
    var out = {};
    if (!me || !me.id || !rows || !rows.length) return out;
    try {
      var follows = await api('/follows?follower_id=eq.' + encodeURIComponent(me.id) + '&select=following_id') || [];
      var following = new Set(follows.map(function (f) { return String(f.following_id); }));
      var hits = rows.filter(function (r) { return following.has(String(r.user_id)); });
      if (!hits.length) return out;
      var users = await usersByIds(Array.from(new Set(hits.map(function (r) { return String(r.user_id); }))));
      hits.forEach(function (r) {
        var u = users[String(r.user_id)];
        if (!u) return;
        var key = String(r.post_id);
        (out[key] = out[key] || []).push(u);
      });
    } catch (e) {
      console.warn('팔로잉 리포스트 로드 실패:', e);
    }
    return out;
  }

  function notify(authorId, postId, me) {
    if (!authorId || String(authorId) === String(me.id)) return;
    api('/notification', {
      method: 'POST',
      body: JSON.stringify({
        user: authorId,
        detail: (me.nickname || me.id) + '님이 게시물을 리포스트했습니다',
        link: 'view.html?id=' + encodeURIComponent(postId),
        isread: 0,
        created_at: new Date().toISOString()
      })
    }).catch(function () {});
  }

  function fail(msg) {
    if (window.SharerNotify) window.SharerNotify(msg, { type: 'error', title: '리포스트' });
    else alert(msg);
  }

  async function toggle(postId, authorId) {
    var me = currentUser();
    if (!me || !me.id) {
      if (typeof window.showLoginAlert === 'function') window.showLoginAlert();
      else location.href = 'login.html';
      return;
    }
    var id = String(postId);
    if (busy[id]) return;
    busy[id] = true;
    var prev = get(id);
    var next = { count: Math.max(0, prev.count + (prev.mine ? -1 : 1)), mine: !prev.mine };
    state[id] = next;
    paint(id, next.mine);
    try {
      if (next.mine) {
        try {
          await api('/reposts', {
            method: 'POST',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify({ post_id: id, user_id: me.id })
          });
          notify(authorId, id, me);
        } catch (e) {
          if (e.status !== 409) throw e;
        }
      } else {
        await api('/reposts?post_id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(me.id), {
          method: 'DELETE',
          headers: { Prefer: 'return=minimal' }
        });
      }
      try { localStorage.setItem('sharerRepostChanged', String(Date.now())); } catch (e2) {}
    } catch (e) {
      console.error('리포스트 처리 실패:', e);
      state[id] = prev;
      paint(id);
      fail(e.status === 403 ? '공개 게시물만 리포스트할 수 있어요.' : '리포스트하지 못했어요. 잠시 후 다시 시도해주세요.');
    } finally {
      delete busy[id];
    }
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-repost-id]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    toggle(btn.getAttribute('data-repost-id'), btn.getAttribute('data-repost-author'));
  }, true);

  window.addEventListener('storage', function (e) {
    if (e.key !== 'sharerRepostChanged') return;
    var ids = Array.from(document.querySelectorAll('[data-repost-id]')).map(function (b) { return b.getAttribute('data-repost-id'); });
    if (ids.length) load(ids);
  });

  ensureStyle();

  window.SharerRepost = {
    icon: ICON,
    buttonHtml: buttonHtml,
    load: load,
    loadAll: loadAll,
    byUser: byUser,
    postsByIds: postsByIds,
    usersByIds: usersByIds,
    followedReposts: followedReposts,
    toggle: toggle,
    get: get
  };
})();
