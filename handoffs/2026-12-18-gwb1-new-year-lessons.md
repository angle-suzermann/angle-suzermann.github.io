# Gateway B1 — два новогодних урока с домашками (18.12.2026)

Новая тема. Основа — адвент-календарь Cup of ELT (Yuliya Kumicheva): Day 1, 10, 14, 18, 22; картинки и шапки из её файлов.

## Решения Виктории (18.12)
- Все три группы 🐬🐼🐙; ученики 11–13 лет; Present Perfect все группы знают; уроки по 60 минут.
- Урок 1 — итоги года (PP/PS), урок 2 — планы на 2027 (going to / will / first conditional).
- Даты: 🐙 — 24 и 25.12; 🐬🐼 — 21.12 (урок 1); 23 и 28.12 у 🐬🐼 — Mad Libs, урок 2 для них — по решению Виктории (вероятно январь).
- Домашка — онлайн-воркшит с автопроверкой, письмом и голосовым по желанию.

## Опубликовано (не назначено)
`gateway/gateway-to-the-world-b1/Christmas/`:
- `02-my-2026-classwork` — «02. New Year — My 2026 — Classwork»: this or that, пост Лео (noticing PP/PS), practice, торт побед (Day 1), Two truths and a lie. 14 автопроверок.
- `03-my-2026-homework` — recall, time words, «Sonya's year», пост «My 2026 in five moments» 60–80 слов, голосовое по желанию. 16 нумерованных + 8 сортировок.
- `04-my-2027-challenge-classwork` — recall, Up for a challenge (Day 14), диалог Тома и Мии (going to / will / if), practice, NOW / NOT NOW и стемы (Day 18), Challenge buddy (Day 10). 16 автопроверок.
- `05-my-2027-challenge-homework` — recall, going to / will, if chain, план на 2027 60–80 слов. 14 автопроверок.

Оболочка — движок Empower (как уроки Полины 17.12), COURSE_NAME «Gateway to the world B1», метка xdvxrcsn. Генератор: `gw1.py`, `gw2.py`, `gw_common.py`, `lib.py` (облачная сессия; копии — в папке курса, если доступна).

## QA
Playwright 390 и 1100 px: шапка 132/101, без горизонтальной прокрутки, ошибок JS нет; все ключи → 100%, отправка перехвачена (тема «Gateway to the World B1 — New Year — … — имя»), восстановление после перезагрузки.

## Учительская заметка
PDF «Gateway B1 - New Year lessons - teacher notes.pdf» (макет feedback-pdf прототипа) — этапы, минуты, фразы, ключи. Не публикуется.

## Открыто
- Назначение в трекер — Виктория.
- Ошибка генератора исправлена 18.12: PAGE_LABELS с апострофом ломали JS (lib.py → json.dumps).
