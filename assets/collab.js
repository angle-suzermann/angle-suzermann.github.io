/* ANGLE collaborative writing — совместное письмо в реальном времени.
   Подключение: см. _templates/collab-snippet.html.
   Хранилище: Firebase Realtime Database (адрес — в assets/collab-config.js).

   Разметка на странице:
     <div class="collab" data-room="unit9-story"
          data-mode="blocks"                 blocks | shared (по умолчанию blocks)
          data-prompt="Write a story…"></div>

   Режимы (учитель переключает на странице, выбор хранится в комнате):
     blocks — у каждого свой блок, остальные видят его вживую, но не правят;
     shared — общий текст из абзацев: каждый правит только свои, новые добавляются кнопкой.
   Форматирование (v4, 09.12.2026): у каждого поля панель — жирный, курсив, подчёркивание,
   выравнивание, отступы, маркированный и нумерованный список, очистка. В базе рядом с text
   (простой текст, для правил, подсчёта слов, письма и копирования) хранится html — только
   разрешённые теги, чистится и при записи, и при показе. Если старая вкладка изменила text,
   а html остался прежним, показывается text.
   v7 (09.12.2026): «Скачать всё в PDF» — под каждой частью комментарий учителя (TEACHER'S COMMENT), у учителя и у учеников; письмо и «Скопировать всё» без комментариев.
   v6 (09.12.2026): та же панель форматирования в комментарии учителя (feedback.html рядом с feedback.text).
   v5 (09.12.2026): «Скачать всё в PDF» — все части всех учеников в одном файле (бланк save-writing.js);
   в письме и «Скопировать всё» имя автора стоит перед каждой частью; письмо помечено angle_collab и в трекер не пишется.
   Учитель: ссылка с ?teacher=<teacherKey из collab-config.js>. Это удобство, а не защита. */
