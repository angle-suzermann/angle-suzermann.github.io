# Gateway B2 — Winter Mad Libs (25.12.2026)

**Что сделано.** По PDF Виктории «Winter Mad Libs Pack» (@jubilantenglish) собран интерактив `gateway/gateway-to-the-world-b2/Christmas/02-winter-mad-libs/` — «02. Winter Mad Libs — Fairy tales», classwork, опубликован, не назначен. Дизайн — как у B1 Christmas Mad Libs (ночной фон, снег, гирлянда, цветные части речи, праздничный PDF через `data-sw-text`).

- Игроки: Катя, Вера, Лена, Даня, Соня; каждый выбирает любую из шести историй (The Twelve Months, Rudolph, Frozen, Morozko, A Christmas Carol, The Snow Queen). Слова и догадки сохраняются отдельно на ученика и историю (`angle_madlibs_b2::…`).
- Тексты и пропуски — дословно из пакета; категории расширены формой (past simple, -ing, plural, -ly adverb), подсказки формы как в B1. Гэп «same animal as previous gap» (Snow Queen) подставляется автоматически.
- После истории — расширение из инструкции пакета: «Guess the original» (ключ из Answer Key пакета; допускаются варианты: 12/Twelve, 3/three, presents/gifts, Christmas, palace/castle, rescue/save), затем оригинал с выделенными словами и «Phrases worth stealing» (3–5 чанков из оригинала).
- Разминка: 15 слов из историй по классам слов, с ловушками *friendly / lonely* (прилагательные на -ly).
- Внизу страницы подпись источника: «Stories: Winter Mad Libs Pack by @jubilantenglish».

**Где.** Курс Gateway B2 (Вера, Катя); Лена, Даня и Соня открывают по той же ссылке. Локальная копия и генератор — `Courses\Gateway\Gateway to the world B2\New Year 2026\` (`02. Winter Mad Libs - Fairy tales - CLASSWORK.html`, `_build\build_winter_mad_libs.py`).

**Проверено.** Desktop 1280 и телефон 390: разминка 15/15, три истории полностью (ввод, подсказки, история, проверка догадок, оригинал), SAME-гэп, PDF скачивается в праздничном оформлении; ошибок в консоли нет.

## Дополнение 25.12 — картинки из пакета
По просьбе Виктории добавлены элементы оформления из самих воркшитов (акварель Magnific, ex. Freepik — указано в подписи внизу): еловые ветки в верхних углах фона, зимний пейзаж с домиком внизу фона, птичка на ветке — в первой карточке, в тексте истории и в оригинале. Файлы `img/landscape.webp`, `img/branches-top.webp`, `img/bird-branch.webp` (≈250 КБ вместе); птичке убран белый фон. Бейджу ANGLE добавлена тень, чтобы читался на светлом пейзаже. PDF не изменился. Проверено 1280 и 390, ошибок нет.
Уточнение 25.12: пейзаж показывается целиком, без обрезки (убраны max-height и object-fit) — по просьбе Виктории.
