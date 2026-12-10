# Gateway B1 — Unit 2 Test (10.12.2026)

**Что сделано.** Новый материал `gateway/gateway-to-the-world-b1/Unit 2/test/` — «03. Unit 2 — Test» по официальному Progress Test Unit 2 **Standard** (Macmillan, Tests and exams 2, `B1_U2_Test_Standard.pdf`, ключ, аудио `B1_U2_Test.mp3`). Решения Виктории 10.12: версия Standard (как Unit 1), **без Speaking**, назначить 🐼🐬.

**Структура (8 страниц).** Start → Vocabulary (ex 1–4, 20) → Grammar (ex 5–8, 25) → Use of English (ex 9, 8) → Listening (ex 10–11, 12) → Reading (ex 12–13 авто 12; ex 14 — учитель, 3) → Writing (ex 15 блог-пост 80–100 слов с чек-листом из теста, учитель, 10) → Finish. Автопроверка 77 баллов; учитель — 13 (ex 14 + Writing). Итог по книге без Speaking — /90.

**Оболочка** — копия страницы Unit 1 Test (тот же движок, сохранение, копирование результата при сбое отправки). Отличия:
- прямой вызов трекера (`a:'result'`) убран — результат пишет общий submission-hook (поле `score` «x / 77 (…%)»);
- ex 13 (исправить ошибку, целое предложение) проверяется по смыслу: `data-must` (регулярные выражения через `;;`) + `data-not` (исходная ошибка); модельный ответ из ключа уходит в письмо;
- ex 14 (`#reasons`) и ex 15 (`#essay`) сохраняются на устройстве и уходят в письмо (`ex14_reasons`, `writing`);
- фон — фото с полицейской лентой из Unit 2 blog-post-classwork.

**Отступления от ключа (сообщены Виктории):**
- ex 11 вопрос 2 «Why did the boy go to the window?» — в ключе B (He heard a horse), но в аудиоскрипте: «I heard someone shouting outside. So, I went to the window» → в тесте засчитывается **C**. В печатном тесте у ex 11 два пункта «3» — перенумерованы 1–6.
- ex 10 п. 5 — кроме «find» принимается «see»; п. 4 — «bicycle» и «bike»; п. 2/6 — с артиклем the.

**QA (Playwright, локальная сборка, перехват запросов):** все верные → 77/77, письмо с score/writing_status, хук пишет 100%; с ошибками → 74/77, mistakes с контекстом и правильным ответом; ошибок страницы нет. Без выбора имени из списка отправка не идёт (student-picker).

**Локально:** `Courses/Gateway/Gateway to the world B1/unit 2/unit 2 test/` — `Unit 2 - Test.html`, `audio/`, `img/`, `source/` (PDF теста, ключа и аудиоскрипта — не публиковать). Распакованные файлы также в папке учебника `B1/test exams/unit 2 extracted/`.

**Назначение:** 🐼🐬 — см. дополнение ниже, когда будет выполнено.