(function () {
  'use strict';

  var CDN = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var SEND_DELAY = 300;
  var MAX_TEXT = 5000;
  var MAX_HTML = 20000;

  /* ---------- стили ---------- */
  var css = [
    '.collab{--c-p:var(--purple,#5b2e8b);--c-y:var(--yellow,#ffd400);--c-b:var(--neutral-border,#d9d2e6);font-family:inherit;color:inherit}',
    '.collab *{box-sizing:border-box}',
    '.cb-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:0 0 12px;font-size:14px}',
    '.cb-dot{width:10px;height:10px;border-radius:50%;background:#bbb;flex:none}',
    '.cb-dot.on{background:#2e9e5b}.cb-dot.err{background:#d6453d}',
    '.cb-spacer{flex:1}',
    '.cb-btn{font:inherit;font-weight:700;border:2px solid var(--c-p);background:#fff;color:var(--c-p);border-radius:10px;padding:6px 12px;cursor:pointer}',
    '.cb-btn:hover{background:var(--c-p);color:#fff}',
    '.cb-btn.on{background:var(--c-p);color:#fff}',
    '.cb-btn.main{background:var(--c-y);border-color:var(--c-y);color:#000}',
    '.cb-prompt{margin:0 0 12px;font-weight:700}',
    '.cb-join{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}',
    '.cb-join input{font:inherit;padding:8px 10px;border:2px solid var(--c-b);border-radius:10px;min-width:200px;flex:1}',
    '.cb-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}',
    '.cb-card{border:2px solid var(--c-b);border-radius:14px;background:#fff;padding:10px 12px;display:flex;flex-direction:column;gap:6px}',
    '.cb-card.mine{border-color:var(--c-p)}',
    '.cb-head{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700}',
    '.cb-head .cb-meta{margin-left:auto;font-weight:400;opacity:.65}',
    '.cb-x{border:0;background:none;cursor:pointer;font-size:16px;opacity:.5;padding:0 2px}.cb-x:hover{opacity:1}',
    '.cb-ta,.cb-ro{font:inherit;width:100%;min-height:150px;border:1px solid var(--c-b);border-radius:10px;padding:8px 10px;line-height:1.45;resize:vertical}',
    '.cb-ro{background:#f6f3fb;white-space:pre-wrap;overflow-wrap:anywhere}',
    '.cb-empty{opacity:.55;font-style:italic}',
    '.cb-list{display:flex;flex-direction:column;gap:10px}',
    '.cb-list .cb-ta,.cb-list .cb-ro{min-height:70px}',
    '.cb-note{font-size:13px;opacity:.7;margin:10px 0 0}',
    '.cb-msg{padding:12px;border:2px dashed var(--c-b);border-radius:12px;font-size:14px}',
    '.cb-feedback{border-top:1px solid var(--c-b);margin-top:6px;padding-top:10px;font-size:14px}',
    '.cb-feedback[hidden]{display:none}.cb-feedback-title{font-weight:700;color:var(--c-p);margin-bottom:6px}',
    '.cb-feedback-box[hidden]{display:none}.cb-feedback-ed{min-height:85px;font-size:inherit}',
    '.cb-feedback-text p,.cb-feedback-text div{margin:0}.cb-feedback-text ul,.cb-feedback-text ol{margin:4px 0;padding-left:26px}.cb-feedback-text blockquote{margin:0 0 0 40px;border:0;padding:0}',
    '.cb-feedback-text{white-space:normal;overflow-wrap:anywhere;background:#fff9df;border-left:3px solid var(--c-y);border-radius:8px;padding:10px;line-height:1.45}',
    '.cb-feedback-editor{font:inherit;font-size:16px;width:100%;min-height:85px;resize:vertical;border:1px solid var(--c-b);border-radius:10px;padding:8px;line-height:1.45}',
    '.cb-feedback-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.cb-feedback-actions[hidden]{display:none}.cb-feedback-status{font-size:12px;margin-top:6px}',
    '.cb-tb{display:flex;flex-wrap:wrap;gap:4px;padding:4px;border:1px solid var(--c-b);border-bottom:0;border-radius:10px 10px 0 0;background:#f6f3fb}',
    '.cb-tb button{font:inherit;font-size:14px;line-height:1;min-width:32px;height:30px;padding:0 7px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--c-p);cursor:pointer;display:inline-flex;align-items:center;justify-content:center}',
    '.cb-tb button:hover{background:#fff;border-color:var(--c-b)}',
    '.cb-tb button.on{background:var(--c-p);color:#fff}',
    '.cb-tb .cb-sep{width:1px;align-self:stretch;margin:3px 2px;background:var(--c-b)}',
    '.cb-tb svg{width:16px;height:16px;display:block}',
    '.cb-ed{font:inherit;width:100%;min-height:150px;border:1px solid var(--c-b);border-radius:0 0 10px 10px;padding:8px 10px;line-height:1.45;background:#fff;overflow-wrap:anywhere;outline:none;resize:vertical;overflow:auto}',
    '.cb-ed:focus{border-color:var(--c-p);box-shadow:0 0 0 2px rgba(94,72,119,.15)}',
    '.cb-ed:empty::before{content:attr(data-placeholder);opacity:.45;pointer-events:none}',
    '.cb-list .cb-ed{min-height:70px}',
    '.cb-ro.cb-rich{white-space:normal}',
    '.cb-ed p,.cb-ed div,.cb-rich p,.cb-rich div{margin:0}',
    '.cb-ed ul,.cb-ed ol,.cb-rich ul,.cb-rich ol{margin:4px 0;padding-left:26px}',
    '.cb-ed blockquote,.cb-rich blockquote{margin:0 0 0 40px;border:0;padding:0}',
    '@media (hover:none) and (pointer:coarse){.cb-ta,.cb-ed,.cb-join input{font-size:16px}.cb-tb button{min-width:36px;height:34px}}'
  ].join('\n');
  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  /* ---------- адаптер хранилища ---------- */
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error('load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function getAdapter() {
    if (window.ANGLE_COLLAB_ADAPTER) return Promise.resolve(window.ANGLE_COLLAB_ADAPTER);
    var cfg = window.ANGLE_FIREBASE;
    if (!cfg || !cfg.databaseURL || /ВСТАВЬ|PASTE/i.test(cfg.databaseURL)) {
      return Promise.reject(new Error('config'));
    }
    return loadScript(CDN + 'firebase-app-compat.js')
      .then(function () { return loadScript(CDN + 'firebase-database-compat.js'); })
      .then(function () {
        var app = window.firebase.initializeApp({ databaseURL: cfg.databaseURL, apiKey: cfg.apiKey, projectId: cfg.projectId });
        var db = window.firebase.database(app);
        return {
          on: function (p, cb) { db.ref(p).on('value', function (s) { cb(s.val()); }); },
          status: function (cb) { db.ref('.info/connected').on('value', function (s) { cb(!!s.val()); }); },
          set: function (p, v) { return db.ref(p).set(v); },
          update: function (p, v) { return db.ref(p).update(v); },
          remove: function (p) { return db.ref(p).remove(); }
        };
      });
  }

  /* ---------- утилиты ---------- */
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {}
    return null;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function wc(n) { return n + (n === 1 ? ' word' : ' words'); }
  function words(t) { t = (t || '').trim(); return t ? t.split(/\s+/).filter(function (w) { return !/^(•|\d+\.)$/.test(w); }).length : 0; }
  function rid() { return Math.random().toString(36).slice(2, 10); }
  function safeKey(s) { return String(s).replace(/[.#$\[\]\/]/g, '_'); }

  /* ---------- форматирование: очистка HTML ---------- */
  var ALLOWED = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 's', STRIKE: 's', BR: 'br', DIV: 'div', P: 'div',
    UL: 'ul', OL: 'ol', LI: 'li', BLOCKQUOTE: 'blockquote' };
  var DROP = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, TEMPLATE: 1, SVG: 1, MATH: 1, NOSCRIPT: 1, HEAD: 1, TITLE: 1, META: 1, LINK: 1, INPUT: 1, TEXTAREA: 1, SELECT: 1, BUTTON: 1, IMG: 1, VIDEO: 1, AUDIO: 1 };
  var BLOCKY = { div: 1, li: 1, blockquote: 1, ul: 1, ol: 1 };
  function cleanStyle(src, tag) {
    if (!src || !BLOCKY[tag]) return '';
    var out = [], m;
    m = /text-align\s*:\s*(left|center|right|justify)/i.exec(src.getAttribute('style') || '') || (src.getAttribute('align') ? [0, src.getAttribute('align')] : null);
    if (m && /^(left|center|right|justify)$/i.test(m[1])) out.push('text-align:' + m[1].toLowerCase());
    if (tag !== 'ul' && tag !== 'ol' && tag !== 'li') {
      m = /margin-left\s*:\s*(\d{1,3})px/i.exec(src.getAttribute('style') || '');
      if (m && +m[1] > 0) out.push('margin-left:' + Math.min(+m[1], 240) + 'px');
    }
    return out.join(';');
  }
  function cleanInto(src, dst, doc) {
    for (var n = src.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) { dst.appendChild(doc.createTextNode(n.nodeValue)); continue; }
      if (n.nodeType !== 1) continue;
      var T = n.tagName.toUpperCase();
      if (DROP[T]) continue;
      var tag = ALLOWED[T];
      if (!tag) { cleanInto(n, dst, doc); continue; }   /* span, font, a … — оставить только текст */
      var e = doc.createElement(tag);
      var stl = cleanStyle(n, tag);
      if (stl) e.setAttribute('style', stl);
      if (tag !== 'br') cleanInto(n, e, doc);
      dst.appendChild(e);
    }
  }
  function sanitize(html) {
    if (!html) return '';
    var parsed = new DOMParser().parseFromString('<body>' + String(html) + '</body>', 'text/html');
    var box = document.createElement('div');
    cleanInto(parsed.body, box, document);
    return box.innerHTML;
  }
  function textToHtml(t) {
    var d = document.createElement('div'); d.textContent = t || '';
    return d.innerHTML.replace(/\n/g, '<br>');
  }
  /* простой текст из разметки: абзацы и пункты списков — с новой строки */
  function plainOf(html) {
    var d = document.createElement('div'); d.innerHTML = html || '';
    var out = '';
    (function walk(node, listInfo) {
      for (var n = node.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) { out += n.nodeValue; continue; }
        if (n.nodeType !== 1) continue;
        var t = n.tagName;
        if (t === 'BR') { out += '\n'; continue; }
        if (t === 'UL' || t === 'OL') { if (out && !/\n$/.test(out)) out += '\n'; walk(n, { ol: t === 'OL', i: 0 }); continue; }
        if (t === 'LI') {
          if (out && !/\n$/.test(out)) out += '\n';
          out += listInfo && listInfo.ol ? (++listInfo.i) + '. ' : '• ';
          walk(n, null); out += '\n'; continue;
        }
        if (t === 'DIV' || t === 'BLOCKQUOTE' || t === 'P') {
          if (out && !/\n$/.test(out)) out += '\n';
          walk(n, null); if (!/\n$/.test(out)) out += '\n'; continue;
        }
        walk(n, listInfo);
      }
    })(d, null);
    return out.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '');
  }
  function norm(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }
  /* что показывать: html, если он соответствует тексту (старые вкладки пишут только text) */
  function displayHtml(item) {
    var h = item && item.html ? sanitize(item.html) : '';
    if (h && norm(plainOf(h)) === norm(item.text)) return h;
    return textToHtml(item && item.text);
  }

  var ICON = {
    left: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="1" y="2" width="14" height="2" rx="1"/><rect x="1" y="7" width="9" height="2" rx="1"/><rect x="1" y="12" width="12" height="2" rx="1"/></svg>',
    center: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="1" y="2" width="14" height="2" rx="1"/><rect x="3.5" y="7" width="9" height="2" rx="1"/><rect x="2" y="12" width="12" height="2" rx="1"/></svg>',
    right: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="1" y="2" width="14" height="2" rx="1"/><rect x="6" y="7" width="9" height="2" rx="1"/><rect x="3" y="12" width="12" height="2" rx="1"/></svg>',
    justify: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="1" y="2" width="14" height="2" rx="1"/><rect x="1" y="7" width="14" height="2" rx="1"/><rect x="1" y="12" width="14" height="2" rx="1"/></svg>',
    ul: '<svg viewBox="0 0 16 16" fill="currentColor"><circle cx="2.5" cy="3" r="1.5"/><circle cx="2.5" cy="8" r="1.5"/><circle cx="2.5" cy="13" r="1.5"/><rect x="6" y="2" width="9" height="2" rx="1"/><rect x="6" y="7" width="9" height="2" rx="1"/><rect x="6" y="12" width="9" height="2" rx="1"/></svg>',
    ol: '<svg viewBox="0 0 16 16" fill="currentColor"><text x="0" y="5" font-size="5" font-family="Arial" font-weight="700">1</text><text x="0" y="10" font-size="5" font-family="Arial" font-weight="700">2</text><text x="0" y="15" font-size="5" font-family="Arial" font-weight="700">3</text><rect x="6" y="2" width="9" height="2" rx="1"/><rect x="6" y="7" width="9" height="2" rx="1"/><rect x="6" y="12" width="9" height="2" rx="1"/></svg>',
    indent: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="1" y="2" width="14" height="2" rx="1"/><rect x="7" y="7" width="8" height="2" rx="1"/><rect x="1" y="12" width="14" height="2" rx="1"/><path d="M1 5.5l3.5 2.5L1 10.5z"/></svg>',
    outdent: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="1" y="2" width="14" height="2" rx="1"/><rect x="7" y="7" width="8" height="2" rx="1"/><rect x="1" y="12" width="14" height="2" rx="1"/><path d="M4.5 5.5L1 8l3.5 2.5z"/></svg>',
    clear: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 3h9M7.5 3L5 13"/><path d="M10 9l4 4M14 9l-4 4"/></svg>'
  };
  var TOOLS = [
    { cmd: 'bold', html: '<b>B</b>', title: 'Bold (Ctrl+B)', state: 1 },
    { cmd: 'italic', html: '<i style="font-family:Georgia,serif">I</i>', title: 'Italic (Ctrl+I)', state: 1 },
    { cmd: 'underline', html: '<u>U</u>', title: 'Underline (Ctrl+U)', state: 1 },
    { cmd: 'strikeThrough', html: '<s>S</s>', title: 'Strikethrough', state: 1 },
    { sep: 1 },
    { cmd: 'justifyLeft', html: ICON.left, title: 'Align left', state: 1 },
    { cmd: 'justifyCenter', html: ICON.center, title: 'Center', state: 1 },
    { cmd: 'justifyRight', html: ICON.right, title: 'Align right', state: 1 },
    { cmd: 'justifyFull', html: ICON.justify, title: 'Justify', state: 1 },
    { sep: 1 },
    { cmd: 'insertUnorderedList', html: ICON.ul, title: 'Bulleted list', state: 1 },
    { cmd: 'insertOrderedList', html: ICON.ol, title: 'Numbered list', state: 1 },
    { cmd: 'outdent', html: ICON.outdent, title: 'Decrease indent' },
    { cmd: 'indent', html: ICON.indent, title: 'Increase indent' },
    { sep: 1 },
    { cmd: 'removeFormat', html: ICON.clear, title: 'Clear formatting' }
  ];

  /* ---------- компонент ---------- */
  function init(root) {
    var qs = new URLSearchParams(location.search);
    var room = safeKey(qs.get('room') || root.getAttribute('data-room') || 'default');
    var defMode = root.getAttribute('data-mode') === 'shared' ? 'shared' : 'blocks';
    var prompt = root.getAttribute('data-prompt') || '';
    var cfg = window.ANGLE_FIREBASE || {};
    var q = new URLSearchParams(location.search);
    var isTeacher = !!q.get('teacher') && q.get('teacher') === (cfg.teacherKey || 'angle');
    var base = 'rooms/' + room;
    var uid = store('angle-collab-uid') || ('u' + rid() + rid());
    store('angle-collab-uid', uid);
    var name = isTeacher ? 'Teacher' : (store('angle-collab-name-' + room) || '');
    var data = { mode: defMode, blocks: {}, paras: {} };
    var adapter = null;
    var timers = {};

    root.textContent = '';
    var bar = el('div', 'cb-bar');
    var dot = el('span', 'cb-dot');
    var status = el('span', '', 'Connecting…');
    bar.appendChild(dot); bar.appendChild(status); bar.appendChild(el('span', 'cb-spacer'));
    root.appendChild(bar);
    if (prompt) root.appendChild(el('p', 'cb-prompt', prompt));
    var join = el('div', 'cb-join');
    var body = el('div');
    var foot = el('p', 'cb-note');
    root.appendChild(join); root.appendChild(body); root.appendChild(foot);

    var btnBlocks, btnShared, btnCopy, btnClear, btnSend;
    function mkBtn(label, cls, fn) {
      var b = el('button', 'cb-btn ' + (cls || ''), label); b.type = 'button'; b.addEventListener('click', fn); return b;
    }
    if (isTeacher) {
      btnBlocks = mkBtn('Блок на каждого', '', function () { setMode('blocks'); });
      btnShared = mkBtn('Общий текст', '', function () { setMode('shared'); });
      bar.appendChild(btnBlocks); bar.appendChild(btnShared);
    }
    btnCopy = mkBtn('Скопировать всё', '', copyAll);
    bar.appendChild(btnCopy);
    bar.appendChild(mkBtn(isTeacher ? 'Скачать всё в PDF' : 'Save all as PDF', '', savePdf));
    btnSend = mkBtn(isTeacher ? 'Отправить итог на почту' : 'Send to teacher', 'main', sendResult);
    bar.appendChild(btnSend);
    if (isTeacher) {
      btnClear = mkBtn('Очистить комнату', '', function () {
        if (confirm('Удалить все тексты в этой комнате?')) {
          Promise.all([removeText(base + '/blocks'), removeText(base + '/paras')]).catch(showDeleteError);
        }
      });
      bar.appendChild(btnClear);
    }

    function showDeleteError() {
      status.textContent = 'Could not delete. Check your connection and try again.';
    }
    function removeText(path) {
      if (!adapter) return Promise.reject(new Error('Not connected'));
      Object.keys(timers).forEach(function (p) {
        if (p === path || p.indexOf(path + '/') === 0) {
          clearTimeout(timers[p]); delete timers[p];
        }
      });
      return Promise.resolve(adapter.remove(path));
    }

    function setMode(m) { if (adapter) adapter.set(base + '/mode', m); }

    /* участник появляется у остальных сразу после входа, ещё до первой буквы */
    function announce() {
      if (!adapter || !name || isTeacher || data.mode !== 'blocks' || data.blocks[uid]) return;
      var obj = { uid: uid, name: name, text: '', ts: Date.now() };
      data.blocks[uid] = obj;
      adapter.set(base + '/blocks/' + uid, obj);
    }

    function buildJoin() {
      join.textContent = '';
      if (name || isTeacher) { join.style.display = 'none'; return; }
      join.style.display = '';
      var inp = el('input'); inp.type = 'text'; inp.maxLength = 40; inp.placeholder = 'Your name';
      var go = mkBtn('Join', 'main', function () {
        var v = inp.value.trim().slice(0, 40);
        if (!v) { inp.focus(); return; }
        name = v; store('angle-collab-name-' + room, name);
        buildJoin(); announce(); render(true);
      });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go.click(); });
      join.appendChild(inp); join.appendChild(go);
    }

    function queueSend(path, obj) {
      clearTimeout(timers[path]);
      timers[path] = setTimeout(function () {
        delete timers[path];
        if (adapter) {
          // Patch answer fields, preserving the teacher's feedback on this record.
          var write = adapter.update ? adapter.update(path, obj) : Promise.all(Object.keys(obj).map(function (k) { return adapter.set(path + '/' + k, obj[k]); }));
          Promise.resolve(write).catch(function () { status.textContent = 'Could not save your answer. Check your connection.'; });
        }
      }, SEND_DELAY);
    }
    function own(path, editor, extra, metaEl) {
      function push() {
        var h = sanitize(editor.innerHTML);
        var t = plainOf(h);
        if (!t.trim()) { h = ''; t = ''; }
        metaEl.textContent = wc(words(t));
        if (t.length > MAX_TEXT || h.length > MAX_HTML) {
          status.textContent = 'This part is too long — it is not saved. Shorten it a little.';
          clearTimeout(timers[path]); delete timers[path];
          return;
        }
        var obj = { uid: uid, name: name, text: t, html: h, ts: Date.now() };
        for (var k in extra) obj[k] = extra[k];
        queueSend(path, obj);
      }
      editor.addEventListener('input', push);
      editor.addEventListener('angle-format', push);
      /* вставка — только простой текст, без чужих стилей */
      editor.addEventListener('paste', function (e) {
        var cd = e.clipboardData || window.clipboardData;
        if (!cd) return;
        e.preventDefault();
        var txt = cd.getData('text/plain') || '';
        if (!document.execCommand('insertText', false, txt)) {
          var sel = window.getSelection();
          if (sel.rangeCount) { var r = sel.getRangeAt(0); r.deleteContents(); r.insertNode(document.createTextNode(txt)); r.collapse(false); }
          push();
        }
      });
      editor.addEventListener('drop', function (e) { e.preventDefault(); });
    }

    /* позиция курсора как число символов от начала поля (только для свёрнутого выделения) */
    function caretOffset(root) {
      var sel = window.getSelection();
      if (!sel.rangeCount || !sel.isCollapsed || !root.contains(sel.anchorNode)) return null;
      var r = document.createRange(); r.selectNodeContents(root);
      r.setEnd(sel.anchorNode, sel.anchorOffset);
      return r.toString().length;
    }
    function setCaret(root, n) {
      var sel = window.getSelection();
      if (!sel.rangeCount || !sel.isCollapsed) return;
      if (caretOffset(root) === n) return;
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), node, left = n, last = null;
      while ((node = w.nextNode())) {
        last = node;
        if (left <= node.nodeValue.length) { var r = document.createRange(); r.setStart(node, left); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); return; }
        left -= node.nodeValue.length;
      }
      if (last) { var r2 = document.createRange(); r2.setStart(last, last.nodeValue.length); r2.collapse(true); sel.removeAllRanges(); sel.addRange(r2); }
    }

    var activeEditor = null;
    function makeToolbar(editor) {
      var tb = el('div', 'cb-tb');
      tb.setAttribute('role', 'toolbar'); tb.setAttribute('aria-label', 'Text formatting');
      var btns = [];
      TOOLS.forEach(function (t) {
        if (t.sep) { tb.appendChild(el('span', 'cb-sep')); return; }
        var b = el('button'); b.type = 'button'; b.innerHTML = t.html; b.title = t.title; b.setAttribute('aria-label', t.title);
        b.tabIndex = -1;
        /* mousedown не забирает выделение из поля */
        b.addEventListener('mousedown', function (e) { e.preventDefault(); });
        b.addEventListener('click', function () {
          if (document.activeElement !== editor) editor.focus();
          try { document.execCommand('styleWithCSS', false, false); } catch (e) {}
          /* Chrome после списка/выравнивания иногда ставит курсор в начало строки: вернуть на место */
          var at = caretOffset(editor);
          document.execCommand(t.cmd, false, null);
          if (at != null) setCaret(editor, at);
          editor.dispatchEvent(new Event('angle-format'));
          refreshTools();
        });
        if (t.state) btns.push({ b: b, cmd: t.cmd });
        tb.appendChild(b);
      });
      function refreshTools() {
        var on = document.activeElement === editor;
        btns.forEach(function (x) {
          var s = false;
          if (on) { try { s = document.queryCommandState(x.cmd); } catch (e) {} }
          x.b.classList.toggle('on', !!s);
          x.b.setAttribute('aria-pressed', s ? 'true' : 'false');
        });
      }
      editor.__refreshTools = refreshTools;
      editor.addEventListener('focus', function () { activeEditor = editor; refreshTools(); });
      editor.addEventListener('blur', function () { setTimeout(refreshTools, 0); });
      editor.addEventListener('keyup', refreshTools);
      editor.addEventListener('mouseup', refreshTools);
      return tb;
    }
    document.addEventListener('selectionchange', function () {
      if (activeEditor && document.activeElement === activeEditor && activeEditor.__refreshTools) activeEditor.__refreshTools();
    });

    /* keyed-DOM: чужие блоки обновляем на месте, свои textarea не трогаем во время набора */
    var cards = {};
    var shell = { mode: null, node: null };
    var addBtn = null;

    function ensureShell() {
      if (shell.mode === data.mode) return;
      body.textContent = ''; cards = {}; addBtn = null;
      shell.mode = data.mode;
      shell.node = el('div', data.mode === 'blocks' ? 'cb-grid' : 'cb-list');
      body.appendChild(shell.node);
      if (data.mode === 'shared' && !isTeacher) {
        addBtn = mkBtn('+ Add paragraph', 'main', function () {
          if (!name) { return; }
          var id = 'p' + Date.now().toString(36) + rid().slice(0, 3);
          adapter.set(base + '/paras/' + id, { uid: uid, name: name, text: '', ts: Date.now() });
          pendingFocus = id;
        });
        body.appendChild(addBtn);
      }
      if (btnBlocks) {
        btnBlocks.className = 'cb-btn' + (data.mode === 'blocks' ? ' on' : '');
        btnShared.className = 'cb-btn' + (data.mode === 'shared' ? ' on' : '');
      }
    }
    var pendingFocus = null;

    function cardFor(key, item, path, canEdit, extra) {
      var c = cards[key];
      if (!c) {
        var wrap = el('div', 'cb-card' + (canEdit ? ' mine' : ''));
        var head = el('div', 'cb-head');
        var who = el('span', '', item.name || '—');
        var meta = el('span', 'cb-meta', '');
        head.appendChild(who); head.appendChild(meta);
        if (isTeacher || canEdit && data.mode === 'shared') {
          var x = el('button', 'cb-x', '✕'); x.type = 'button'; x.title = 'Delete';
          x.addEventListener('click', function () { removeText(path).catch(showDeleteError); });
          head.appendChild(x);
        }
        wrap.appendChild(head);
        var field;
        if (canEdit) {
          field = el('div', 'cb-ed');
          field.contentEditable = 'true';
          field.setAttribute('role', 'textbox'); field.setAttribute('aria-multiline', 'true');
          field.setAttribute('aria-label', 'Your text'); field.setAttribute('data-placeholder', 'Write here…');
          field.spellcheck = true;
          own(path, field, extra || {}, meta);
          field.innerHTML = item.text || item.html ? displayHtml(item) : '';
          wrap.appendChild(makeToolbar(field));
        } else {
          field = el('div', 'cb-ro cb-rich');
        }
        wrap.appendChild(field);
        c = cards[key] = { wrap: wrap, who: who, meta: meta, field: field, canEdit: canEdit, path: path };
        makeFeedback(c, path);
        shell.node.appendChild(wrap);
      }
      c.who.textContent = item.name || '—';
      if (c.canEdit) {
        var want = item.text ? displayHtml(item) : '';
        if (document.activeElement !== c.field && !timers[path] && sanitize(c.field.innerHTML) !== want) c.field.innerHTML = want;
      } else {
        var t = item.text || '';
        if (t) {
          c.field.classList.remove('cb-empty');
          var h = displayHtml(item);
          if (c.field.__html !== h) { c.field.innerHTML = h; c.field.__html = h; }
        } else { c.field.classList.add('cb-empty'); c.field.textContent = '…'; c.field.__html = null; }
      }
      c.meta.textContent = wc(words(c.canEdit ? plainOf(sanitize(c.field.innerHTML)) : item.text));
      updateFeedback(c);
      return c;
    }

    // Answer writes patch fields and leave feedback intact. Using the existing
    // blocks/paras paths also works with the deployed room database rules.
    function feedbackValue(c) {
      var parts = c.path.slice(base.length + 1).split('/');
      return ((data[parts[0]] || {})[parts[1]] || {}).feedback || {};
    }
    function rememberFeedback(c, value) {
      var parts = c.path.slice(base.length + 1).split('/');
      var answer = (data[parts[0]] || {})[parts[1]];
      if (!answer) return;
      if (value) answer.feedback = value; else delete answer.feedback;
    }
    function makeFeedback(c) {
      var section = el('div', 'cb-feedback');
      section.appendChild(el('div', 'cb-feedback-title', 'Комментарий учителя'));
      var text = el('div', 'cb-feedback-text');section.appendChild(text);
      c.feedback = { section: section, text: text, editing: false, path: c.path + '/feedback' };
      if (isTeacher) {
        var f = c.feedback;
        var edit = mkBtn('Добавить комментарий', '', function () {
          var fv = feedbackValue(c);
          f.editing = true;f.editor.innerHTML = fv.text ? displayHtml(fv) : '';updateFeedback(c);f.editor.focus();
        });
        /* v6 (09.12.2026): комментарий учителя — с той же панелью форматирования, что у учеников */
        var editor = el('div', 'cb-ed cb-feedback-ed');editor.contentEditable = 'true';
        editor.setAttribute('role', 'textbox');editor.setAttribute('aria-multiline', 'true');
        editor.setAttribute('data-placeholder', 'Ваши замечания к ответу ученика…');editor.setAttribute('aria-label', 'Комментарий к ответу ' + c.who.textContent);
        editor.addEventListener('paste', function (e) {
          var cd = e.clipboardData || window.clipboardData;
          if (!cd) return;
          e.preventDefault();
          document.execCommand('insertText', false, cd.getData('text/plain') || '');
        });
        editor.addEventListener('drop', function (e) { e.preventDefault(); });
        var editorBox = el('div', 'cb-feedback-box');
        editorBox.appendChild(makeToolbar(editor));editorBox.appendChild(editor);
        var actions = el('div', 'cb-feedback-actions');
        var result = el('div', 'cb-feedback-status');result.setAttribute('role', 'status');
        var save = mkBtn('Сохранить комментарий', 'main', function () {
          var html = sanitize(editor.innerHTML), value = plainOf(html).trim();
          if (!value) { result.textContent = 'Напишите комментарий или нажмите «Удалить».';return; }
          if (value.length > MAX_TEXT || html.length > MAX_HTML) { result.textContent = 'Комментарий слишком длинный — сократите его.';return; }
          save.disabled = true;result.textContent = 'Сохранение…';
          var saved = { text: value, html: html, updatedAt: Date.now() };
          adapter.set(f.path, saved).then(function () {
            rememberFeedback(c, saved);
            f.editing = false;save.disabled = false;updateFeedback(c);result.textContent = 'Сохранено — ученик видит комментарий.';
          }).catch(function () { save.disabled = false;result.textContent = 'Не удалось сохранить. Попробуйте ещё раз.'; });
        });
        var cancel = mkBtn('Отмена', '', function () { f.editing = false;result.textContent = '';updateFeedback(c); });
        var remove = mkBtn('Удалить', '', function () {
          if (!confirm('Удалить комментарий учителя?'))return;
          remove.disabled = true;removeDirect.disabled = true;
          adapter.remove(f.path).then(function () { rememberFeedback(c, null);remove.disabled = false;removeDirect.disabled = false;f.editing = false;updateFeedback(c);result.textContent = 'Комментарий удалён.'; })
            .catch(function () { remove.disabled = false;removeDirect.disabled = false;result.textContent = 'Не удалось удалить. Попробуйте ещё раз.'; });
        });
        var removeDirect = mkBtn('Удалить комментарий', '', function () { remove.click(); });
        var viewActions = el('div', 'cb-feedback-actions');viewActions.appendChild(edit);viewActions.appendChild(removeDirect);
        actions.appendChild(save);actions.appendChild(cancel);actions.appendChild(remove);
        section.appendChild(viewActions);section.appendChild(editorBox);section.appendChild(actions);section.appendChild(result);
        f.edit = edit;f.editor = editor;f.editorBox = editorBox;f.actions = actions;f.remove = remove;f.removeDirect = removeDirect;f.viewActions = viewActions;
      }
      c.wrap.appendChild(section);
    }
    function updateFeedback(c) {
      var f = c.feedback, fv = feedbackValue(c), value = fv.text || '';
      f.section.hidden = !isTeacher && !value;
      var shown = value ? displayHtml(fv) : '';
      if (f.text.__html !== shown) { f.text.innerHTML = shown; f.text.__html = shown; }
      f.text.hidden = !value || f.editing;
      if (isTeacher) {
        f.edit.textContent = value ? 'Изменить комментарий' : 'Добавить комментарий';
        f.edit.hidden = f.editing;f.editorBox.hidden = !f.editing;f.actions.hidden = !f.editing;
        f.remove.hidden = !value;
        f.removeDirect.hidden = !value || f.editing;f.viewActions.hidden = f.editing;
      }
    }

    function render(force) {
      if (!adapter) return;
      ensureShell();
      var seen = {};
      var ordered = [];
      if (data.mode === 'blocks') {
        var blocks = Object.assign({}, data.blocks || {});
        var ids = Object.keys(blocks).sort(function (a, b) { return (blocks[a].ts || 0) - (blocks[b].ts || 0); });
        if (name && !isTeacher && !blocks[uid]) blocks[uid] = { uid: uid, name: name, text: '', ts: 0 };
        ids = Object.keys(blocks);
        ids.sort(function (a, b) {
          if (a === uid) return -1; if (b === uid) return 1;
          return String(blocks[a].name).localeCompare(String(blocks[b].name));
        });
        ids.forEach(function (id) {
          var it = blocks[id]; seen[id] = 1;
          var c = cardFor(id, it, base + '/blocks/' + id, id === uid && !isTeacher && !!name, {});
          ordered.push(c.wrap);
        });
      } else {
        var paras = data.paras || {};
        Object.keys(paras).sort().forEach(function (id) {
          var it = paras[id]; seen[id] = 1;
          var mine = it.uid === uid && !isTeacher;
          var c = cardFor(id, it, base + '/paras/' + id, mine, {});
          ordered.push(c.wrap);
          if (pendingFocus === id && mine) { c.field.focus(); pendingFocus = null; }
        });
      }
      Object.keys(cards).forEach(function (k) {
        if (!seen[k]) { cards[k].wrap.remove(); delete cards[k]; }
      });
      // Moving a focused textarea's ancestor blurs it and closes mobile keyboards.
      // Keep that card attached; reorder only the surrounding cards when needed.
      var anchor = null;
      for (var i = ordered.length - 1; i >= 0; i--) {
        var wrap = ordered[i];
        if (!wrap.contains(document.activeElement) && wrap.nextSibling !== anchor) {
          shell.node.insertBefore(wrap, anchor);
        }
        anchor = wrap;
      }
      if (addBtn) addBtn.style.display = name ? '' : 'none';
      foot.textContent = isTeacher
        ? 'Teacher view: you see everything live. Switch the mode at the top.'
        : (data.mode === 'blocks' ? 'You edit only your own box. Everyone else sees it live.' : 'You edit only your own paragraphs. Add a new one to continue the text.');
    }

    function meta(n) { var m = document.querySelector('meta[name="' + n + '"]'); return m ? m.getAttribute('content') : ''; }
    /* части текста по порядку: [{name, text}] — имя автора перед каждой частью */
    function entries(onlyMine) {
      var out = [];
      if (data.mode === 'blocks') {
        Object.keys(data.blocks || {}).forEach(function (k) {
          var b = data.blocks[k];
          if (b && b.text && (!onlyMine || k === uid)) out.push({ name: b.name || 'Student', text: b.text, note: (b.feedback || {}).text || '' });
        });
      } else {
        Object.keys(data.paras || {}).sort().forEach(function (k) {
          var p = data.paras[k];
          if (p && p.text && (!onlyMine || p.uid === uid)) out.push({ name: p.name || 'Student', text: p.text, note: (p.feedback || {}).text || '' });
        });
      }
      return out;
    }
    function compile(onlyMine) {
      return entries(onlyMine).map(function (e) { return e.name + ':\n' + e.text; }).join('\n\n');
    }
    function sendResult() {
      var label = btnSend.textContent;
      var mine = isTeacher ? compile(false) : compile(true);
      if (!isTeacher && !name) { status.textContent = 'Enter your name first'; return; }
      if (!mine) { status.textContent = isTeacher ? 'Комната пока пустая' : 'Write something first'; return; }
      var course = meta('ws:course'), title = meta('ws:title') || document.title;
      var who = isTeacher ? 'вся комната' : name;
      var payload = {
        access_key: '8af30ecf-0d8b-4e1f-aa4b-2b3b76fe8234',
        course: course,
        course_id: meta('ws:formspree'),
        subject: (course ? course + ' — ' : '') + title + ' — ' + who,
        test: title,
        student_name: who,
        group: room,
        mode: data.mode === 'shared' ? 'общий текст' : 'блок на каждого',
        text: mine,
        whole_room: compile(false),
        angle_collab: 'yes',
        submitted_at: new Date().toLocaleString('ru-RU')
      };
      btnSend.disabled = true; btnSend.textContent = '…';
      fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function (r) {
        if (r.ok) { btnSend.textContent = isTeacher ? 'Отправлено ✓' : 'Sent ✓'; setTimeout(function () { btnSend.textContent = label; btnSend.disabled = false; }, 2500); return; }
        return r.json().then(function (d) { throw new Error((d && d.error) || 'error'); });
      }).catch(function (e) {
        btnSend.textContent = label; btnSend.disabled = false;
        status.textContent = 'Could not send: ' + e.message;
      });
    }

    function savePdf() {
      var list = entries(false);
      if (!list.length) { status.textContent = isTeacher ? 'Комната пока пустая' : 'Nothing written yet'; return; }
      var items = list.map(function (e, i) { return { tag: 'PART ' + (i + 1), q: e.name, a: e.text, note: e.note }; });
      var title = meta('ws:title') || document.title;
      var label = (document.getElementById('groupNow') && document.getElementById('groupNow').hidden === false && (document.querySelector('.gp-btns button.on') || {}).textContent) || room;
      var base = (title + ' - ' + String(label).replace(/[^\w\u0400-\u04ff -]+/g, '').trim()).replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
      function go() { window.angleWritingPdf([{ title: 'Our text', items: items }], String(label).trim(), base); }
      if (window.angleWritingPdf) return go();
      var sc = document.createElement('script');
      var m = (document.querySelector('script[src*="collab.js"]') || {}).getAttribute ? document.querySelector('script[src*="collab.js"]').getAttribute('src').match(/^(.*)\/assets\/collab\.js/) : null;
      sc.src = (m ? m[1] : '') + '/assets/save-writing.js?v=12';
      sc.onload = function () { if (window.angleWritingPdf) go(); else status.textContent = 'PDF is not available on this page'; };
      sc.onerror = function () { status.textContent = 'PDF is not available right now'; };
      document.head.appendChild(sc);
    }

    function copyAll() {
      var txt = compile(false);
      function done() { btnCopy.textContent = 'Скопировано'; setTimeout(function () { btnCopy.textContent = 'Скопировать всё'; }, 1500); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, done);
      else done();
    }

    buildJoin();
    getAdapter().then(function (a) {
      adapter = a;
      if (a.status) a.status(function (ok) {
        dot.className = 'cb-dot ' + (ok ? 'on' : 'err');
        status.textContent = ok ? 'Live · ' + room : 'Offline — reconnecting…';
      });
      else { dot.className = 'cb-dot on'; status.textContent = 'Live · ' + room; }
      var firstSnapshot = true;
      a.on(base, function (v) {
        v = v || {};
        // A remote deletion must discard the old editor and its unsent draft.
        // Otherwise its DOM value or debounce timer can resurrect the deleted text.
        ['blocks', 'paras'].forEach(function (kind) {
          Object.keys(data[kind] || {}).forEach(function (id) {
            if (v[kind] && v[kind][id]) return;
            var p = base + '/' + kind + '/' + id;
            clearTimeout(timers[p]); delete timers[p];
            var c = cards[id];
            if (c && c.path === p) { c.wrap.remove(); delete cards[id]; }
          });
        });
        data = { mode: v.mode || defMode, blocks: v.blocks || {}, paras: v.paras || {} };
        if (firstSnapshot) { firstSnapshot = false; announce(); }
        render();
      });
      render();
    }).catch(function (e) {
      dot.className = 'cb-dot err';
      status.textContent = e && e.message === 'config' ? 'Not configured' : 'Connection error';
      body.appendChild(el('div', 'cb-msg', e && e.message === 'config'
        ? 'Совместное письмо не подключено: заполни адрес базы в assets/collab-config.js.'
        : 'Не удалось подключиться к базе. Проверь интернет и обнови страницу.'));
    });
  }

  function boot() {
    var roots = document.querySelectorAll('.collab[data-room]');
    for (var i = 0; i < roots.length; i++) init(roots[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
