# ЕГЭ: правки по анализу ошибок ФИПИ 2026 (05.12.2026)

Источник: «Методические рекомендации … на основе анализа типичных ошибок участников ЕГЭ 2026 года по английскому языку» (Вербицкая, Басова, Бондарева, Махмурян; ФИПИ 2026). В КИМ 2027 изменений нет. Решение Виктории: вариант C, тренажёр — в «Тренажеры».

## A. Исправления
- `3. Россия/01. Лексика/russia-holidays-winter-classwork` (карточка 07): концовка образца задания 4 «Write back and tell me what you think!» → «Call me back and tell me what you think!» (ФИПИ: формулы письма в голосовом сообщении — ошибка 2026).
- `Тренажеры/Тренажер 38/essay-templates-38`: «is mentioned by only 9%» → «is chosen by only 9%».
- Плашка «ФИПИ, ЕГЭ 2026: две ошибки» (не mention, а chose/opted for/selected; одна аудитория опроса во всех абзацах) после кнопки памятки в шести материалах 38: `1. Путешествие/05. Письмо/essay-38`, `travel-writing-task38-homework`, `2. Высшая школа/06. Письмо/task38-essay-classwork`, `task38-essay-homework`, `3. Россия/05. Письмо/russia-essay-task38-classwork`, `russia-essay-task38-homework`. Скрипт `Claude outputs/fipi/fixA.py`.

## B. Новый тренажёр
`ege-2027/Тренажеры/Тренажер ФИПИ 2026/fipi-2026-typical-errors` — «01. ФИПИ 2026: типичные ошибки — тренажёр», движок урока 22 (генератор `/home/claude/fipi/build_fipi.py` поверх `/home/claude/l2324/head.py`). 11 страниц: старт со статистикой ФИПИ; аудирование 1–2 (главная мысль, should/Let's, often → Not stated, отрицание); чтение 10 (главная мысль → заголовок, 2 лишних); 25–29 (priceless, tasty, achievements, visitors, entertainment, various, unpredictable); 30–36 (Moreover/However/Although, manage/succeed in, repair, admit); задание 1 — пары слов ФИПИ с озвучиванием (speechSynthesis, en-GB); задание 2 (a new → your, starting point, minimum age, несколько вариантов вопроса); задание 3 (rather than, What jobs, время вопроса, короткий ответ, «interesting question»); задание 4 (концовка голосового, основание для сравнения; фото без подписей); 38 (mention, аудитория). Примеры авторские. 48 автопроверок.

## Локально
Те же правки в 8 локальных файлах `Courses/EGE/…` (прежние — `Courses/EGE/_предыдущие версии ФИПИ 2026 (до 05.12)/`); тренажёр — `Courses/EGE/Тренажеры/Тренажер ФИПИ 2026/01. ФИПИ 2026 — типичные ошибки (тренажёр).html` (фон вшит). В трекере ничего не назначалось.

QA: 390/1280, 48/48, ошибок JS нет, горизонтальной прокрутки нет.
