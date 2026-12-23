/* ANGLE storage guard v1 (23.12.2026).
   localStorage у сайта общий для всех страниц (≈5 МБ на браузер). Трекеры кладут туда
   сохранённые копии данных (angleTracker.snapshot.v1.*) — это только кеш для быстрого показа,
   и раньше он не удалялся. Когда память переполнялась, другие страницы молча переставали
   сохранять ответы (так сломалась сортировка в Mad Libs).
   Сторож:
   1) при загрузке убирает кеш трекеров старше 7 дней (его всё равно не показывают)
      и самый старый кеш, если всё хранилище занимает больше ~2 млн символов;
   2) если запись не помещается, удаляет кеш трекеров по одному (сначала самый старый)
      и повторяет запись.
   Ответы учеников, заметки, рисунки, имена и настройки он не трогает — только кеш трекеров. */
(function () {
  if (window.__angleStorageGuard) return;
  window.__angleStorageGuard = 1;
  var LS;
  try { LS = window.localStorage; if (!LS) return; } catch (e) { return; }
  var CACHE_PREFIXES = ['angleTracker.snapshot.v1.'];
  var WEEK = 7 * 864e5, SOFT_LIMIT = 2e6;
  var origSet = Storage.prototype.setItem, origRemove = Storage.prototype.removeItem;

  function allKeys() { var a = []; try { for (var i = 0; i < LS.length; i++) { var k = LS.key(i); if (k != null) a.push(k); } } catch (e) {} return a; }
  function isCache(k) { for (var i = 0; i < CACHE_PREFIXES.length; i++) if (k.indexOf(CACHE_PREFIXES[i]) === 0) return true; return false; }
  function cacheTime(k) { try { var v = JSON.parse(LS.getItem(k)); return (v && +v.time) || 0; } catch (e) { return 0; } }
  function usedChars() { var n = 0; allKeys().forEach(function (k) { try { n += k.length + (LS.getItem(k) || '').length; } catch (e) {} }); return n; }
  function evictOldest(keep) {
    var list = allKeys().filter(function (k) { return isCache(k) && k !== keep; })
      .map(function (k) { return [k, cacheTime(k)]; })
      .sort(function (a, b) { return a[1] - b[1]; });
    if (!list.length) return false;
    try { origRemove.call(LS, list[0][0]); } catch (e) { return false; }
    return true;
  }

  Storage.prototype.setItem = function (k, v) {
    try { return origSet.call(this, k, v); }
    catch (err) {
      if (this !== LS) throw err;
      for (var n = 0; n < 500; n++) {
        if (!evictOldest(String(k))) break;
        try { return origSet.call(this, k, v); } catch (e2) {}
      }
      throw err;
    }
  };

  function housekeeping() {
    try {
      var now = Date.now();
      allKeys().forEach(function (k) { if (isCache(k) && now - cacheTime(k) > WEEK) { try { origRemove.call(LS, k); } catch (e) {} } });
      for (var n = 0; n < 500 && usedChars() > SOFT_LIMIT; n++) { if (!evictOldest(null)) break; }
    } catch (e) {}
  }
  if (window.requestIdleCallback) requestIdleCallback(housekeeping, { timeout: 3000 });
  else setTimeout(housekeeping, 800);

  window.angleStorageReport = function () {
    var groups = {};
    allKeys().forEach(function (k) {
      var g = isCache(k) ? 'Кеш трекеров' : /^angle_ink::/.test(k) ? 'Рисунки на страницах' : /^angle_notes::/.test(k) ? 'Заметки'
        : /^angle_madlibs::/.test(k) ? 'Mad Libs' : /^angleTracker\./.test(k) ? 'Настройки трекеров' : 'Ответы и прочее';
      var len = 0; try { len = k.length + (LS.getItem(k) || '').length; } catch (e) {}
      groups[g] = groups[g] || { keys: 0, chars: 0 }; groups[g].keys++; groups[g].chars += len;
    });
    return { total: usedChars(), groups: groups };
  };
  window.angleClearTrackerCache = function () { allKeys().forEach(function (k) { if (isCache(k)) { try { origRemove.call(LS, k); } catch (e) {} } }); };
})();
