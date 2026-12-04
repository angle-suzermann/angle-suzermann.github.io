# Карточки ДЗ Starters / Movers / Flyers на 8–17 декабря — 04.12.2026

Запрос Виктории: Starters — Phonics SB pp.30–31 + WB p.15, AS2 SB p.39 + WB pp.36–37; Movers — Phonics SB pp.48–49 / 50–51 + WB pp.24 / 25, AS3 SB p.117 / pp.118–120 + WB p.100 / 101; Flyers — SB p.30 / 31, WB p.26 / 27, Grammar Goals pp.16 / 17 на два урока. Правило: если на дату уже есть карточка — новое на следующий урок (Flyers и Movers вт/чт, Starters чт). Решения Виктории: Flyers — карточку 8.12 (была Review 1 pp.16–17 целиком) пересобрать; Movers — деление по урокам как ниже; Starters — 17.12, срок 24.12. Дополнительные игры — по её ссылкам.

## Карточки (published, назначены 04.12, assignWorksheet ok)
| Группа | Папка | Урок → срок | Домашние части (taskIds) → кружки | Классная | Игры |
|---|---|---|---|---|---|
| Flyers | `as5/Unit 2/homework-2026-12-08/` (пересобрана, тот же id 02850d83…) | 8.12 → 10.12 | workbook WB p.26 (wb1–3, NAS WB 2.3) → u2 sec8; grammar-goals GG5 p.16 Review ex 1–2 (rv1–2) → u2 sec5 | SB p.30 Lesson 7 Speaking | Baamboozle 2297791 |
| Flyers | `as5/Unit 2/homework-2026-12-10/` | 10.12 → 15.12 | workbook WB p.27 ex 3–4 + What I can do (wb1–3) → u2 sec11; grammar-goals GG5 p.17 ex 3 + medals (rv3–4, трек 6) → u2 sec5 | SB p.31 Lesson 8 Think about it! | Baamboozle 4885166 |
| Movers | `as3/Unit 9/homework-2026-12-10/` | 10.12 → 15.12 | workbook WB p.100 Check-up (wb1–3) → u9 sec11; phonics OPW5 WB p.24 o u (ph1–3) → ph21 | SB p.117 (без аудио), Phonics SB pp.48–49 (CD2 09–12, видео o, u) | Wordwall 55496254, Baamboozle 4020323 |
| Movers | `as3/Unit 9/homework-2026-12-15/` | 15.12 → 17.12 | workbook WB p.101 ex 4 + What I can do (wb1–2) → новый Extra (createExtra); phonics OPW5 WB p.25 (ph1–3) → ph22 | SB pp.118–120 Reading time 4 (3.9), Phonics SB pp.50–51 (CD2 13–15) | Wordwall 68648501 |
| Starters | `as2/Unit 3/homework-2026-12-17/` | 17.12 → 24.12 | workbook WB pp.36–37 (wb1–6) → u3 sec10; phonics OPW4 WB p.15 (ph1–2) → ph13 | SB p.39 Writing (без аудио), Phonics SB pp.30–31 (CD1 47–48) | Baamboozle 5021065 |

Starters 10.12 (`as2/Unit 3/homework-2026-12-10/`, карточка другого агента): добавлена только необязательная игра Wordwall 64461872 (gap fill, writing), части и назначение не менялись.

## Детали
- Flyers 8.12: часть grammar-review удалена из partIds пяти строк Homework_Assignments (G66:G70, Google Sheets), прежний grammar-review → u2 sec5 в Bindings остался. Старые файлы gg5-p16-17.jpg и gg5-06.mp3 удалены из папки 8.12 (трек 6 теперь в 10.12).
- Смещения страниц: OPW4 SB/WB +1, OPW5 SB/WB +1, AS2 PB 0 / WB −1, AS3 PB/WB +2. Flyers 2nd ed — скриншоты Виктории. Треки подобраны по номерам на страницах, на слух не проверены.
- Игры: Baamboozle — общий текст без описания содержания (содержание игр не открывалось).
- Генератор: `/home/claude/build_cards2.py` (облако, на базе build_cards.py).

