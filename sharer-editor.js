/* 게시물 입력창: 굵게, 기울임, 밑줄, H1, H2, 구분선만 허용한다. */
(function () {
  'use strict';

  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, SVG: 1, CANVAS: 1, IMG: 1, VIDEO: 1, AUDIO: 1, INPUT: 1, BUTTON: 1, SELECT: 1, TEXTAREA: 1, HEAD: 1, META: 1, LINK: 1, TITLE: 1 };
  var BLOCKS = { DIV: 1, P: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, LI: 1, UL: 1, OL: 1, BLOCKQUOTE: 1, PRE: 1, SECTION: 1, ARTICLE: 1, HEADER: 1, FOOTER: 1, MAIN: 1, ASIDE: 1, NAV: 1, TR: 1, TABLE: 1, FIGURE: 1, FIGCAPTION: 1, DT: 1, DD: 1, DL: 1, ADDRESS: 1, FORM: 1, FIELDSET: 1 };
  var ALLOWED = { B: 1, I: 1, U: 1, H1: 1, H2: 1, HR: 1, BR: 1, DIV: 1 };
  var RENAME = { STRONG: 'B', EM: 'I', P: 'DIV' };

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function tagOf(node) {
    return node.nodeType === 1 ? String(node.tagName).toUpperCase() : '';
  }

  function styleOf(node) {
    var tag = tagOf(node);
    var st = node.style || {};
    var weight = String(st.fontWeight || '');
    var bold = tag === 'B' || tag === 'STRONG';
    if (weight) bold = weight === 'bold' || weight === 'bolder' || parseInt(weight, 10) >= 600;
    var italic = tag === 'I' || tag === 'EM';
    if (st.fontStyle) italic = st.fontStyle === 'italic' || st.fontStyle === 'oblique';
    var deco = String(st.textDecorationLine || st.textDecoration || '');
    var under = tag === 'U' || deco.indexOf('underline') >= 0;
    if (tag === 'A') under = false;
    return { b: bold, i: italic, u: under };
  }

  function blockKind(tag) {
    if (tag === 'H1') return 'h1';
    if (/^H[2-6]$/.test(tag)) return 'h2';
    return 'div';
  }

  /* DOM 을 줄 목록으로 바꾼다. 각 줄은 { kind, runs: [{ text, b, i, u }] } */
  function readLines(root, fromPaste) {
    var lines = [];
    var line = null;

    function open(kind) {
      if (!line) line = { kind: kind, runs: [] };
      return line;
    }
    function close() {
      if (line) { lines.push(line); line = null; }
    }
    function addText(text, kind, f) {
      if (!text) return;
      var l = open(kind);
      var last = l.runs[l.runs.length - 1];
      if (last && last.b === f.b && last.i === f.i && last.u === f.u) last.text += text;
      else l.runs.push({ text: text, b: f.b, i: f.i, u: f.u });
    }

    function walk(node, kind, f) {
      if (node.nodeType === 3) {
        var text = node.nodeValue.replace(/\u00a0/g, ' ').replace(/\u200b/g, '');
        if (fromPaste) {
          text = text.replace(/[\t\r\n ]+/g, ' ');
          if (!line && !text.trim()) return;
          if (!line) text = text.replace(/^ +/, '');
        } else {
          text = text.replace(/\r?\n/g, ' ');
        }
        addText(text, kind, f);
        return;
      }
      if (node.nodeType !== 1 && node.nodeType !== 11) return;
      var tag = tagOf(node);
      if (SKIP[tag]) return;
      if (tag === 'BR') {
        open(kind);
        close();
        return;
      }
      if (tag === 'HR') {
        close();
        lines.push({ kind: 'hr', runs: [] });
        return;
      }
      var next = f;
      if (tag) {
        var s = styleOf(node);
        next = { b: f.b || s.b, i: f.i || s.i, u: f.u || s.u };
        if (tag === 'TD' || tag === 'TH') {
          if (line) addText(' ', kind, f);
        }
      }
      if (BLOCKS[tag]) {
        close();
        var k = blockKind(tag);
        if (k === 'div' && kind !== 'div') k = kind;
        var before = lines.length;
        var inner = k !== 'div' ? { b: false, i: f.i, u: f.u } : next;
        for (var c = node.firstChild; c; c = c.nextSibling) walk(c, k, inner);
        if (line) close();
        else if (!fromPaste && lines.length === before) lines.push({ kind: k, runs: [] });
        return;
      }
      for (var n = node.firstChild; n; n = n.nextSibling) walk(n, kind, next);
    }

    for (var c0 = root.firstChild; c0; c0 = c0.nextSibling) walk(c0, 'div', { b: false, i: false, u: false });
    close();
    return lines;
  }

  function runHtml(r) {
    var h = esc(r.text);
    if (r.u) h = '<u>' + h + '</u>';
    if (r.i) h = '<i>' + h + '</i>';
    if (r.b) h = '<b>' + h + '</b>';
    return h;
  }

  function lineHtml(l) {
    if (l.kind === 'hr') return '<hr>';
    var inner = l.runs.map(runHtml).join('');
    return '<' + l.kind + '>' + (inner || '<br>') + '</' + l.kind + '>';
  }

  function wrap(text, mark) {
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
    if (!m[2]) return text;
    return m[1] + mark + m[2] + mark;
  }

  function runMd(r) {
    var t = r.text;
    if (r.u) t = wrap(t, '__');
    if (r.i) t = wrap(t, '*');
    if (r.b) t = wrap(t, '**');
    return t;
  }

  function toMarkdown(root) {
    var lines = readLines(root, false).map(function (l) {
      if (l.kind === 'hr') return '---';
      var text = l.runs.map(runMd).join('');
      if (!text.trim()) return '';
      if (l.kind === 'h1') return '# ' + text.trim();
      if (l.kind === 'h2') return '## ' + text.trim();
      return text;
    });
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function fromMarkdown(md) {
    if (!md) return '';
    return String(md).replace(/\r\n?/g, '\n').split('\n').map(function (raw) {
      if (raw === '---') return '<hr>';
      var kind = 'div';
      var text = raw;
      if (text.indexOf('# ') === 0) { kind = 'h1'; text = text.slice(2); }
      else if (text.indexOf('## ') === 0) { kind = 'h2'; text = text.slice(3); }
      var html = esc(text)
        .replace(/\*\*\*(.*?)\*\*\*/g, '<b><i>$1</i></b>')
        .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')
        .replace(/\*(.*?)\*/g, '<i>$1</i>')
        .replace(/__(.*?)__/g, '<u>$1</u>');
      return '<' + kind + '>' + (html || '<br>') + '</' + kind + '>';
    }).join('');
  }

  function pasteHtml(html, plain) {
    var lines = [];
    if (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      lines = readLines(doc.body, true).filter(function (l) {
        return l.kind === 'hr' || l.runs.some(function (r) { return r.text.trim(); });
      });
      lines.forEach(function (l) {
        var last = l.runs[l.runs.length - 1];
        if (last && lines.length > 1) last.text = last.text.replace(/ +$/, '');
      });
    }
    if (!lines.length) {
      return esc(String(plain || '').replace(/\r\n?/g, '\n')).replace(/\n/g, '<br>');
    }
    if (lines.length === 1 && lines[0].kind === 'div') return lines[0].runs.map(runHtml).join('');
    return lines.map(lineHtml).join('');
  }

  /* 입력창 안의 허용되지 않은 태그와 속성을 제자리에서 정리한다. */
  function clean(root) {
    var sel = window.getSelection();
    var saved = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    var anchor = saved && root.contains(saved.startContainer) ? { n: saved.startContainer, o: saved.startOffset, en: saved.endContainer, eo: saved.endOffset } : null;
    var changed = false;

    function visit(parent) {
      var node = parent.firstChild;
      while (node) {
        var next = node.nextSibling;
        if (node.nodeType === 8) { parent.removeChild(node); changed = true; node = next; continue; }
        if (node.nodeType !== 1) { node = next; continue; }
        var tag = tagOf(node);
        if (SKIP[tag]) { parent.removeChild(node); changed = true; node = next; continue; }
        var target = ALLOWED[tag] ? tag : (RENAME[tag] || (BLOCKS[tag] ? blockKind(tag).toUpperCase() : ''));
        var s = styleOf(node);
        if (!target && (s.b || s.i || s.u)) target = s.b ? 'B' : (s.i ? 'I' : 'U');
        if (target === tag) {
          if (node.attributes.length) {
            while (node.attributes.length) node.removeAttribute(node.attributes[0].name);
            changed = true;
          }
          visit(node);
        } else if (target) {
          var el = document.createElement(target);
          while (node.firstChild) el.appendChild(node.firstChild);
          if (anchor && anchor.n === node) anchor.n = el;
          if (anchor && anchor.en === node) anchor.en = el;
          parent.replaceChild(el, node);
          changed = true;
          visit(el);
        } else {
          visit(node);
          if (anchor && anchor.n === node) { anchor.o += indexOf(node); anchor.n = parent; }
          if (anchor && anchor.en === node) { anchor.eo += indexOf(node); anchor.en = parent; }
          while (node.firstChild) parent.insertBefore(node.firstChild, node);
          parent.removeChild(node);
          changed = true;
        }
        node = next;
      }
    }
    visit(root);
    if (changed && anchor && root.contains(anchor.n) && root.contains(anchor.en)) {
      try {
        var r = document.createRange();
        r.setStart(anchor.n, Math.min(anchor.o, len(anchor.n)));
        r.setEnd(anchor.en, Math.min(anchor.eo, len(anchor.en)));
        sel.removeAllRanges();
        sel.addRange(r);
      } catch (e) {}
    }
    return changed;
  }
  function indexOf(n) { return Array.prototype.indexOf.call(n.parentNode.childNodes, n); }
  function len(n) { return n.nodeType === 3 ? n.nodeValue.length : n.childNodes.length; }

  function currentBlock(root) {
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return 'div';
    var n = sel.anchorNode;
    while (n && n !== root) {
      var t = tagOf(n);
      if (t === 'H1') return 'h1';
      if (t === 'H2') return 'h2';
      n = n.parentNode;
    }
    return 'div';
  }

  function attach(root, toolbar) {
    var savedRange = null;
    var composing = false;

    function remember() {
      var sel = window.getSelection();
      if (sel && sel.rangeCount && root.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        savedRange = sel.getRangeAt(0).cloneRange();
      }
    }
    function restore() {
      root.focus();
      if (!savedRange || !root.contains(savedRange.startContainer)) return;
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }
    function sync() {
      if (!toolbar) return;
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount || !root.contains(sel.anchorNode)) return;
      remember();
      var block = currentBlock(root);
      toolbar.querySelectorAll('[data-cmd]').forEach(function (btn) {
        var cmd = btn.getAttribute('data-cmd');
        var on = false;
        if (cmd === 'formatBlock') on = btn.getAttribute('data-val').toLowerCase() === block;
        else if (cmd !== 'insertHorizontalRule') { try { on = document.queryCommandState(cmd); } catch (e) {} }
        btn.classList.toggle('on', !!on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    function insertFrom(data) {
      if (!data) return;
      var html = pasteHtml(data.getData('text/html'), data.getData('text/plain'));
      if (!html) return;
      document.execCommand('insertHTML', false, html);
      clean(root);
      sync();
    }

    root.addEventListener('paste', function (e) {
      e.preventDefault();
      insertFrom(e.clipboardData);
    });
    root.addEventListener('drop', function (e) {
      e.preventDefault();
      root.focus();
      insertFrom(e.dataTransfer);
    });
    root.addEventListener('beforeinput', function (e) {
      var t = e.inputType || '';
      if (t.indexOf('format') === 0 && ['formatBold', 'formatItalic', 'formatUnderline', 'formatRemove'].indexOf(t) < 0) e.preventDefault();
    });
    root.addEventListener('compositionstart', function () { composing = true; });
    root.addEventListener('compositionend', function () { composing = false; setTimeout(function () { clean(root); }, 0); });
    root.addEventListener('input', function (e) {
      if (composing || e.isComposing) return;
      clean(root);
      if (root.innerHTML === '<br>') root.innerHTML = '';
    });
    root.addEventListener('focus', function () {
      try { document.execCommand('styleWithCSS', false, false); } catch (e) {}
      try { document.execCommand('defaultParagraphSeparator', false, 'div'); } catch (e) {}
    });
    document.addEventListener('selectionchange', sync);

    if (toolbar) {
      toolbar.addEventListener('mousedown', function (e) {
        if (e.target.closest('[data-cmd]')) e.preventDefault();
      });
      toolbar.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-cmd]');
        if (!btn) return;
        format(btn.getAttribute('data-cmd'), btn.getAttribute('data-val'));
      });
    }

    function format(cmd, val) {
      restore();
      try { document.execCommand('styleWithCSS', false, false); } catch (e) {}
      if (cmd === 'formatBlock') {
        var want = String(val || 'div').toLowerCase();
        if (want !== 'h1' && want !== 'h2') want = 'div';
        if (want !== 'div' && currentBlock(root) === want) want = 'div';
        document.execCommand('formatBlock', false, '<' + want + '>');
      } else if (cmd === 'bold' || cmd === 'italic' || cmd === 'underline' || cmd === 'insertHorizontalRule') {
        document.execCommand(cmd, false, null);
      }
      clean(root);
      sync();
    }

    return {
      format: format,
      getMarkdown: function () { clean(root); return toMarkdown(root); },
      setMarkdown: function (md) { root.innerHTML = fromMarkdown(md); savedRange = null; }
    };
  }

  window.SharerEditor = { attach: attach, toMarkdown: toMarkdown, fromMarkdown: fromMarkdown, pasteHtml: pasteHtml, clean: clean };
})();
