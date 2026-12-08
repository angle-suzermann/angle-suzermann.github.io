# 08.12.2026 — Gateway B1 Unit 2: A blog post (classwork с совместным письмом)

## Что сделано

Опубликован `gateway/gateway-to-the-world-b1/Unit 2/blog-post-classwork/` — «02. Unit 2 — A Blog Post — Classwork», SB p. 27, `ws:kind` classwork. В трекер не назначался (решение Виктории). Домашка по WB не делалась (решение Виктории: только classwork).

Страницы:
1. Учебная цель; ex. 1 — история по фото a–d (фото вырезаны из SB p. 27, `img/photo-a…d.jpg`).
2. Блог Милы «Kids doing good!» (текст SB), сравнение со своей историей, 5 MCQ по тексту, сопоставление фото a–d с эпизодами истории.
3. Ex. 3: какие выражения из Writing bank есть в тексте (Yes/No, ключ сверен с текстом: есть It all started when, Then, Meanwhile, Suddenly, Finally, A few minutes later, The next day; нет At first, Next, In the end). Затем моя история «a cat in a tree» с банком слов (7 пропусков, одно лишнее выражение; в трёх пропусках принимаются два варианта).
4. Past simple / past continuous по предложениям из блога: 8 полей, включая вопросы с were/did и отрицание didn't stop (ключи мои).
5. План по ex. 4 (7 вопросов) + заголовок; задание 5a — групповой блог от лица «we».
6. **Совместное письмо**: `collab.js`, режим shared, две кнопки групп — «🐬 Dolphins» → `gwb1-u2-blog-post-dolphins`, «🐼 Pandas» → `gwb1-u2-blog-post-pandas`. Выбор хранится в `localStorage gwb1-u2-collab-group`; `?room=` главнее кнопок. Учительский режим из панели — та же страница, группа переключается кнопкой.
7. Чек-лист 5b — Writing checklist SB p. 141 (10 пунктов; в «Content», «Linkers» и «Grammar» добавлены пункты задания 5a, слова последовательности и past simple / continuous), отзыв о блоге другой группы, Exam tip (критерии хорошей оценки), Check & Submit.

Движок и оболочка — из Unit 7 classwork (тот же код MCQ, банков слов, сопоставления, сохранения, отправки и кнопки копирования, `window.angleOwnSendFallback = true`). Фон — фото полицейской ленты из папки обложек Виктории (`Downloads/фото обложки/david-von-diemar-jM6Y2nhsAtk-unsplash.jpg`, по её просьбе), уменьшено до 1067×1600.

Исходник на компьютере: `Courses/Gateway/Gateway to the world B1/unit 2/blog post/Unit 2 - Blog Post Classwork.html` + `img/`; рендер страницы SB — `raw/sb-027.jpg`.

## Проверено (Playwright, собранный сайт, внешние запросы перехвачены)

- ПК 1280 и телефон 390: нет горизонтальной прокрутки и ошибок страницы; шапка 101 / 132 px.
- Все верные ответы — 34/34; тема письма «Gateway to the world B1 — Unit 2 — A Blog Post — Classwork — имя»; в письме группа, план, чек-лист, критерии, ошибки.
- После перезагрузки восстанавливаются MCQ, банк слов, сопоставление, поля и страница.
- Кнопка группы открывает нужную комнату. Живая комната Firebase не проверялась (в тестовой среде нет сети — «Connection error», как в Unit 7).
