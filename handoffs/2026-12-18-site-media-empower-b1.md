# ANGLE Pages — перенос отдельных MP3 Empower B1+ (18.12.2026)

Продолжает [перенос MP3 A2 Key for Schools](2026-12-18-site-media-a2-key-for-schools.md). По согласованию с Викторией перенесены все 17 отдельных MP3 из дерева `empower-b1/`.

- [angle-media](https://github.com/angle-suzermann/angle-media) опубликовал 17 MP3 из коммита `c742abd` в [Pages run 50324170094](https://github.com/angle-suzermann/angle-media/actions/runs/50324170094). Перенесено 17 032 565 байт без перекодирования. Новая структура URL — `/angle-media/empower-b1/<материал>/audio/…`. До смены ссылок все 17 URL проверены по SHA-256, MIME и ответу 206 на запрос диапазона.
- На основном сайте изменены 14 подключений на семи страницах. У трёх перенесённых файлов действующих подключений в текущих исходниках нет: `personality-classwork/audio/track04-05.mp3`, `review-extension-homework/audio/listening-advertising-story.mp3` и `5a-future-forms-classwork-lexical/audio/listening.mp3`. Встроенное медиа, файлы и ссылки `assets/media/`, назначения и исходные версии в `Courses/` сохранены.
- Исходные 17 файлов и прежние семь HTML сохранены вне дерева сборки в локальной папке `work/_previous/angle-site-empower-b1-media`. Старые прямые URL отдельных файлов исключены из основного артефакта. Бюджеты и таймауты публикации те же.
- Для отката восстановить только семь прежних HTML и 17 MP3 из Git или локального `_previous`, затем пересобрать и опубликовать основной сайт.
