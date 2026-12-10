# YLE — тесты по юнитам: AS2 Unit 3, AS3 Unit 9, AS5 Unit 2 (10.12.2026)

**Что сделано.** Три постраничных теста по Academy Stars 2nd edition Tests (PDF с ключом и Track 1 от Виктории), оболочка — копия `as3/Unit 8/test` (v4 header, eggdog-стикеры, автосохранение). Прямой вызов трекера убран — результат пишет общий submission-hook; список имён — student-picker.

| Группа | Папка | Название | Автобаллы | Speaking |
|---|---|---|---|---|
| Starters | `as2/Unit 3/test/` | 07. Unit 3 — Gadgets — Test | 27 (ex 1–4, 6) | ex 5 (10) — страница без ввода, на уроке |
| Movers | `as3/Unit 9/test/` | 12. Unit 9 — Sports Camp — Test | 68 (ex 1–6, 9–13) | ex 7–8 — на уроке |
| Flyers | `as5/Unit 2/test/` | 10. Unit 2 — Life in the Past — Test | 65 (ex 1–6, 9–13) | ex 7–8 — на уроке |

Решения Виктории 10.12: весь тест, включая Additional Vocabulary and Grammar; Speaking — отдельной страницей без баллов; ключ AS5 прислан вторым PDF; опубликовать и назначить.

**Отступления от бумажных баллов:** AS3 ex 4 напечатано «/0» → 5; AS3 ex 6 напечатано /5, но три пункта по вопросу и ответу → 6; AS5 ex 6 — вопрос + краткий ответ = 1 балл (класс `.joint`); AS5 ex 13 напечатано /9, а пунктов 10 (5 и 8 из двух частей — по 1 баллу) → 10. AS3 ex 13 и AS2 ex 2 — ответы по смыслу (линии в ключе не читаются однозначно).

**Фоны** — из `C:\Users\vikto\Downloads\фото обложки`: headphones.jpg (AS2), aedrian-salazar (кроссовки, AS3), alyona-chipchikova (ч/б старая улица, AS5).

**Назначение (assignWorksheet):** тест пишут дома (уточнение Виктории 10.12) — kind homework, дата урока 10.12; срок Starters st1–st2 — 24.12, Movers mo1–mo2 и Flyers fl1–fl5 — 15.12. Сначала было назначено как classwork, исправлено через updateExtra (kind, date) и сверено в трекере. requestId `test-as2-u3-2026-12-24`, `test-as3-u9-2026-12-15`, `test-as5-u2-2026-12-15`; записи найдены в трекере.

**QA:** Playwright — все верные 27/27, 68/68, 65/65; одна ошибка попадает в mistakes; шапка 124 px (380) / 94 px (1100); без горизонтальной прокрутки; фон 0.5. Аудио на слух не сверялось.

**Локально:** `Courses/Academy Stars/AS2/unit 3/test/`, `AS3/unit 9/test/`, `AS5/unit 2/test/` — index.html, img/, audio/, source/ (PDF теста; для AS5 и ключ — не публиковать).

**Позже 10.12:** по просьбе Виктории срок тестов Movers и Flyers перенесён на 22.12 (updateExtra due). У Flyers в трекере дата урока уже стояла 22.12 (изменена не агентом) — оставлена как есть.
