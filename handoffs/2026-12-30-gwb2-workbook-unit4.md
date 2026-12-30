# Gateway B2 — Workbook Unit 4, пять домашек (30.12.2026)

Запрос Виктории: интерактивная домашка по Workbook Unit 4 (pp. 30–34) отдельно по разделам, все задания обязательны, для Ульяны (ЕГЭ). Сначала страницы были положены в `ege-2027/Ульяна/`; по решению Виктории в тот же день перенесены в папку курса, из личной папки удалены. Личных отсылок в текстах нет.

## Опубликовано — `gateway/gateway-to-the-world-b2/Unit 4/`
- 09 `wb-vocabulary-in-context-homework` (p. 30) — 46 автопроверок: страница Recall (10 прилагательных, SB p. 44) + workbook 36
- 10 `wb-reading-tanyas-blog-homework` (p. 31) — 20, Track 15: workbook 16 + Quiet Power, SB p. 45 ex. 3 (4 вопроса)
- 11 `wb-comparatives-superlatives-homework` (p. 32) — 38
- 12 `wb-noun-suffixes-listening-homework` (p. 33) — 42 + 10 определений (проверяет Виктория), Track 16
- 13 `wb-articles-ability-homework` (p. 34) — 31

`assets/assign-task.js`: для курса `gateway/gateway-to-the-world-b2` окно «Назначить задание» теперь предлагает планы ЕГЭ (Мария, Ульяна); раньше учеников у курса не было.

Выбор имени (решение Виктории 30.12): в `assets/homework-students.json` у курса `gateway/gateway-to-the-world-b2` четыре имени — Вера Е., Катя К. (B2), Мария А., Ульяна Л. (ЕГЭ). Список действует на всех страницах курса с полем `#studentName`. «Ульяна Л.» совпадает с именем в плане; запись из курса Gateway в план ЕГЭ на живой сдаче не проверена.

Аудио: angle-media `gateway/gateway-to-the-world-b2/unit4-workbook-homework/audio/` (wb-u4-reading.mp3 = Track 15, wb-u4-listening.mp3 = Track 16; mono 64 кбит/с).

## Решения по ключам
- p. 34 ex. 3.1: в учебнике «Anna Freud», в ключе «the Russian Ivan Pavlov» — оставлен текст учебника, проверяется только *the*.
- Сверх ключа засчитываются подходящие по смыслу ответы. P. 30 ex. 4: self-assured, impulsive, caring, sensible, responsible. P. 30 ex. 5: другие сочетания (bad-mannered, good-natured, strong-minded и т. п.). P. 32 ex. 4g: more widely (в ключе widely). P. 33: decisions, actress, self-confidence.
- P. 33 ex. 3: вместо фотографий профессий — слова.

## Движок
Страница «Работа над ошибками · 25.12» с правками только в этих пяти файлах: изменённый после проверки ответ теряет отметку до новой проверки; выбранный вариант сохраняется после перезагрузки; подсказка у пропуска показывается только при ошибке, готовый ответ не показывается; дефис = пробел.

## Проверка
Chromium 390 и 1280: по ключу из Answer Key 100 % на всех пяти, восстановление после перезагрузки, перехваченная отправка (одно письмо, одна запись трекера), шапка 124/94 px, прокрутки вбок и ошибок JS нет. `node build.mjs` — exit 0.

## Локально
`Courses\Gateway\Gateway to the world B2\unit 4\9. workbook homework\` — автономные копии, `audio\`, генератор и проверка в `_сборка\`.

## Назначено 30.12 (по просьбе Виктории, план `ege-ulyana`, Block 3, весь воркшит, через «+ Add task» в трекере)
- 09 Vocabulary — 04.01.2027, срок 06.01
- 10 Reading — 06.01.2027, срок 08.01
- 11 Grammar 1 — 08.01.2027, срок 11.01

12 и 13 не назначены. Сохранение проверено после перезагрузки трекера. Публикация 30.12 задержалась: GitHub Actions не выдавал runner (очередь с 16:17 UTC).
