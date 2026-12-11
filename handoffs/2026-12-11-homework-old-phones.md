# Карточки ДЗ не отправлялись со старых телефонов — 11.12.2026

Повод: Flyers жаловались, что карточка 10.12 (`as5/Unit 2/homework-2026-12-10/`, d68aebd1) «не отправляется».

## Что проверено
- Назначение: все 5 учеников Flyers, части workbook + grammar-goals + reading-voice, 10.12 → 15.12, активно.
- Сервер: dryRun для всех пятерых — OK; `#test` в браузере учителя — OK (с фото 10 МБ и только голосовая часть).
- Реальная сдача по карточке есть одна (Антон Л., принята) — на новых телефонах всё работает.

## Причина
`homework-submit.js` и `homework-photos.js` вызывали `crypto.randomUUID()` (Safari < 15.4) и `AbortSignal.timeout()` (Safari < 16, старые Android WebView). На таком телефоне нажатие «Отправить» падало с ошибкой `crypto.randomUUID is not a function` ещё до запроса: ни сообщения, ни отправки. Воспроизведено в Playwright с удалёнными API: старые скрипты — `posts []`, ошибка; новые — отправка проходит.

## Исправление
- В начало `homework-submit.js` и `homework-photos.js` — совместимость: `AbortSignal.timeout`, `crypto.randomUUID`, `Array/String.prototype.at`.
- `student-picker.js`: `??=` заменён на `roster=roster||…` (iOS < 14).
- `build.mjs`: homework-submit `review15`, homework-photos `v=3`, student-picker `v=4` — все карточки всех групп получают новые версии.
- Назначения и части не менялись, переназначение не нужно.

## Открыто
Не проверено на реальном старом телефоне ребёнка. Если жалоба повторится — нужен скриншот экрана после нажатия и модель телефона / версия iOS.
