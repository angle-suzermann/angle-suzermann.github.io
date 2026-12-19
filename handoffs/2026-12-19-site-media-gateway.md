# ANGLE Pages — общие MP3 Gateway B2+ (19.12.2026)

Продолжает [перенос общих медиа A2 Key, ЕГЭ и Empower](2026-12-19-site-media-shared-av.md). Из `assets/media/` перенесены оставшиеся 20 MP3 Gateway B2+, 1 141 908 байт.

- [angle-media](https://github.com/angle-suzermann/angle-media) опубликовал один экземпляр каждого файла в `shared/gateway/`, с прежним именем и без перекодирования. Коммит `8a14996`, [Pages run 50506297050](https://github.com/angle-suzermann/angle-media/actions/runs/50506297050). До смены ссылок все 20 URL проверены по SHA-256, MIME и ответу `206`.
- На основном сайте переключены 40 кнопок аудиоглоссария на шести страницах Gateway B2+. Это пары classwork/homework для `l1-number-algebra` (16 файлов), `l2-functions-coordinates` (3) и `l4-circles-3d-transformations` (1). В HTML менялись только соответствующие значения `data-src`; плеер, задания и отправка сохранены.
- Старые 20 MP3 и шесть прежних HTML сохранены вне дерева сборки в `work/_previous/angle-site-gateway-shared-media`. Другие файлы `assets/media/`, назначения и локальные материалы `Courses/` сохранены.
- Для отката восстановить 20 прежних путей `assets/media/` и прежние ссылки из предыдущего Git-коммита или локального `_previous`; затем опубликовать основной сайт.
