/* 내 댓글과 답글을 그 자리에서 고친다. view.html, explore.html 이 같이 쓴다. */
(function () {
  'use strict';

  var store = {};
  var ctx = null;
  var active = null;

  function injectStyle() {
    if (document.getElementById('sharer-comment-edit-style')) return;
    var st = document.createElement('style');
    st.id = 'sharer-comment-edit-style';
    st.textContent = [
      '.comment-own-actions{display:flex;align-items:center;gap:2px;flex-shrink:0}',
      '.comment-edit-btn{background:none;border:none;color:var(--t3,#666);font-size:12px;font-weight:600;cursor:pointer;padding:4px 8px;border-radius:8px;font-family:inherit;transition:color .15s,background .15s,transform .2s cubic-bezier(.34,1.56,.64,1)}',
      '.comment-edit-btn:hover{color:var(--t1,#fff);background:var(--bg3,#1a1a1a)}',
      '.comment-edit-btn:active{transform:scale(.88)}',
      '.comment-edit-box{display:flex;flex-direction:column;gap:8px;margin:6px 0;animation:sharerCommentEditIn .22s ease}',
      '.comment-edit-box .reply-input{width:100%;box-sizing:border-box;min-height:64px;font-size:14px}',
      '@keyframes sharerCommentEditIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}'
    ].join('');
    document.head.appendChild(st);
  }

  function setup(options, comments) {
    ctx = options;
    store = {};
    active = null;
    (comments || []).forEach(function (c) { store[String(c.id)] = c; });
    injectStyle();
  }

  function actions(c, deleteHtml) {
    var id = String(c.id).replace(/[^\w-]/g, '');
    return '<div class="comment-own-actions"><button type="button" class="comment-edit-btn" data-comment-edit="' + id + '">수정</button>' + deleteHtml + '</div>';
  }

  function cancel() {
    if (!active) return;
    active.box.remove();
    active.content.style.display = '';
    active.btn.hidden = false;
    active = null;
  }

  function open(btn) {
    var id = btn.getAttribute('data-comment-edit');
    var c = store[id];
    var me = ctx && ctx.user();
    if (!c || !me || String(c.user_id) !== String(me.id)) return;
    var header = btn.closest('.comment-header');
    var content = header && header.nextElementSibling;
    if (!content || !content.classList.contains('comment-content')) return;
    cancel();

    var box = document.createElement('div');
    box.className = 'comment-edit-box';
    box.innerHTML = '<textarea class="reply-input" maxlength="500" aria-label="댓글 수정"></textarea>' +
      '<div class="reply-compose-actions"><button type="button" class="reply-cancel-btn">취소</button>' +
      '<button type="button" class="reply-submit-btn">저장</button></div>';
    var input = box.querySelector('textarea');
    var save = box.querySelector('.reply-submit-btn');
    input.value = c.text || '';
    content.style.display = 'none';
    btn.hidden = true;
    content.parentNode.insertBefore(box, content);
    var state = { box: box, content: content, btn: btn };
    active = state;

    function grow() {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight + 2, 160) + 'px';
    }
    grow();
    input.addEventListener('input', grow);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    box.querySelector('.reply-cancel-btn').onclick = cancel;
    input.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') cancel();
      else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save.click(); }
    });

    save.onclick = async function () {
      var text = input.value.trim();
      if (!text || save.disabled) return;
      if (text === String(c.text || '').trim()) { cancel(); return; }
      save.disabled = true;
      save.textContent = '저장 중';
      try {
        var rows = await ctx.api('/comments?id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(me.id), {
          method: 'PATCH',
          body: JSON.stringify({ text: text }),
          headers: { Prefer: 'return=representation' }
        });
        if (!rows || !rows.length) throw new Error('not updated');
        c.text = text;
        content.innerHTML = parseMarkdown(text);
        if (active === state) cancel();
      } catch (e) {
        console.error('댓글 수정 실패:', e);
        save.disabled = false;
        save.textContent = '저장';
        if (window.SharerNotify) window.SharerNotify('댓글을 수정하지 못했어요.', { type: 'error', title: '댓글' });
        else alert('댓글을 수정하지 못했어요.');
      }
    };
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-comment-edit]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    open(btn);
  });

  window.SharerCommentEdit = { setup: setup, actions: actions };
})();
