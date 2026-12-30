/* ANGLE · img-zoom v2 (30.12.2026) — подключается сборкой ко всем материалам
   Нажатие на картинку задания открывает её крупно поверх страницы.
   Берутся только картинки с непустым alt вне кнопок, ссылок, бейджей, логотипов,
   стикеров, обложек курса и праздничного оформления (fx-*). Пропускаются картинки, которые уже что-то
   делают по нажатию (свой просмотр в карточках ДЗ, выбор ответа, перетаскивание):
   onclick, role=button, draggable, data-val/data-id, курсор pointer/zoom-in.
   data-no-zoom на картинке или блоке отключает. Закрыть: ×, клик по фону, Esc.
   Если картинка больше экрана, второе нажатие показывает её в натуральную
   величину с прокруткой. На телефоне работает обычное увеличение пальцами. */
(function () {
  if (window.__angleImgZoom) return; window.__angleImgZoom = 1;
  var SKIP = /(sticker|badge|logo|icon|cover|avatar|eggdog|completion|(^|\s)fx-)/i;
  var SKIP_SRC = /\/assets\/brand\/|sticker|eggdog|logo|badge/i;
  function eligible(img) {
    if (img.dataset.izOk) return img.dataset.izOk === '1';
    var ok = check(img); img.dataset.izOk = ok ? '1' : '0'; return ok;
  }
  function check(img) {
    if (!img.getAttribute('alt') || img.hidden) return false;
    if (img.closest('a,button,label,select,[data-no-zoom],[onclick],[role="button"],[draggable="true"],[data-val],[data-id],.iz-back')) return false;
    if (img.onclick) return false;
    if (SKIP_SRC.test(img.getAttribute('src') || '')) return false;
    var cur = getComputedStyle(img).cursor;
    if (cur === 'pointer' || cur === 'zoom-in' || cur === 'grab' || cur === 'move') return false;
    for (var n = img; n && n !== document.body; n = n.parentElement) {
      var c = typeof n.className === 'string' ? n.className : '';
      if (SKIP.test(c)) return false;
      if (n.id && /ws-?tools|angle-?badge/i.test(n.id)) return false;
    }
    return true;
  }
  var css = '.iz-zoomable{cursor:zoom-in}' +
    '.iz-back{position:fixed;inset:0;z-index:2147483000;background:rgba(30,22,40,.86);display:flex;align-items:center;justify-content:center;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pinch-zoom pan-x pan-y}' +
    '.iz-back img{max-width:94vw;max-height:88vh;width:auto;height:auto;background:#fff;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.45);cursor:zoom-in;image-rendering:auto}' +
    '.iz-back.iz-full{align-items:flex-start;justify-content:flex-start}' +
    '.iz-back.iz-full img{max-width:none;max-height:none;margin:24px;cursor:zoom-out}' +
    '.iz-x{position:fixed;top:12px;right:14px;z-index:2147483001;width:44px;height:44px;border-radius:50%;border:0;background:#FED500;color:#2D2926;font:700 26px/44px Arial,sans-serif;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.3)}' +
    '.iz-cap{position:fixed;left:0;right:0;bottom:10px;text-align:center;color:#fff;font:14px/1.3 inherit;pointer-events:none;padding:0 60px}';
  function open(src, alt) {
    var back = document.createElement('div'); back.className = 'iz-back';
    back.setAttribute('role', 'dialog'); back.setAttribute('aria-label', alt || 'Image');
    var im = document.createElement('img'); im.src = src; im.alt = alt || '';
    var x = document.createElement('button'); x.type = 'button'; x.className = 'iz-x'; x.setAttribute('aria-label', 'Close'); x.textContent = '×';
    var cap = document.createElement('div'); cap.className = 'iz-cap'; cap.textContent = alt || '';
    back.appendChild(im); document.body.appendChild(back); document.body.appendChild(x); document.body.appendChild(cap);
    var prev = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden';
    function close() { back.remove(); x.remove(); cap.remove(); document.documentElement.style.overflow = prev; document.removeEventListener('keydown', key); }
    function key(e) { if (e.key === 'Escape') close(); }
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    im.addEventListener('click', function () {
      var bigger = im.naturalWidth > window.innerWidth * 0.94 || im.naturalHeight > window.innerHeight * 0.88;
      if (bigger || back.classList.contains('iz-full')) back.classList.toggle('iz-full');
    });
    x.addEventListener('click', close); document.addEventListener('keydown', key); x.focus();
  }
  function init() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented) return;
      var img = e.target && e.target.closest ? e.target.closest('img') : null;
      if (!img || img.closest('.iz-back') || !eligible(img)) return;
      e.stopPropagation();
      e.preventDefault(); open(img.currentSrc || img.src, img.getAttribute('alt'));
    });
    function mark() { [].forEach.call(document.images, function (i) { if (!i.classList.contains('iz-zoomable') && eligible(i)) { i.classList.add('iz-zoomable'); i.title = i.title || 'Нажми, чтобы увеличить'; } }); }
    mark(); setTimeout(mark, 1500); setTimeout(mark, 4000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