## Проверка
`node build.mjs` PASS; Chrome 390/1440 — без ошибок и горизонтальной прокрутки, части/taskIds = manifest, все медиа отдаются, галочки ставятся; Pages success. Реальную отправку не проверяла.
Локальные копии: `Courses/Academy Stars/AS5/unit 2/homework-2026-12-08|10` (прежняя 8.12 — `_previous/before-rebuild-2026-12-04`), `AS3/unit 9/homework-2026-12-10|15`, `AS2/unit 3/homework-2026-12-17`. Локальной папки Starters 10.12 на компьютере нет — не создавалась.

## Дополнение 04.12 (позже): голосовое чтение и сдвиг Phonics у Movers
- Правило Виктории (постоянное): раздел Phonics со Story — всегда голосовое чтение; из Academy Stars диалоги и отрывки из текстов — всегда голосовое чтение, без напоминания. Часть `story-voice` / `reading-voice`, `photo:false`, голосовое в Telegram со скриншотом.
- Movers 8.12 (`as3/Unit 9/homework-2026-12-08/`, id 09949557…, карточка с 3.12 без своих медиа) пересобрана с собственными img/audio/video: WB pp.98–99 (→ u9 sec10) + Phonics o, u WB p.24 (→ ph21); игры Wordwall Unit 9 voc, have to, Baamboozle 4020323. Назначена mo1, mo2 (впервые).
- Movers 10.12: Phonics review WB p.25 (→ ph22) + story-voice «The Lady and the Dog» (трек 15, → ph22); игра Why do you need… Movers 15.12: Phonics Unit 6 a (panda) WB p.26, SB pp.52–53, CD2 16–19, видео U_06_a (→ ph23) + reading-voice интервью Dr Hearn PB p.119 (3.9, → тот же Extra, что WB p.101). story-voice убран из partIds 15.12 вручную (G78:G79).
- Flyers 10.12: + reading-voice текст о Mr Brockbank (PB p.31, → u2 sec11). Starters 17.12: story-voice «Seasons» (трек 48, → ph13).
- Не тронуто: Starters 10.12 (без Phonics и не назначена) и дубли WB pp.34–35 / pp.98–99 в карточках 3.12 — ждут решения Виктории.
- Генераторы: `/home/claude/build_cards2.py`, `/home/claude/build_cards3.py`.

## Дополнение 04.12 (ещё позже): Starters Phonics и починка назначений 3.12
- Карточки 3.12 Виктория правила 3.12 (WB pp.34–35 и pp.98–99 вынесены в 10.12 / 8.12), но строки назначения не обновлялись. Исправлено: Movers 3.12 (b331d95f) переназначена с частями grammar-goals (→ u9 sec5), corrections WB p.97 (→ u9 sec8+sec9), phonics (→ ph20), workbook убран (G54:G55). Starters 3.12 (221236d0): wb-functional, wb-check убраны (G50:G51).
- Starters 10.12 (38d8010a…, пересобрана с собственными медиа, тот же id): WB p.34, p.35 (→ u3 sec8+9 / sec11), dialogue-voice PB p.38 ex 4 (1.44, → u3 sec9), Phonics review WB p.15 (→ ph13), story-voice «Seasons» (48, → ph13); 2 игры Wordwall. Назначена st1, st2 (впервые).
- Starters 17.12: Phonics ch, tch (OPW4 Unit 4: WB p.17, SB pp.34–35, CD1 54–57, видео U_04_ch/tch, → ph15; sh пройден 20.11); story-voice убран (G80:G81).
- Генератор: `/home/claude/build_cards4.py`.

## Дополнение 04.12 (вечер): игры-дубли
- Wordwall 38496263 «Are tablets good for children?» убрана из Starters 10.12 (остаётся только в 3.12), коммит aae201b; генератор build_cards4.py исправлен, локальная копия обновлена (прежняя — `AS2/unit 3/_previous/before-remove-tablets-game-2026-12-04`).
- Wordwall 55787671 «Unit 9 vocabulary» стоит в Movers 3.12 и 8.12 — Виктория: «оставь», не трогать.
- Полный handoff для нового чата — в проекте claude.ai «YLE AS2-5»: `claude/handoff-yle-homework-cards-2026-12-04.md`.
