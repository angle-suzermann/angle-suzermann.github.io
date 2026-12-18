# Встроенное аудио ЕГЭ вынесено в angle-media (18.12.2026)

Решение Виктории 18.12: заменить октябрьское правило о самодостаточных воркшитах ЕГЭ — записи аудирования больше не вшиваются в веб-версии, а лежат в angle-media. Продолжает [итоговую проверку варианта B](2026-12-18-site-media-option-b-final.md).

## Что сделано

- Из 15 страниц извлечены все плееры `<audio src="data:audio/mpeg;base64,…">` — 47 подключений, 44 уникальных записи, 57,5 МБ. Байты записей не перекодировались (моно, 24–40 кбит/с). Одинаковые записи опубликованы один раз и переиспользуются: Russia task1/task2 classwork берут общую запись из travel task1/task2 classwork; в travel task3-9 classwork две одинаковые вставки — один файл.
- angle-media: коммит `f9beecd`, Pages run успешен, 444,2 МБ из 940. Все 44 URL проверены до переключения: ответ 206, тип аудио, размер совпадает с извлечённым байт в байт.
- Основной сайт: в 15 HTML заменены только адреса `src` (данные → полный HTTPS URL). Задания, ключи сохранения, отправка, фон, шрифт и стикеры не менялись. Страницы стали легче примерно на 80 МБ (например, travel task1 homework 11,5 МБ → 0,5 МБ).
- Не тронуты (решение Claude, малый объём и риск сломать таймер): короткие звуки таймера и вопросы интервью в объекте `SND` страниц говорения «Россия» 1–4 (по 1–80 КБ, вместе меньше 1 МБ).
- `build.mjs`: новая проверка — сборка падает на `src="data:audio/…"` и `src="data:video/…"` в материале. Ни одна текущая страница её не задевает (`SND` в скриптах — не `src=`).
- CLAUDE.md: раздел «Аудио и видео для новых карточек ДЗ» переименован в «Аудио и видео в материалах» и распространён на все материалы; исключение ЕГЭ в «Чего делать нельзя» сужено до фона, шрифта, стикеров и звуков `SND`, папка «3. Россия» добавлена в исключение явно.
- Прежние 15 HTML (84 МБ) сохранены в `D:\Вика\воркинг\Obsidian storage\ANGLE\angle-site\_previous\2026-12-18-ege-embedded-audio\`. Копии в `Courses/` не менялись и остаются самодостаточными. Рабочая копия репозитория на D: не тронута (отстаёт от GitHub, чужие правки).

## Страницы и файлы (`angle-media/ege-2027/<slug>/audio/`)

| Страница | Плееров | Файлы |
|---|---:|---|
| `travel-listening-task1-classwork` | 5 | track-01.mp3, track-02.mp3, track-03.mp3, track-04.mp3, track-05.mp3 |
| `travel-listening-task1-homework` | 5 | track-01.mp3, track-02.mp3, track-03.mp3, track-04.mp3, track-05.mp3 |
| `travel-listening-task2-classwork` | 4 | track-01.mp3, track-02.mp3, track-03.mp3, track-04.mp3 |
| `travel-listening-task2-homework` | 4 | track-01.mp3, track-02.mp3, track-03.mp3, track-04.mp3 |
| `travel-listening-task3-9-classwork` | 3 | track-01.mp3, track-02.mp3 |
| `travel-listening-task3-9-homework` | 3 | track-01.mp3, track-02.mp3, track-03.mp3 |
| `russia-holidays-classwork` | 1 | track-01.mp3 |
| `russia-holidays-homework` | 1 | track-01.mp3 |
| `russia-listening-task1-classwork` | 4 | track-01.mp3, track-02.mp3, track-03.mp3, travel-listening-task1-classwork/track-01.mp3 |
| `russia-listening-task1-homework` | 4 | track-01.mp3, track-02.mp3, track-03.mp3, track-04.mp3 |
| `russia-listening-task2-classwork` | 3 | track-01.mp3, track-02.mp3, travel-listening-task2-classwork/track-01.mp3 |
| `russia-listening-task2-homework` | 3 | track-01.mp3, track-02.mp3, track-03.mp3 |
| `russia-listening-task3-9-classwork` | 2 | track-01.mp3, track-02.mp3 |
| `russia-listening-task3-9-homework` | 2 | track-01.mp3, track-02.mp3 |
| `russia-speaking-task3-homework` | 3 | track-01.mp3, track-02.mp3, track-03.mp3 |

## Откат

Вернуть 15 HTML из `_previous` или из предыдущего коммита и опубликовать основной сайт; файлы в angle-media можно оставить.
