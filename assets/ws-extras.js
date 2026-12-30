/* ANGLE — общие добавки для всех материалов (подключается build.mjs автоматически).
   1) «Сравнить с ключом» (глаз): только просмотр, собственные ответы и баллы не меняются.
      В тестах кнопок нет. Классные и домашние работы используют один общий механизм.
   2) Размер глаза: маленький значок-SVG вместо эмодзи (на iOS эмодзи огромный).
   3) Сопоставление (matching): каждая найденная пара получает свой цвет, а не «всё зелёное». */
(function () {
  'use strict';

  /* Stop listening/speech when the worksheet changes its visible page or tab.
     Covers legacy class/hidden/style navigation, dynamic #stage renderers and
     detached new Audio() players. Merely answering or scrolling is not navigation. */
  (function () {
    if (window.__anglePageAudioGuard) return;
    window.__anglePageAudioGuard = true;
    var players = new Set(), ids = new WeakMap(), nextId = 1;
    function id(node) { if (!ids.has(node)) ids.set(node, nextId++); return ids.get(node); }
    function visible(node) { return !!node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden'; }
    function signature() {
      var parts = [];
      document.querySelectorAll('.page,.tab-panel').forEach(function (node) {
        if (visible(node)) parts.push(id(node));
      });
      // These three older materials replace the entire stage on navigation.
      var stage = document.getElementById('stage');
      if (stage) {
        var tab = document.querySelector('#navDots .active,#stagenav .active,#tabs .tab.active');
        if (tab) parts.push('stage-tab:' + id(tab));
        else if (stage.firstElementChild) parts.push('stage:' + id(stage.firstElementChild));
      }
      return parts.join('|');
    }
    function stop() {
      document.querySelectorAll('audio,video').forEach(function (p) { players.add(p); });
      players.forEach(function (p) { if (!p.paused) p.pause(); });
      var ss = window.speechSynthesis;
      if (ss && (ss.speaking || ss.pending)) ss.cancel();
    }
    var last = signature();
    function check() { var now = signature(); if (now !== last) { last = now; stop(); } }
    var proto = window.HTMLMediaElement && HTMLMediaElement.prototype;
    if (proto) {
      var play = proto.play;
      proto.play = function () { check(); players.add(this); return play.apply(this, arguments); };
    }
    document.addEventListener('play', function (e) {
      if (e.target instanceof HTMLMediaElement) { check(); players.add(e.target); }
    }, true);
    new MutationObserver(check).observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['class','style','hidden']
    });
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); });
  })();

  /* ---------- стили ---------- */
  var EYE = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235E4877' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M1 12s4-7.5 11-7.5S23 12 23 12s-4 7.5-11 7.5S1 12 1 12z'/%3E%3Ccircle cx='12' cy='12' r='3'/%3E%3C/svg%3E\")";
  var PAL = [
    ['#efe6fa', '#6f45a8'], ['#e1effd', '#1f64ad'], ['#ffeed9', '#b85f00'], ['#fde4ee', '#b82a68'],
    ['#dcf6f2', '#0f7d72'], ['#fff5c2', '#8c6f00'], ['#f6e3d9', '#964a26'], ['#e4e8fd', '#3a4bb0']
  ];
  var css =
    '.reveal-btn-sm{box-sizing:border-box!important;width:22px!important;height:22px!important;min-width:0!important;padding:0!important;' +
    'font-size:0!important;line-height:0!important;color:transparent!important;border-radius:50%!important;flex:0 0 auto;' +
    'background-color:#fff!important;background-image:' + EYE + '!important;background-repeat:no-repeat!important;' +
    'background-position:center!important;background-size:12px 12px!important;margin-left:6px;touch-action:manipulation;' +
    'vertical-align:middle;display:inline-block!important;}' +
    '.reveal-btn-sm:hover{background-color:#f6f2fa!important;}' +
    '.ws-locked{cursor:default!important;}.ws-locked-zone,.ws-locked-zone *{cursor:default!important;}' +
    '.reveal-btn-sm.is-teacher{background-color:#fff5c2!important;box-shadow:0 0 0 2px #e0b400!important;}' +
    'input.reveal-filled,select.reveal-filled{background:#e8f7ee!important;border-color:#3fa66b!important;color:#2f8a57!important;}' +
    '.reveal-correct{background:#e8f7ee!important;border-color:#3fa66b!important;color:#2f8a57!important;}' +
    '.angle-answer-preview{position:fixed;right:12px;bottom:72px;max-width:min(420px,calc(100vw - 24px));max-height:60vh;overflow:auto;z-index:2147483000;box-sizing:border-box;padding:16px 42px 16px 16px;border:2px solid #5E4877;border-radius:12px;background:#fff;color:#2D2926;font-size:15px;line-height:1.55;box-shadow:0 4px 20px #0003;white-space:pre-wrap;}' +
    '.angle-answer-preview[hidden]{display:none!important}.angle-answer-preview-close{position:absolute;top:6px;right:8px;min-width:28px;min-height:28px;color:#5E4877;background:#fff;border:0;font:24px/1 sans-serif;cursor:pointer;}';
  PAL.forEach(function (c, i) {
    css += '[data-pc="' + i + '"].matched-correct,[data-pc="' + i + '"].matched{background:' + c[0] + '!important;border-color:' + c[1] +
      '!important;color:' + c[1] + '!important;}';
  });
  var st = document.createElement('style');
  st.setAttribute('data-ws-extras', '');
  st.textContent = css;
  (document.head || document.documentElement).appendChild(st);

  /* ---------- британский голос для озвучки (🔊 и т.п.) ----------
     Все страницы озвучивают через speechSynthesis. Здесь один раз подменяем speak():
     английским фразам ставим en-GB и лучший из доступных британских голосов.
     Другие языки (например, русский) не трогаем. */
  (function () {
    var ss = window.speechSynthesis;
    if (!ss || !window.SpeechSynthesisUtterance || ss.__gbPatched) return;
    ss.__gbPatched = true;
    /* чем выше, тем естественнее: нейронные голоса Edge/Windows, Google UK, затем Apple */
    var PREF = [/natural|online/i, /google uk english/i, /(^|\s)(sonia|ryan|libby|maisie|thomas)\b/i,
      /premium|enhanced/i, /(^|\s)(daniel|kate|serena|oliver|arthur|martha)\b/i];
    var picked = null;
    function isGB(v) { return /^en[-_]GB$/i.test(v.lang || ''); }
    function pick() {
      var vs = ss.getVoices ? ss.getVoices() : [];
      var gb = vs.filter(isGB);
      if (!gb.length) return null;
      for (var i = 0; i < PREF.length; i++) {
        for (var j = 0; j < gb.length; j++) { if (PREF[i].test(gb[j].name)) return gb[j]; }
      }
      return gb[0];
    }
    function refresh() { var v = pick(); if (v) picked = v; }
    refresh();
    if (ss.addEventListener) ss.addEventListener('voiceschanged', refresh);
    var orig = ss.speak;
    ss.speak = function (u) {
      try {
        var l = u && u.lang ? String(u.lang) : '';
        if (u && (!l || /^en/i.test(l))) {
          u.lang = 'en-GB';
          if (!picked) refresh();
          if (picked) u.voice = picked;
          if (!(u.rate > 0) || u.rate > 1) u.rate = 0.95;
        }
      } catch (e) { }
      return orig.call(ss, u);
    };
  })();

  /* ---------- «Показать ответ» ---------- */
  var tm = document.querySelector('meta[name="ws:type"]');
  var type = tm ? (tm.getAttribute('content') || '') : '';
  /* Самопроверка только в классной работе; в домашней работе и в оценочных тестах глазков нет.
     Явный ws:kind главнее; для старых материалов учитываем URL и заголовок. */
  var km = document.querySelector('meta[name="ws:kind"]');
  var kind = km ? (km.getAttribute('content') || '').toLowerCase() : '';
  var route = decodeURIComponent(location.pathname);
  var titleMeta = document.querySelector('meta[name="ws:title"]');
  var title = titleMeta ? titleMeta.content : '';
  /* Решение Виктории 24.12.2026: глазок только в классной работе, в домашней — никогда. */
  var where = route + ' ' + title;
  var isPractice = kind ? kind === 'classwork' : /classwork|классн/i.test(where) && !/homework|домашн|работа над ошибками/i.test(where);
  /* Режим учителя на устройстве (решение Виктории 30.12.2026): включается в панели преподавателя
     (localStorage angle_teacher_device) или ссылкой ?teacher=<ключ>. На таком устройстве глаз есть
     в классных и домашних работах, ключ вписывается прямо в поле с зелёной подсветкой без ввода,
     ответ не фиксируется. На устройствах учеников всё по-прежнему. Тесты и пробники — без глаза. */
  var TKEY = 'vika-sx9jg9';
  var TEACHER = (function () {
    try { if (new URLSearchParams(location.search).get('teacher') === TKEY) return true; } catch (e) { }
    try { return localStorage.getItem('angle_teacher_device') === TKEY; } catch (e) { return false; }
  })();
  window.ANGLE_TEACHER_DEVICE = TEACHER;
  var REVEAL = (type === 'worksheet' || type === 'warmup') && (isPractice || TEACHER) && !/(?:entry-test|mock-test|Пробники)(?:[/.-]|$)/i.test(route);

  function norm(s) { return (s || '').trim().toLowerCase().replace(/['’"]/g, '').replace(/\s+/g, ' '); }
  function getAnswers(el) {
    var d = el.dataset, v = d.accept || d.answer || d.answers || d.ansList || d.answerList || d.ans;
    if (d.acc != null) {
      try { var arr = JSON.parse(d.acc); if (Array.isArray(arr) && arr.length) return arr.map(String); } catch (e) { }
    }
    if (v == null) return [];
    if (/^\s*\[/.test(v)) { try { var j = JSON.parse(v); if (Array.isArray(j)) return j.map(String); } catch (e) { } }
    return v.split('|');
  }
  function getAns(el) { var a = getAnswers(el); return a.length ? a[0] : null; }
  /* A preview is feedback only: never write an answer, change choice/pair state,
     fire input/change, call save/check/submit, or increment a score. */
  var preview;
  function showPreview(message) {
    if (!preview) {
      preview = document.createElement('aside');
      preview.className = 'angle-answer-preview';
      preview.setAttribute('role', 'status');
      preview.setAttribute('aria-live', 'polite');
      var close = document.createElement('button');
      close.type = 'button'; close.className = 'angle-answer-preview-close';
      close.textContent = '×'; close.setAttribute('aria-label', 'Закрыть подсказку');
      close.addEventListener('mousedown', function (e) { e.preventDefault(); });
      close.addEventListener('click', function (e) { e.stopPropagation(); preview.hidden = true; });
      preview.appendChild(close);
      var body = document.createElement('div'); body.className = 'angle-answer-preview-text';
      preview.appendChild(body);
      document.body.appendChild(preview);
    }
    preview.querySelector('.angle-answer-preview-text').textContent = message;
    preview.hidden = false;
  }
  function compare(own, answers) {
    if (!String(own || '').trim()) { showPreview('Сначала введи свой ответ.'); return false; }
    showPreview('Твой ответ: ' + own + '\nПравильный ответ: ' + answers.join(' / ') + '\nОтвет в задании не изменён и теперь закреплён: в результат идёт твой самостоятельный ответ.');
    return true;
  }

  /* ---------- Защита первоначального результата (24.12.2026) ----------
     Когда ключ показан, ответ ученика фиксируется: value поля больше не меняется ни вводом,
     ни плитками word bank, ни скриптами страницы и восстановлением; выбор вариантов,
     сборка из плиток и matching блокируются. Баллы и запись в трекер — самостоятельный
     результат. Фиксация хранится в localStorage (angle_keyview::путь) и после перезагрузки
     применяется снова; сброс страницы её не снимает. Атрибут readonly не ставится:
     движки word bank ищут пропуски по .fib[readonly]. */
  var SKEY = 'angle_keyview::' + location.pathname;
  var store = (function () { try { return JSON.parse(localStorage.getItem(SKEY) || '{}') || {}; } catch (e) { return {}; } })();
  function persist() { try { localStorage.setItem(SKEY, JSON.stringify(store)); } catch (e) { } }
  window.ANGLE_KEYVIEW = { get: function () { return JSON.parse(JSON.stringify(store)); } };
  var NATIVE = {
    INPUT: Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'),
    SELECT: Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')
  };
  function itemId(el, kindKey, sel) {
    var x = el.getAttribute('data-q') || el.getAttribute('data-group') || el.getAttribute('name') || el.id;
    if (x) return kindKey + ':' + x;
    return kindKey + '#' + Array.prototype.indexOf.call(document.querySelectorAll(sel), el);
  }
  function freeze(el, v) {
    var d = NATIVE[el.tagName]; if (!d) return;
    d.set.call(el, v);
    try { Object.defineProperty(el, 'value', { configurable: true, get: function () { return v; }, set: function () { d.set.call(el, v); } }); } catch (e) { }
    el.tabIndex = -1;
    if (el.tagName === 'INPUT') el.setAttribute('inputmode', 'none');
    el.classList.add('ws-locked');
    el.setAttribute('aria-readonly', 'true');
  }
  /* fix: запомнить и применить фиксацию; restore: применить сохранённую без окна ключа */
  function fixField(el, id, restore) {
    var v = restore ? store[id].v : NATIVE[el.tagName].get.call(el);
    if (!restore) { store[id] = { v: v, at: new Date().toISOString() }; persist(); }
    freeze(el, v);
    var z = el.closest && el.closest('.build'); if (z) z.classList.add('ws-locked-zone');
  }
  function fixZone(zone, id, restore) {
    if (!restore) { store[id] = { v: '', at: new Date().toISOString() }; persist(); }
    zone.classList.add('ws-locked-zone');
  }
  (function () {
    var EXEMPT = 'audio,video,a[href],.reveal-btn-sm,.angle-answer-preview,[data-audio],[class*="audio"],[class*="play"],[class*="speak"],[class*="listen"],[class*="sound"]';
    function used(x) { return /(^|\s)used(\s|$)/.test(x.className || ''); }
    /* слово банка, стоящее в зафиксированном пропуске, нельзя «вынуть» обратно */
    function lockedToken(t) {
      var tok = t && t.closest ? t.closest('[data-token]') : null;
      if (!tok || !used(tok)) return false;
      var v = tok.getAttribute('data-token'), locked = 0, n = 0;
      document.querySelectorAll('input.ws-locked').forEach(function (i) { if (i.value === v) locked++; });
      if (!locked) return false;
      Array.prototype.forEach.call(tok.parentNode ? tok.parentNode.children : [], function (x) { if (x.getAttribute('data-token') === v && used(x)) n++; });
      return n <= locked;
    }
    function block(e, hard) {
      var t = e.target;
      if (/^(click|mousedown|pointerdown|touchstart)$/.test(e.type) && lockedToken(t)) { if (hard) e.preventDefault(); e.stopImmediatePropagation(); return; }
      var z = t && t.closest ? t.closest('.ws-locked,.ws-locked-zone') : null;
      if (!z || t.closest(EXEMPT)) return;
      if (e.type === 'keydown' && (e.key === 'Tab' || (/^Arrow/.test(e.key) && t.tagName !== 'SELECT'))) return;
      if (hard) e.preventDefault();
      e.stopImmediatePropagation();
    }
    ['click', 'mousedown', 'dblclick', 'dragstart', 'drop', 'keydown', 'beforeinput', 'paste', 'cut'].forEach(function (n) {
      document.addEventListener(n, function (e) { block(e, true); }, true);
    });
    ['pointerdown', 'touchstart'].forEach(function (n) {
      document.addEventListener(n, function (e) { block(e, false); }, { capture: true, passive: true });
    });
    ['input', 'change'].forEach(function (n) {
      document.addEventListener(n, function (e) {
        var el = e.target; if (!el || !el.classList || !el.classList.contains('ws-locked') || !NATIVE[el.tagName]) return;
        NATIVE[el.tagName].set.call(el, el.value); e.stopImmediatePropagation();
      }, true);
    });
  })();
  function fire(el, name) { try { el.dispatchEvent(new Event(name, { bubbles: true })); } catch (e) { } }
  /* Учительское устройство: ключ прямо в поле, как до 24.12.2026 */
  var T = {
    input: function (inp) {
      if (inp.classList.contains('ws-locked')) return;
      NATIVE.INPUT.set.call(inp, getAns(inp)); inp.classList.add('reveal-filled');
      fire(inp, 'input'); fire(inp, 'change');
    },
    select: function (sel) {
      if (sel.classList.contains('ws-locked')) return;
      var a = norm(getAns(sel));
      Array.prototype.forEach.call(sel.options, function (o) { if (norm(o.value) === a || norm(o.textContent) === a) NATIVE.SELECT.set.call(sel, o.value); });
      sel.classList.add('reveal-filled'); fire(sel, 'change');
    },
    group: function (grp, correct) {
      grp.querySelectorAll('[data-val]').forEach(function (o) { if (norm(o.dataset.val) === norm(correct)) o.classList.add('reveal-correct'); });
    },
    match: function (box) {
      var ids = {};
      box.querySelectorAll('[data-id]').forEach(function (e) { ids[e.dataset.id] = 1; e.classList.remove('selected'); e.classList.add('matched-correct'); });
      if (box.hasAttribute('data-total-pairs') || box.id === 'matchContainer') box.dataset.correctCount = String(Object.keys(ids).length);
      try { if (typeof window.updateMatchProgress === 'function') window.updateMatchProgress(); } catch (e) { }
    }
  };
  function mkBtn(fn) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'reveal-btn-sm' + (TEACHER ? ' is-teacher' : '');
    var tip = TEACHER ? 'Показать ответ (учитель)' : 'Сравнить с ключом';
    b.title = tip; b.setAttribute('aria-label', tip);
    // Keep an active answer field focused so opening the key cannot fire its change handler.
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); fn(); });
    return b;
  }
  function addInput(inp) {
    if (inp.__revealDone) return;
    var t = (inp.getAttribute('type') || 'text').toLowerCase();
    if (t === 'checkbox' || t === 'radio' || t === 'hidden' || t === 'button') return;
    if (inp.readOnly && !inp.matches('.fib,.wb-fib,.build-out')) return;
    inp.__revealDone = true;
    var id = itemId(inp, 'in', 'input');
    inp.insertAdjacentElement('afterend', mkBtn(function () {
      if (TEACHER) return T.input(inp);
      if (compare(inp.value, getAnswers(inp)) && !inp.classList.contains('ws-locked')) fixField(inp, id, false);
    }));
    if (store[id] && !TEACHER) fixField(inp, id, true);
  }
  function addSelect(sel) {
    if (sel.__revealDone) return;
    sel.__revealDone = true;
    var id = itemId(sel, 'sel', 'select');
    sel.insertAdjacentElement('afterend', mkBtn(function () {
      if (TEACHER) return T.select(sel);
      var o = sel.options[sel.selectedIndex];
      var shown = compare(sel.value && o ? o.textContent.trim() : '', getAnswers(sel).map(function (a) {
        var match = Array.prototype.find.call(sel.options, function (x) { return norm(x.value) === norm(a); });
        return match ? match.textContent.trim() : a;
      }));
      if (shown && !sel.classList.contains('ws-locked')) fixField(sel, id, false);
    }));
    if (store[id] && !TEACHER) fixField(sel, id, true);
  }
  function addGroup(grp, correct) {
    if (grp.__revealDone) return;
    grp.__revealDone = true;
    var btn = mkBtn(function () {
      if (TEACHER) return T.group(grp, correct);
      var selected = grp.querySelector('[data-val].selected,[data-val].chosen,[data-val].active,[data-val].sel,[data-val].is-selected,[data-val][aria-pressed="true"],[data-val][aria-checked="true"]');
      var key = Array.prototype.find.call(grp.querySelectorAll('[data-val]'), function (o) { return norm(o.dataset.val) === norm(correct); });
      if (compare(selected ? (selected.textContent.trim() || selected.dataset.val) : '', [key ? (key.textContent.trim() || correct) : correct])) fixZone(grp, gid, false);
    });
    var gid = itemId(grp, 'grp', '[data-correct],[data-ans]');
    if (store[gid] && !TEACHER) fixZone(grp, gid, true);
    var item = grp.closest('.item');
    var q = item ? item.querySelector('p') : null;
    if (q) q.insertAdjacentElement('afterend', btn); else grp.insertAdjacentElement('afterend', btn);
  }
  /* Matching: show the pairs as text, never mark DOM elements as matched. */
  function addMatch(box) {
    if (box.__revealDone) return;
    var els = box.querySelectorAll('[data-id]');
    if (els.length < 2) return;
    box.__revealDone = true;
    var row = document.createElement('div');
    row.style.cssText = 'text-align:right;margin:0 0 6px;';
    var btn = mkBtn(function () {
      if (TEACHER) return T.match(box);
      if (!box.querySelector('.matched-correct,.matched')) { showPreview('Сначала попробуй самостоятельно сопоставить пары.'); return; }
      var pairs = Object.create(null);
      box.querySelectorAll('[data-id]').forEach(function (e) { (pairs[e.dataset.id] || (pairs[e.dataset.id] = [])).push(e.textContent.trim()); });
      var lines = Object.keys(pairs).filter(function (id) { return pairs[id].length > 1; }).map(function (id) { return pairs[id].join(' — '); });
      showPreview('Правильные пары:\n' + lines.join('\n') + '\nТвой результат не изменён и теперь закреплён.');
      fixZone(box, mid, false);
    });
    var mid = itemId(box, 'match', '[data-total-pairs],.match-wrap,.match-grid,#matchContainer');
    if (store[mid] && !TEACHER) fixZone(box, mid, true);
    btn.title += ' (все пары)';
    row.appendChild(btn); box.parentNode.insertBefore(row, box);
  }
  function scanReveal(root) {
    if (!REVEAL || !root || root.nodeType !== 1) return;
    var boxes = [root].concat(Array.prototype.slice.call(root.querySelectorAll ? root.querySelectorAll('[data-total-pairs],.match-wrap,.match-grid,#matchContainer') : []));
    var up = root.closest ? root.closest('[data-total-pairs],.match-wrap,.match-grid,#matchContainer') : null;
    if (up) boxes.push(up);
    boxes.forEach(function (b) {
      if (b.matches && b.matches('[data-total-pairs],.match-wrap,.match-grid,#matchContainer')) addMatch(b);
    });
    var all = [root].concat(Array.prototype.slice.call(root.querySelectorAll ? root.querySelectorAll('input,select,[data-correct],[data-ans]') : []));
    all.forEach(function (el) {
      var tag = el.tagName;
      if (tag === 'INPUT') { if (getAns(el) !== null) addInput(el); }
      else if (tag === 'SELECT') { if (getAns(el) !== null) addSelect(el); }
      else if (el.hasAttribute) {
        if (el.hasAttribute('data-correct') && el.querySelector('[data-val]')) addGroup(el, el.dataset.correct);
        else if (el.hasAttribute('data-ans') && el.querySelector('[data-val]')) addGroup(el, el.dataset.ans);
      }
    });
  }

  /* ---------- цвета пар в сопоставлении ---------- */
  var pairCount = 0;
  function colorize(els) {
    els.forEach(function (e) { if (e.dataset && e.dataset.pc && !e.classList.contains('matched-correct')) delete e.dataset.pc; });
    var fresh = els.filter(function (e) { return e.classList.contains('matched-correct') && !e.dataset.pc; });
    if (!fresh.length) return;
    var byId = {}, rest = [];
    fresh.forEach(function (e) {
      var id = e.dataset.id || e.dataset.pair || e.dataset.match;
      if (id != null) (byId[id] = byId[id] || []).push(e); else rest.push(e);
    });
    Object.keys(byId).forEach(function (k) {
      var c = pairCount++ % PAL.length;
      byId[k].forEach(function (e) { e.dataset.pc = c; });
    });
    for (var i = 0; i < rest.length; i += 2) {
      var c2 = pairCount++ % PAL.length;
      rest[i].dataset.pc = c2;
      if (rest[i + 1]) rest[i + 1].dataset.pc = c2;
    }
  }

  function start() {
    scanReveal(document.body);
    /* страницы, которые достраивают разметку (data-total-pairs и т.п.) уже после загрузки */
    window.addEventListener('load', function () { scanReveal(document.body); });
    setTimeout(function () { scanReveal(document.body); }, 600);
    setTimeout(function () { scanReveal(document.body); }, 2000);
    colorize(Array.prototype.slice.call(document.querySelectorAll('.matched-correct')));
    new MutationObserver(function (muts) {
      var changed = [];
      muts.forEach(function (m) {
        if (m.type === 'attributes') { if (m.attributeName === 'class') { if (changed.indexOf(m.target) < 0) changed.push(m.target); } else scanReveal(m.target); }
        else m.addedNodes.forEach(scanReveal);
      });
      if (changed.length) colorize(changed);
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class','data-answer','data-answers','data-accept','data-acc','data-correct','data-ans'] });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
