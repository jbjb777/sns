/* Sharer 앱 셸: 사이드바는 부모에 1회, 가운데는 페이지별 iframe 캐시 */
(function () {
  'use strict';

  var TAB_PAGES = ['index.html', 'explore.html', 'dm.html', 'set.html', 'search.html'];
  var DETAIL_PAGES = ['user.html', 'view.html', 'follow.html'];
  var APP_PAGES = TAB_PAGES.concat(DETAIL_PAGES);
  var FRAME_CLASS = 'sharer-content-frame';
  var frames = Object.create(null);
  var activePage = null;
  var ASSET_V = String(Date.now());

  function fileName(href) {
    try {
      var u = new URL(href, location.href);
      var p = u.pathname.split('/').pop() || 'index.html';
      if (!p || p === '/') return 'index.html';
      return p.indexOf('.html') >= 0 ? p : 'index.html';
    } catch (e) {
      return 'index.html';
    }
  }

  function localUrl(href) {
    try {
      var u = new URL(href, location.href);
      var p = fileName(u.href);
      u.searchParams.delete('embed');
      u.searchParams.delete('sharer_v');
      var q = u.searchParams.toString();
      return p + (q ? '?' + q : '') + (u.hash || '');
    } catch (e) {
      return fileName(href);
    }
  }

  function isAppPage(href) {
    return APP_PAGES.indexOf(fileName(href)) >= 0;
  }

  function isDetailPage(href) {
    return DETAIL_PAGES.indexOf(fileName(href)) >= 0;
  }

  function embedHref(href) {
    var target = localUrl(href);
    return target + (target.indexOf('?') >= 0 ? '&' : '?') + 'embed=1&sharer_v=' + ASSET_V;
  }

  function isEmbedMode() {
    try {
      if (new URLSearchParams(location.search).get('embed') === '1') return true;
    } catch (e) {}
    try {
      return !!(window.frameElement && String(window.frameElement.className || '').indexOf(FRAME_CLASS) >= 0);
    } catch (e2) {
      return false;
    }
  }

  function stubProgress() {
    window.NProgress = {
      configure: function () {},
      start: function () {},
      done: function () {},
      set: function () {},
      inc: function () {}
    };
  }
  stubProgress();

  function killSplash() {
    try { sessionStorage.setItem('splashShown', 'true'); } catch (e) {}
    document.querySelectorAll('#splash').forEach(function (el) {
      el.style.cssText = 'display:none!important';
      el.classList.add('fade-out');
      el.hidden = true;
    });
  }

  function injectStyle() {
    if (document.getElementById('sharer-app-nav-style')) return;
    var st = document.createElement('style');
    st.id = 'sharer-app-nav-style';
    st.textContent = [
      '#nprogress,.nprogress-bar,#nprogress .bar{display:none!important;visibility:hidden!important;opacity:0!important;height:0!important;pointer-events:none!important}',
      'html.sharer-embed #splash,html.sharer-shell-host #splash{display:none!important;visibility:hidden!important}',
      'html.sharer-embed .sidebar-container,html.sharer-embed #searchPanel,html.sharer-embed .mobile-topbar-iframe-wrap,html.sharer-embed #mobileCreateBtn,html.sharer-embed #sharerMobileTopbar{display:none!important}',
      'html.sharer-embed,html.sharer-embed body{margin:0;height:100%;min-height:100%;overflow:auto}',
      'html.sharer-embed .main-wrapper,html.sharer-embed .shorts-container,html.sharer-embed .dm-container,html.sharer-embed .app-container{margin-left:0!important;width:100%!important;max-width:100%!important;height:100%!important}',
      'html.sharer-embed .sharer-main-swap{width:100%!important;max-width:100%!important;flex:1 1 auto!important;min-width:0!important}',
      '.sharer-main-swap{flex:1 1 auto;width:100%;min-width:0;min-height:0}',
      'html.sharer-embed .sc-float{left:0!important}',
      /* embed는 부모 하단바를 쓰므로 페이지 자체 하단 여백 제거 */
      'html.sharer-embed .sf-col-body{padding-bottom:28px!important}',
      'html.sharer-embed body{padding-bottom:0!important}',
      /* 상단바는 부모 셸이 담당하므로 embed 안쪽 여백을 제거 */
      '@media (max-width:768px){html.sharer-embed body{padding-top:0!important}}',
      'html.sharer-shell-host .sharer-main-swap,html.sharer-shell-host #pullRefresh{display:none!important}',
      '.' + FRAME_CLASS + '{position:fixed;left:72px;top:0;right:0;bottom:0;width:calc(100% - 72px);height:100%;border:0;background:var(--bg,#000);z-index:5;opacity:0;visibility:hidden;pointer-events:none;transform:translateX(18px);transition:transform .26s cubic-bezier(.22,1,.36,1),opacity .2s ease}',
      '.' + FRAME_CLASS + '.on{opacity:1;visibility:visible;pointer-events:auto;transform:translateX(0)}',
      /* 모바일: height:auto 금지 → 잘림 방지 */
      '@media (max-width:768px){',
      '.' + FRAME_CLASS + '{left:0;right:0;width:100%;top:0;bottom:calc(64px + env(safe-area-inset-bottom,0px));',
      'height:calc(100dvh - 64px - env(safe-area-inset-bottom,0px))!important}',
      'html.sharer-shell-host[data-sharer-route="index"] .' + FRAME_CLASS + ',html.sharer-shell-host[data-sharer-route="user"] .' + FRAME_CLASS + ',html.sharer-shell-host[data-sharer-route="view"] .' + FRAME_CLASS + ',html.sharer-shell-host[data-sharer-route="follow"] .' + FRAME_CLASS + '{top:56px;',
      'height:calc(100dvh - 56px - 64px - env(safe-area-inset-bottom,0px))!important}',
      /* DM 채팅방 안: 상단바·하단바 숨기고 전체 화면 */
      'html.sharer-shell-host.sharer-dm-room .mobile-topbar-iframe-wrap,html.sharer-shell-host.sharer-dm-room #sharerMobileTopbar,html.sharer-shell-host.sharer-dm-room #mobileCreateBtn,html.sharer-shell-host.sharer-dm-room #sharerSidebarShell,html.sharer-shell-host.sharer-dm-room .sidebar-container{display:none!important;visibility:hidden!important}',
      'html.sharer-shell-host.sharer-dm-room{--sharer-chrome:0}',
      'html.sharer-shell-host.sharer-dm-room .' + FRAME_CLASS + '{top:0!important;bottom:0!important;height:100dvh!important}',
      'html.sharer-shell-host.sharer-dm-room body{padding-top:0!important}',
      '}',
      '.mobile-topbar-iframe-wrap{display:none;position:fixed;top:0;left:0;right:0;height:56px;z-index:300;background:transparent;pointer-events:none}',
      '.mobile-topbar-iframe-wrap iframe{width:100%;height:56px;border:none;display:block;pointer-events:auto;overflow:hidden}',
      '@media (max-width:768px){html.sharer-shell-host .mobile-topbar-iframe-wrap{display:block}}',
      '.mobile-topbar-iframe-wrap[hidden],#sharerMobileTopbar[hidden],#mobileCreateBtn[hidden]{display:none!important}',
      '.sharer-make-pop{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:24px}',
      '.sharer-make-pop[hidden]{display:none}',
      '.sharer-make-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.62);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);opacity:0;transition:opacity .28s ease}',
      '.sharer-make-box{position:relative;width:100%;max-width:680px;height:min(86vh,780px);background:var(--bg2,#111);border:1px solid var(--border2,#2a2a2a);border-radius:24px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.55);opacity:0;transform:translateY(28px) scale(.94);transition:transform .4s cubic-bezier(.32,.72,0,1),opacity .24s ease}',
      '.sharer-make-pop.open .sharer-make-backdrop{opacity:1}',
      '.sharer-make-pop.open .sharer-make-box{opacity:1;transform:none}',
      '.sharer-make-box iframe{display:block;width:100%;height:100%;border:0;background:var(--bg2,#111);opacity:0;transition:opacity .2s ease}',
      '.sharer-make-box iframe.ready{opacity:1}',
      '@media (max-width:768px){.sharer-make-pop{padding:0;align-items:flex-end}.sharer-make-box{max-width:100%;height:calc(100dvh - 28px - env(safe-area-inset-top,0px));border-radius:22px 22px 0 0;border-bottom:0;opacity:1;transform:translateY(100%);transition:transform .42s cubic-bezier(.32,.72,0,1)}}',
      'html[data-theme="light"] .sf-mchip .sf-ico img,html[data-theme="light"] .sc-chip .sc-ico img{filter:brightness(0)}',
      'html[data-theme="light"] .sf-mchip.on .sf-ico img,html[data-theme="light"] .sc-chip.active .sc-ico img{filter:brightness(0) invert(1)}'
    ].join('');
    document.head.appendChild(st);
  }
  injectStyle();

  function sidebarWin() {
    var f = document.getElementById('sidebarFrame');
    return f && f.contentWindow ? f.contentWindow : null;
  }

  function syncSidebarUser() {
    var sw = sidebarWin();
    if (!sw) return;
    var user = null;
    try { user = JSON.parse(localStorage.getItem('snsUser') || 'null'); } catch (e) {}
    try { sw.postMessage({ type: 'updateUser', user: user }, '*'); } catch (e2) {}
    try { sw.postMessage({ type: 'setNarrowMode', narrow: window.innerWidth <= 768 }, '*'); } catch (e3) {}
  }

  function activateRoute(name) {
    var sw = sidebarWin();
    if (!sw) return;
    var map = {
      'index.html': 'activateHome',
      'explore.html': 'activateExplore',
      'dm.html': 'activateDm',
      'set.html': 'activateSet'
    };
    try {
      if (name === 'search.html') sw.postMessage({ type: 'activateSearch', active: true }, '*');
      else if (name === 'user.html') {
        var own = false;
        try {
          var uid = new URLSearchParams(location.search).get('id');
          var me = JSON.parse(localStorage.getItem('snsUser') || 'null');
          own = !!(me && me.id && (!uid || String(uid) === String(me.id)));
        } catch (eOwn) {}
        sw.postMessage({ type: 'activateProfile', active: own }, '*');
      } else sw.postMessage({ type: map[name] || 'activateHome' }, '*');
    } catch (e) {}
  }

  function setDmRoomActive(active) {
    document.documentElement.classList.toggle('sharer-dm-room', !!active);
    if (!active) {
      syncChrome(activePage || fileName(location.href));
    }
  }

  function syncTopbarFrame(name) {
    var frame = document.getElementById('mobileTopbarFrame');
    if (!frame) return;
    var src = 'header.html?v=shell7';
    if (name === 'user.html') src = 'header.html?p=user&v=shell7';
    else if (name === 'view.html') src = 'header.html?p=view&v=shell7';
    else if (name === 'follow.html') src = 'header.html?p=follow&v=shell7';
    if (frame.getAttribute('src') !== src) frame.setAttribute('src', src);
  }

  function syncChrome(name) {
    document.documentElement.setAttribute('data-sharer-route', String(name).replace('.html', ''));
    if (name !== 'dm.html') document.documentElement.classList.remove('sharer-dm-room');
    var isHome = name === 'index.html';
    var showTopbar = isHome || name === 'user.html' || name === 'view.html' || name === 'follow.html';
    var inDmRoom = document.documentElement.classList.contains('sharer-dm-room');
    var topbar = document.getElementById('sharerMobileTopbar') || document.querySelector('.mobile-topbar-iframe-wrap');
    var fab = document.getElementById('mobileCreateBtn');
    if (topbar) topbar.hidden = !showTopbar || inDmRoom;
    if (fab) fab.hidden = !isHome || inDmRoom;
    if (showTopbar && !inDmRoom) {
      syncTopbarFrame(name);
      document.body.style.removeProperty('padding-top');
    } else if (window.innerWidth <= 768) {
      document.body.style.paddingTop = '0px';
    }
    activateRoute(name);
    syncSidebarUser();
  }

  function ensureMobileTopbar() {
    if (document.getElementById('mobileTopbarFrame') || document.querySelector('.mobile-topbar-iframe-wrap')) return;
    var wrap = document.createElement('div');
    wrap.className = 'mobile-topbar-iframe-wrap';
    wrap.id = 'sharerMobileTopbar';
    wrap.hidden = true;
    var iframe = document.createElement('iframe');
    iframe.src = 'header.html?v=shell7';
    iframe.id = 'mobileTopbarFrame';
    iframe.title = '상단바';
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('scrolling', 'no');
    wrap.appendChild(iframe);
    document.body.insertBefore(wrap, document.body.firstChild);
  }

  function ensureShell() {
    document.documentElement.classList.add('sharer-shell-host');
    ensureMobileTopbar();
    killSplash();
    stubProgress();
  }

  function topNavigate(href) {
    try {
      window.top.location.href = href;
    } catch (e) {
      location.href = href;
    }
  }

  function parentNav() {
    try {
      if (window.parent && window.parent !== window && window.parent.SharerAppNav) {
        return window.parent.SharerAppNav;
      }
    } catch (e) {}
    return null;
  }

  /* iframe 안에서 다른 앱 페이지로 이동하면 부모 셸이 받아서 처리 */
  function guardFrameNavigation(frame) {
    frame.addEventListener('load', function () {
      try {
        var w = frame.contentWindow;
        if (!w) return;
        var href = w.location.href;
        var name = fileName(href);
        var u = new URL(href);
        var embed = u.searchParams.get('embed') === '1';
        var expected = frame.dataset.src || '';
        var dest = localUrl(href);

        if (APP_PAGES.indexOf(name) >= 0 && embed) {
          if (expected && localUrl(expected) !== dest) {
            frame.dataset.ready = '0';
            frame.src = expected;
            visit(dest);
            return;
          }
          frame.dataset.ready = '1';
          return;
        }

        if (APP_PAGES.indexOf(name) >= 0 && !embed) {
          if (expected && fileName(expected) === name && localUrl(expected) === dest) {
            w.location.replace(embedHref(dest));
            return;
          }
          if (expected) {
            frame.dataset.ready = '0';
            frame.src = expected;
          }
          visit(dest);
          return;
        }

        topNavigate(href);
      } catch (e) {
        frame.dataset.ready = '1';
      }
    });
  }

  function getFrame(target) {
    var name = fileName(target);
    var src = embedHref(target);
    if (frames[name]) {
      if (frames[name].dataset.src !== src) {
        frames[name].dataset.ready = '0';
        frames[name].dataset.src = src;
        frames[name].src = src;
      }
      return frames[name];
    }
    var f = document.createElement('iframe');
    f.className = FRAME_CLASS;
    f.dataset.page = name;
    f.dataset.src = src;
    f.title = name;
    f.setAttribute('allow', 'camera; microphone; clipboard-read; clipboard-write');
    f.src = src;
    guardFrameNavigation(f);
    document.body.appendChild(f);
    frames[name] = f;
    return f;
  }

  function showFrame(name) {
    Object.keys(frames).forEach(function (k) {
      frames[k].classList.toggle('on', k === name);
    });
  }

  function visit(url, opts) {
    opts = opts || {};
    var raw = String(url || '');

    if (!isAppPage(raw)) {
      if (isEmbedMode()) topNavigate(raw);
      else location.href = raw;
      return;
    }

    if (isEmbedMode()) {
      var nav = parentNav();
      if (nav) {
        nav.visit(localUrl(raw), opts);
        return;
      }
      topNavigate(localUrl(raw));
      return;
    }

    var target = localUrl(raw);
    var name = fileName(target);
    if (!document.getElementById('sidebarFrame')) {
      location.href = target;
      return;
    }
    if (name === 'index.html' && !document.querySelector('.mobile-topbar-iframe-wrap') && fileName(location.href) !== 'index.html') {
      location.href = 'index.html';
      return;
    }

    ensureShell();
    try {
      var notiPanel = document.getElementById('notiPanel');
      if (notiPanel) notiPanel.classList.remove('open');
    } catch (eNoti) {}
    if (activePage === target && frames[name] && frames[name].classList.contains('on') && frames[name].dataset.src === embedHref(target)) return;
    activePage = target;
    syncChrome(name);

    var frame = getFrame(target);
    showFrame(name);

    if (name === 'dm.html') {
      try {
        var roomOn = !!(frame.contentWindow && frame.contentWindow.document &&
          frame.contentWindow.document.body.classList.contains('chat-room-active'));
        setDmRoomActive(roomOn);
      } catch (eRoom) {
        setDmRoomActive(false);
      }
    }

    var done = function () {
      if (activePage !== target) return;
      killSplash();
      stubProgress();
      syncChrome(name);
    };
    if (frame.dataset.ready === '1') {
      requestAnimationFrame(done);
    } else {
      frame.addEventListener('load', function () {
        frame.dataset.ready = '1';
        done();
      }, { once: true });
      setTimeout(function () {
        frame.dataset.ready = '1';
        done();
      }, 4000);
    }

    try {
      if (opts.replace) history.replaceState({ sharerShell: true, page: target }, '', target);
      else history.pushState({ sharerShell: true, page: target }, '', target);
    } catch (e2) {}
  }

  function go(url, opts) {
    if (isAppPage(url)) visit(url, opts);
    else if (isEmbedMode()) topNavigate(url);
    else location.href = url;
  }

  function prefetch() {
    TAB_PAGES.forEach(function (p) {
      if (fileName(location.href) === p) return;
      var l = document.createElement('link');
      l.rel = 'prefetch';
      l.href = embedHref(p);
      l.as = 'document';
      document.head.appendChild(l);
    });
  }

  function installNavigateIntercept() {
    if (!window.navigation || typeof window.navigation.addEventListener !== 'function') return;
    window.navigation.addEventListener('navigate', function (e) {
      try {
        if (!e.canIntercept || e.hashChange || e.downloadRequest) return;
        if (e.navigationType === 'reload' || e.navigationType === 'traverse') return;
        var dest = e.destination && e.destination.url;
        if (!dest) return;
        var u = new URL(dest, location.href);
        if (u.origin !== location.origin) return;
        if (!isAppPage(u.href)) return;
        if (u.searchParams.get('embed') === '1' && isEmbedMode()) return;
        e.intercept({
          handler: function () {
            go(localUrl(u.href));
          }
        });
      } catch (err) {}
    });
  }

  /* ----- 만들기 팝업 ----- */
  var makePop = null;
  var makeFrame = null;
  var makeTimer = 0;

  function ensureMakePop() {
    if (makePop) return;
    makePop = document.createElement('div');
    makePop.className = 'sharer-make-pop';
    makePop.hidden = true;
    makePop.innerHTML = '<div class="sharer-make-backdrop"></div><div class="sharer-make-box" role="dialog" aria-modal="true" aria-label="새 게시물 만들기"></div>';
    makePop.querySelector('.sharer-make-backdrop').addEventListener('click', closeMake);
    document.body.appendChild(makePop);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && makePop.classList.contains('open')) closeMake();
    });
  }

  function openMake(opts) {
    var editId = opts && (typeof opts === 'string' ? opts : opts.edit);
    if (isEmbedMode()) {
      var nav = parentNav();
      if (nav && nav.openMake) { nav.openMake(editId ? { edit: editId } : undefined); return; }
      topNavigate(editId ? ('make.html?edit=' + encodeURIComponent(editId)) : 'make.html');
      return;
    }
    var user = null;
    try { user = JSON.parse(localStorage.getItem('snsUser') || 'null'); } catch (e) {}
    if (!user) { location.href = 'login.html'; return; }
    ensureMakePop();
    if (makePop.classList.contains('open')) {
      if (editId && makeFrame) {
        var want = 'make.html?embed=1&sharer_v=' + ASSET_V + '&edit=' + encodeURIComponent(editId);
        if (makeFrame.getAttribute('src') !== want) makeFrame.src = want;
      }
      return;
    }
    clearTimeout(makeTimer);
    var box = makePop.querySelector('.sharer-make-box');
    box.innerHTML = '';
    makeFrame = document.createElement('iframe');
    makeFrame.title = '새 게시물 만들기';
    makeFrame.setAttribute('allow', 'clipboard-read; clipboard-write');
    makeFrame.addEventListener('load', function () {
      this.classList.add('ready');
      try { this.contentWindow.focus(); } catch (e) {}
    });
    var src = 'make.html?embed=1&sharer_v=' + ASSET_V;
    if (editId) src += '&edit=' + encodeURIComponent(editId);
    makeFrame.src = src;
    makeFrame.title = editId ? '게시물 수정' : '새 게시물 만들기';
    box.appendChild(makeFrame);
    makePop.hidden = false;
    void makePop.offsetWidth;
    makePop.classList.add('open');
    document.documentElement.style.overflow = 'hidden';
  }

  function closeMake() {
    if (!makePop || !makePop.classList.contains('open')) return;
    makePop.classList.remove('open');
    document.documentElement.style.overflow = '';
    clearTimeout(makeTimer);
    makeTimer = setTimeout(function () {
      makePop.hidden = true;
      if (makeFrame) { makeFrame.remove(); makeFrame = null; }
    }, 420);
  }

  function reloadFrame(name, matchId) {
    var fr = frames[name];
    if (!fr || !fr.dataset.src) return;
    if (matchId && fr.dataset.src.indexOf('id=' + encodeURIComponent(matchId)) < 0 &&
        fr.dataset.src.indexOf('id=' + matchId) < 0) return;
    fr.dataset.ready = '0';
    fr.src = fr.dataset.src;
  }

  function refreshAfterPost(data) {
    var msg = { type: 'sharer-feed-refresh', id: data.id, access: data.access };
    var home = frames['index.html'];
    if (home && home.contentWindow) {
      try { home.contentWindow.postMessage(msg, location.origin); } catch (e) {}
    } else {
      window.postMessage(msg, location.origin);
    }
    reloadFrame('user.html');
    if (data.updated && data.id) {
      reloadFrame('view.html', data.id);
      reloadFrame('explore.html');
      if (window.SharerNotify) window.SharerNotify('게시물을 수정했어요.', { type: 'success', title: '게시물' });
      return;
    }
    if ((data.access === 'link' || data.access === 'private') && data.id) {
      setTimeout(function () { go('view.html?id=' + encodeURIComponent(data.id)); }, 350);
    } else if (window.SharerNotify) {
      window.SharerNotify('게시물이 업로드되었습니다.', { type: 'success', title: '게시물' });
    }
  }

  window.SharerAppNav = {
    openMake: openMake,
    closeMake: closeMake,
    visit: visit,
    go: go,
    isAppPage: isAppPage,
    fileName: fileName,
    localUrl: localUrl,
    isEmbed: isEmbedMode,
    isShell: function () { return document.documentElement.classList.contains('sharer-shell-host'); },
    setDmRoomActive: setDmRoomActive
  };
  window.sharerGo = go;

  installNavigateIntercept();

  /* ----- embed ----- */
  if (isEmbedMode()) {
    document.documentElement.classList.add('sharer-embed');
    killSplash();
    stubProgress();

    var fakeSidebar = {
      contentWindow: {
        postMessage: function (data) {
          try { parent.postMessage(data, '*'); } catch (e) {}
        }
      },
      addEventListener: function () {},
      style: {},
      setAttribute: function () {},
      getAttribute: function () { return null; }
    };
    var origById = Document.prototype.getElementById;
    Document.prototype.getElementById = function (id) {
      var el = origById.call(this, id);
      if (!el && id === 'sidebarFrame') return fakeSidebar;
      return el;
    };
    var origQS = Document.prototype.querySelector;
    Document.prototype.querySelector = function (sel) {
      var el = origQS.call(this, sel);
      if (!el && sel && /sidebar/i.test(String(sel))) return fakeSidebar;
      return el;
    };

    document.addEventListener('DOMContentLoaded', killSplash);
    window.addEventListener('load', killSplash);
    setTimeout(killSplash, 0);
    setTimeout(killSplash, 300);

    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var href = a.href;
      if (!href || href.charAt(0) === '#') return;
      try {
        if (new URL(href, location.href).origin !== location.origin) return;
      } catch (err) { return; }
      e.preventDefault();
      e.stopPropagation();
      if (isAppPage(href)) visit(localUrl(href));
      else topNavigate(href);
    }, true);

    return;
  }

  /* ----- 부모 ----- */
  window.addEventListener('popstate', function (ev) {
    var page = (ev.state && ev.state.sharerShell && ev.state.page) || localUrl(location.href);
    if (isAppPage(page) && document.documentElement.classList.contains('sharer-shell-host')) {
      visit(page, { replace: true });
    }
  });

  window.addEventListener('message', function (event) {
    var data = event.data || {};
    if (!data || typeof data !== 'object') return;
    if (data.type === 'sharerAppNav' && data.url) {
      visit(data.url);
      return;
    }
    if (data.type === 'sharerOpenMake') {
      if (event.origin === location.origin) openMake();
      return;
    }
    if (makeFrame && event.source === makeFrame.contentWindow && event.origin === location.origin) {
      if (data.type === 'sharer-close-embed') { closeMake(); return; }
      if (data.type === 'sharer-need-login') { closeMake(); location.href = 'login.html'; return; }
      if (data.type === 'sharer-post-created') { closeMake(); refreshAfterPost(data); return; }
    }
    if (data.type === 'sharerDmRoom') {
      setDmRoomActive(!!data.active);
      return;
    }
    if (data.type === 'updateUser' || data.type === 'setNarrowMode' ||
        data.type === 'activateSearch' || data.type === 'activateExplore' ||
        data.type === 'activateHome' || data.type === 'activateDm' || data.type === 'activateSet' ||
        data.type === 'activateNoti' || data.type === 'activateProfile') {
      var sw = sidebarWin();
      if (sw && event.source !== sw) {
        try { sw.postMessage(data, '*'); } catch (e) {}
      }
    }
    if (data.type === 'requestUserInfo') syncSidebarUser();
  });

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    if (!isAppPage(a.href)) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var target = localUrl(a.href);
    var current = localUrl(location.href);
    if (target === current && !document.documentElement.classList.contains('sharer-shell-host')) return;
    e.preventDefault();
    e.stopPropagation();
    visit(target);
  }, true);

  if (sessionStorage.getItem('splashShown')) killSplash();
  window.addEventListener('load', prefetch);
})();
