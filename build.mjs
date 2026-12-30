#!/usr/bin/env node
/* ============================================================
   Сборка сайта с материалами ANGLE.

   Запуск:   node build.mjs
   Результат: папка _site/ — её и публикует GitHub Pages.

   Что делает:
     1. копирует всё нужное в _site/
     2. читает метаданные (<meta name="ws:*">) из самих материалов
     3. проверяет их и падает с понятной ошибкой, если что-то не так
     4. генерирует лендинг, страницы курсов, учительский индекс, catalog.json

   Зависимостей нет — только то, что уже есть в Node.
   ============================================================ */

import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT  = path.join(ROOT, '_site');

/* не копируем в _site: служебное и то, что не должно быть в интернете */
const SKIP = new Set([
  '_site', '_templates', '.github', '.claude', '.git', '.gitignore',
  'build.mjs', 'site.config.json', '.DS_Store', 'node_modules',
  'docs', 'handoffs', 'Claude outputs', '_tmp_badge_snippet.txt', 'Текстовый документ.txt', // internal files stay off the public site
]);

const REQUIRED = ['type', 'course', 'course-id', 'unit', 'title', 'date', 'status'];
const TYPES    = ['test', 'worksheet', 'warmup', 'presentation'];
const STATUSES = ['published', 'draft'];

const problems = [];
const fail = (file, msg) => problems.push(`  ${file}\n      ${msg}`);

/* ---------- утилиты ---------- */

const esc = (s = '') => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** «сырое» значение из HTML-атрибута: раскодируем сущности, чтобы не двоить экранирование */
const unesc = (s = '') => String(s)
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/* то же упрощённое (без точных правил на 11/21 и т.п.) согласование числительных,
   что уже использовалось инлайн в паре мест по файлу — выносим в helper, чтобы
   не повторять тройной тернарник там, где он нужен несколько раз подряд. */
const pluralRu = (n, one, few, many) => (n === 1 ? one : n < 5 ? few : many);

function readMeta(html) {
  const meta = {};
  const re = /<meta\s+name=["'](ws:[\w-]+)["']\s+content=["']([^"']*)["']\s*\/?>/gi;
  let m;
  while ((m = re.exec(html)) !== null) meta[m[1].slice(3)] = unesc(m[2]).trim();
  return meta;
}

/* ---------- конфиг ---------- */

const configPath = path.join(ROOT, 'site.config.json');
if (!fs.existsSync(configPath)) {
  console.error('Не найден site.config.json рядом с build.mjs');
  process.exit(1);
}
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const courses = config.courses ?? [];
// Hidden courses retain their generated pages and files; omit only catalog navigation.
const visibleCourses = courses.filter((c) => !c.hidden);
const staffPath = (config.staffPath || 'staff').replace(/^\/+|\/+$/g, '');

/* Префикс подпапки. Пусто для сайта в корне домена (репозиторий ЛОГИН.github.io),
   иначе «/имя-репозитория». Материалы пишутся с обычными абсолютными путями
   (/assets/…), а сборка подставляет префикс — чтобы автору не приходилось
   думать о том, где именно опубликован сайт. */
const BASE = (config.basePath || '').replace(/\/+$/, '');

/* Версия иконок сайта. Браузеры (особенно Safari) очень долго держат старую
   иконку в памяти. Поменяли favicon.ico / apple-touch-icon.png — увеличьте
   число на 1, и у всех, включая учеников, подтянется новая иконка. */
const ICON_VERSION = 9;
/* версия assets/save-writing.js: поднять на 1 при правке скрипта, чтобы обновился кэш */
const SW_VERSION = 16;
const WT_VERSION = 15;
const WX_VERSION = 9;
const SG_VERSION = 1;
const IZ_VERSION = 2;
/* метка версии для catalog.css: приложение с экрана «Домой» на iOS долго держит старый файл в кэше */
const CSS_VERSION = crypto.createHash('md5').update(fs.readFileSync(new URL('./assets/catalog.css', import.meta.url))).digest('hex').slice(0, 8);
const TRACKER_CSS_VERSION = crypto.createHash('md5').update(fs.readFileSync(new URL('./assets/tracker/tracker.css', import.meta.url))).digest('hex').slice(0, 8);
const TRACKER_JS_VERSIONS = Object.fromEntries(['tracker','individual'].map(name=>[name,crypto.createHash('md5').update(fs.readFileSync(new URL(`./assets/tracker/${name}.js`,import.meta.url))).digest('hex').slice(0,8)]));

/* Адрес сайта целиком — нужен для превью ссылок в Telegram/WhatsApp/VK:
   картинка превью должна быть с полным адресом. Берётся из repoUrl,
   при желании можно задать явно в site.config.json полем "siteUrl". */
const ORIGIN = (() => {
  if (config.siteUrl) return String(config.siteUrl).replace(/\/+$/, '').replace(new RegExp(BASE + '$'), '');
  const m = String(config.repoUrl || '').match(/github\.com\/([^/]+)\/([^/#?]+)/i);
  return m ? `https://${m[1].toLowerCase()}.github.io` : '';
})();
/* Картинки превью лежат в assets/og/: <курс>--<вид>.jpg, например
   ege-2027--homework.jpg (курс «gateway/gw-b2» → «gateway-gw-b2»).
   Вид: homework / classwork (по слову в имени папки или названии), иначе
   test / warmup / worksheet / presentation; для страницы курса — course. Если нужной
   картинки нет (новый курс или новый вид), берётся <курс>--course.jpg,
   а если и её нет — общая site.jpg. Добавили курс — попросите Claude
   нарисовать для него картинки. */
const OG_VERSION = 3;
const KIND_LABEL = { homework: 'Homework', classwork: 'Classwork', test: 'Test', warmup: 'Warm-up', worksheet: 'Practice', presentation: 'Presentation', tracker: 'Homework tracker' };
const COURSE_EN = { 'ege-2027': 'EGE 2027', 'placement-tests': 'Placement Tests' };
const courseNameEn = (id) => COURSE_EN[id] || (courses.find((c) => c.id === id) || {}).name || '';
function materialKind(meta, relDir) {
  if (/(^|\/)(0-)?homework-tracker$/.test(relDir)) return 'tracker';
  const s = `${relDir} ${meta.title || ''}`.toLowerCase();
  if (s.includes('homework')) return 'homework';
  if (s.includes('classwork')) return 'classwork';
  return KIND_LABEL[meta.type] ? meta.type : 'worksheet';
}
function ogImageFor(courseId, kind) {
  const slug = (courseId || '').replace(/\//g, '-');
  /* у трекера своя картинка: <курс>--tracker.jpg, иначе общая tracker.jpg —
     карточку курса («Course Materials») трекеру не подставляем никогда */
  const names = kind === 'tracker'
    ? [`${slug}--tracker.jpg`, 'tracker.jpg']
    : slug ? [`${slug}--${kind}.jpg`, `${slug}--course.jpg`, 'site.jpg'] : ['site.jpg'];
  const hit = names.find((n) => fs.existsSync(path.join(OUT, 'assets', 'og', n))) || 'site.jpg';
  return `${ORIGIN}${BASE}/assets/og/${hit}?v=${OG_VERSION}`;
}

if (!courses.length) {
  console.error('В site.config.json пустой список courses — нечего собирать.');
  process.exit(1);
}

/* ---------- 1. копируем статику ---------- */

/* Та же история, что и ниже с cp -r: на этом сетевом/смонтированном томе
   fs.rmSync иногда падает с ENOTEMPTY, потому что каталог ещё не до конца
   "устоялся" после предыдущих операций. Чистим через `rm -rf` с повтором —
   на обычной ФС (в т.ч. на раннерах GitHub Actions) отработает с первого
   раза и без задержек. */
for (let attempt = 1; fs.existsSync(OUT); attempt++) {
  if (process.platform === 'win32') {
    if (path.resolve(OUT) !== path.resolve(ROOT, '_site')) throw new Error('Unsafe output directory');
    fs.rmSync(OUT, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    break;
  }
  const result = spawnSync('rm', ['-rf', OUT], { stdio: ['ignore', 'pipe', 'pipe'] });
  if (!fs.existsSync(OUT)) break;
  if (attempt >= 8) {
    process.stderr.write(result.stderr || '');
    throw new Error(`не смог очистить ${OUT} за 8 попыток`);
  }
  execFileSync('sleep', ['0.4']);
}
fs.mkdirSync(OUT, { recursive: true });

/* fs.cpSync рекурсивно иногда падает (ENOENT/ENOTEMPTY) на сетевых/смонтированных
   файловых системах — например, при запуске build.mjs через удалённый мост на
   машине Виктории (device_bash, смонтированный диск, похоже на облачно
   синхронизируемый том с неатомарной видимостью только что созданных
   папок). Обычный `cp -r` куда надёжнее fs.cpSync, но и он изредка ловит
   ENOENT прямо во время копирования (mkdir отработал, а сама папка ещё не
   "видна" для записи файла в неё через долю секунды). Поэтому копируем
   с повтором: если `cp -r` упал, ждём немного и запускаем его же ещё раз —
   уже скопированные файлы просто перезапишутся, а то, что не успело
   появиться в прошлый раз, к этому моменту обычно уже видно. На обычной
   (не сетевой) файловой системе, включая раннеры GitHub Actions, всё это
   отрабатывает с первой попытки и без задержек. */
function copyRecursive(src, dest, attempt = 1) {
  if (process.platform === 'win32') {
    fs.cpSync(src, dest, { recursive: true, force: true });
    return;
  }
  const MAX_ATTEMPTS = 6;
  const result = spawnSync('cp', ['-r', src, dest], { stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.status === 0) return;
  if (attempt >= MAX_ATTEMPTS) {
    process.stderr.write(result.stderr || '');
    throw new Error(`cp -r не смог скопировать ${src} -> ${dest} за ${MAX_ATTEMPTS} попыток`);
  }
  execFileSync('sleep', ['0.4']);
  copyRecursive(src, dest, attempt + 1);
}

for (const entry of fs.readdirSync(ROOT)) {
  if (SKIP.has(entry) || entry.endsWith('.md')) continue;
  // Keep local sticker source archives out of release artifacts as well as Git.
  if (entry === 'logos') {
    fs.mkdirSync(path.join(OUT, entry), { recursive: true });
    for (const logo of fs.readdirSync(path.join(ROOT, entry))) {
      if (logo === 'stickers-hq') continue;
      copyRecursive(path.join(ROOT, entry, logo), path.join(OUT, entry, logo));
    }
  } else copyRecursive(path.join(ROOT, entry), path.join(OUT, entry));
}

/* Подставляем префикс подпапки в скопированные html и css.
   Трогаем только пути, начинающиеся с одного «/»: «//host» и «https://» —
   это внешние адреса, их оставляем как есть. Делается ДО генерации каталогов,
   поэтому сгенерированные страницы сюда не попадают — в них префикс уже вшит. */
function applyBase(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { applyBase(p); continue; }
    if (!/\.(html|css)$/i.test(e.name)) continue;
    const src = fs.readFileSync(p, 'utf8');
    const out = src
      .replace(/\b(href|src)=("|')\/(?!\/)/g, `$1=$2${BASE}/`)
      .replace(/url\((\s*["']?)\/(?!\/)/g, `url($1${BASE}/`);
    if (out !== src) fs.writeFileSync(p, out);
  }
}
if (BASE) applyBase(OUT);

/* Иконка сайта и превью ссылки на КАЖДОЙ странице, включая материалы.
   Сами материалы не трогаем: теги вставляются в копии в _site при сборке
   (вызов — в самом конце файла, после генерации каталогов). Старые иконки
   и og-теги, если они были в материале, убираем, чтобы не было дублей. */
const ICON_TAGS =
  `<link rel="icon" href="${BASE}/favicon.ico?v=${ICON_VERSION}" sizes="any">\n` +
  `<link rel="icon" type="image/png" sizes="32x32" href="${BASE}/assets/brand/favicon-32.png?v=${ICON_VERSION}">\n` +
  `<link rel="apple-touch-icon" sizes="180x180" href="${BASE}/apple-touch-icon.png?v=${ICON_VERSION}">\n` +
  `<meta name="apple-mobile-web-app-capable" content="yes">\n` +
  `<meta name="mobile-web-app-capable" content="yes">\n` +
  `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n` +
  `<meta name="theme-color" content="#453458">\n` +
  `<meta name="color-scheme" content="only light">\n` +
  `<meta name="supported-color-schemes" content="light">\n` +
  /* Safari Adaptive Dark Mode checks the computed CSS color-scheme. */
  `<style id="angle-color-scheme">:root,body{color-scheme:only light!important}</style>\n` +
  `<meta name="apple-mobile-web-app-title" content="ANGLE">\n`;

function ogTags(html, file) {
  const meta = readMeta(html);
  const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let title = meta.title || (t ? unesc(t[1].replace(/\s+/g, ' ').trim()) : '') || 'ANGLE';
  /* карточки ДЗ: название пересылаемой ссылки — группа + изучаемый раздел + срок (Виктория 20.11.2026) */
  if (meta['share-title']) title = meta['share-title'];
  const rel = path.relative(OUT, file).split(path.sep).join('/');
  const relDir = rel.replace(/\/?index\.html?$/i, '');
  const coursePage = courses.find((c) => c.id === relDir);
  let courseId = meta['course-id'] || '';
  let kind = 'course';
  if (coursePage) courseId = coursePage.id;
  else if (courseId) kind = materialKind(meta, relDir);
  /* заголовки страниц-каталогов — по-английски, как и вся карточка */
  if (coursePage) title = `${courseNameEn(courseId)} · Course Materials`;
  else if (relDir === '') title = 'ANGLE · Learning Materials';
  else if (relDir === staffPath) title = 'ANGLE · Teacher Panel';
  const parts = [];
  if (courseId) parts.push(courseNameEn(courseId));
  else parts.push('Systematic English Studio');
  if (kind !== 'course' && kind !== 'tracker' && /^\d+[a-z]?$/i.test(meta.unit || '')) parts.push(`Unit ${meta.unit}`);
  if (kind !== 'course') parts.push(KIND_LABEL[kind]);
  parts.push('by Viktoria Syuzyova');
  const desc = parts.join(' · ');
  const image = ogImageFor(courseId, kind);
  const url = `${ORIGIN}${BASE}/${rel.replace(/(^|\/)index\.html?$/i, '$1')}`;
  return (
    `<meta property="og:type" content="website">\n` +
    `<meta property="og:site_name" content="ANGLE · Systematic English Studio">\n` +
    `<meta property="og:title" content="${esc(title)}">\n` +
    `<meta property="og:description" content="${esc(desc)}">\n` +
    (ORIGIN ? `<meta property="og:url" content="${esc(url)}">\n` : '') +
    (ORIGIN ? `<meta property="og:image" content="${esc(image)}">\n` +
      `<meta property="og:image:width" content="1200">\n` +
      `<meta property="og:image:height" content="630">\n` +
      `<meta name="twitter:card" content="summary_large_image">\n` : '')
  );
}

function injectHead(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { injectHead(p); continue; }
    if (!/\.html?$/i.test(e.name)) continue;
    const src = fs.readFileSync(p, 'utf8');
    /* у нескольких материалов нет <head> (файл начинается с <title>): им теги ставим в самое начало */
    const hasHead = /<head(?:\s[^>]*)?>/i.test(src);
    if (!hasHead && !/name=["']ws:course-id["']/i.test(src)) continue;
    let cleaned = src
      .replace(/(\/assets\/rewards\.js)(?:\?v=[^"']*)?/g, '$1?v=15')
      .replace(/(\/assets\/(?:confetti|homework-submit|test-engine|sticker-logic|tracker\/submission-hook)\.js)(?:\?v=[^"']*)?/g, '$1?v=celebrate9')
      .replace(/(\/assets\/tracker\/submission-hook\.js)(?:\?v=[^"']*)?/g, '$1?v=mail-subject-v1')
      .replace(/(\/assets\/student-picker\.js)(?:\?v=[^"']*)?/g, '$1?v=4')
      .replace(/(\/assets\/ws-tools\.js)(?:\?v=[^"']*)?/g, `$1?v=${WT_VERSION}`)
      .replace(/(\/assets\/ws-extras\.js)(?:\?v=[^"']*)?/g, `$1?v=${WX_VERSION}`)
      .replace(/(\/assets\/img-zoom\.js)(?:\?v=[^"']*)?/g, `$1?v=${IZ_VERSION}`)
      .replace(/(\/assets\/tracker\/)(tracker|individual)\.js(?:\?v=[^"']*)?/g, (_,prefix,name)=>`${prefix}${name}.js?v=${TRACKER_JS_VERSIONS[name]}`)
      .replace(/(\/assets\/tracker\/tracker\.css)(?:\?v=[^"']*)?/g, `$1?v=${TRACKER_CSS_VERSION}`)
      .replaceAll('This will erase all your saved answers on this device. Continue?', 'Удалить все сохранённые ответы этого задания в этом браузере? Это действие нельзя отменить.')
      .replace(/<link\b[^>]*\brel=["'](?:shortcut\s+)?icon["'][^>]*>\s*/gi, '')
      .replace(/<link\b[^>]*\brel=["']apple-touch-icon(?:-precomposed)?["'][^>]*>\s*/gi, '')
      .replace(/<meta\b[^>]*\bname=["']apple-mobile-web-app-title["'][^>]*>\s*/gi, '')
      .replace(/<meta\b[^>]*\bname=["'](?:apple-mobile-web-app-capable|mobile-web-app-capable|apple-mobile-web-app-status-bar-style|theme-color|color-scheme|supported-color-schemes)["'][^>]*>\s*/gi, '')
      .replace(/<meta\b[^>]*\b(?:property|name)=["'](?:og|twitter):[^"']*["'][^>]*>\s*/gi, '');
    /* ставим после <meta charset>, если он есть: кодировка должна быть объявлена
       в первом килобайте страницы, иначе кириллица может отобразиться криво */
    /* «Save my writing» (скачать ответы в Word/PDF) — на каждый материал, кроме презентаций;
       скрипт сам решает, показывать ли кнопку (есть ли поля для письменных ответов) */
    const isMaterial = /<meta\b[^>]*\bname=["']ws:course-id["']/i.test(cleaned)
      && !/<meta\b[^>]*\bname=["']ws:type["'][^>]*\bcontent=["']presentation["']/i.test(cleaned);
    const swTag = isMaterial && !/<script\b[^>]*save-writing\.js/i.test(cleaned)
      ? `<script src="${BASE}/assets/save-writing.js?v=${SW_VERSION}" defer></script>\n` : '';
    /* глаз «показать ответ» + цвета пар в matching: assets/ws-extras.js, на каждый материал */
    const wxTag = isMaterial && !/<script\b[^>]*ws-extras\.js/i.test(cleaned)
      ? `<script src="${BASE}/assets/ws-extras.js?v=${WX_VERSION}" defer></script>\n` : '';
    /* подсказки меток-источников по клику/касанию (ЕГЭ «Россия»): assets/tag-tips.js */
    const ttTag = isMaterial && /class="(?:vb-tag|src)[" ][^>]*title=|title="[^"]*"[^>]*class="(?:vb-tag|src)/i.test(cleaned) && !/<script\b[^>]*tag-tips\.js/i.test(cleaned)
      ? `<script src="${BASE}/assets/tag-tips.js?v=1" defer></script>\n` : '';
    /* док инструментов (заметки + рисование): assets/ws-tools.js, на каждый материал; страницы со старой вшитой копией (#inkToggle) скрипт пропускает */
    const wtTag = isMaterial && !/<script\b[^>]*ws-tools\.js/i.test(cleaned)
      ? `<script src="${BASE}/assets/ws-tools.js?v=${WT_VERSION}" defer></script>\n` : '';
    /* трекеры: непрозрачная строка состояния (iOS 26 размывает верх страницы под прозрачной) */
    const isTracker = /name=["']ws:audience["'][^>]*content=["']teacher["']|content=["']teacher["'][^>]*name=["']ws:audience["']/i.test(src);
    const iconTags = isTracker ? ICON_TAGS.replace('content="black-translucent"', 'content="default"').replace('content="#453458"', 'content="#ffffff"').replace(`${BASE}/apple-touch-icon.png?v=${ICON_VERSION}`, `${BASE}/assets/brand/apple-touch-icon-tracker.png?v=${ICON_VERSION}t5`).replace('name="apple-mobile-web-app-title" content="ANGLE"', 'name="apple-mobile-web-app-title" content="ANGLE Tracker"') : ICON_TAGS;
    const worksheetUi = isMaterial && !isTracker
      ? `<link rel="stylesheet" href="${BASE}/assets/worksheet-ui.css?v=3">\n<script src="${BASE}/assets/worksheet-ui.js?v=2" defer></script>\n` : '';
    const scopeTag=isMaterial&&!isTracker?`<script src="${BASE}/assets/assignment-parts.js?v=1" defer></script>\n`:'';
    const submissionTag = isMaterial && !isTracker && !/<script\b[^>]*submission-hook\.js/i.test(cleaned)
      ? `<script src="${BASE}/assets/tracker/submission-hook.js?v=mail-subject-v1"></script>\n` : '';
    const photoTag=isMaterial&&!isTracker&&!/<script\b[^>]*homework-photos\.js/i.test(cleaned)&&/<meta\b[^>]*name=["']ws:course-id["'][^>]*content=["'](?:ege-2027|a2-key-for-schools)["']/i.test(cleaned)?`<script src="${BASE}/assets/homework-photos.js?v=3" defer></script>\n`:'';
    const pickerTag=isMaterial&&!isTracker&&!/<script\b[^>]*student-picker\.js/i.test(cleaned)?`<script src="${BASE}/assets/student-picker.js?v=4" defer></script>\n`:'';
    const rewardTag=/assets\/(?:tracker\/(?:tracker|individual)|homework-submit)\.js/.test(src)&&!src.includes('/assets/rewards.js')?`<script src="${BASE}/assets/rewards.js?v=15" defer></script>\n`:'';
    const trackerBadgeTag=/assets\/tracker\/(?:tracker|individual)\.js/.test(src)&&!src.includes('/assets/tracker/badge.js')?`<script src="${BASE}/assets/tracker/badge.js?v=1" defer></script>\n`:'';
    const celebrationTag=isMaterial&&!isTracker?`<script src="${BASE}/assets/confetti.js?v=4" defer></script>\n`:'';
    cleaned=cleaned.replace(/homework-photos\.js\?v=[12](?![0-9])/g,'homework-photos.js?v=3').replace(/homework-submit\.js\?v=[^"'\s<]+/g,'homework-submit.js?v=review15');
    cleaned=cleaned.replace(/(\/assets\/(?:sticker-data|sticker-logic)\.js)(?:\?[^\x22\x27\s<>]*)?(?=[\x22\x27])/g, '$1?v=14');
    /* страница со своим бейджем (визитка /viktoria/) отключает общий плавающий бейдж метой angle:no-fixed-badge */
    const fixedBadgeTag=/<meta\b[^>]*name=["']angle:no-fixed-badge["']/i.test(cleaned)?'':`<script src="${BASE}/assets/fixed-badge.js?v=11" defer></script>\n`;
    /* сторож памяти браузера (кеш трекеров не должен переполнять localStorage): первым и без defer */
    const guardTag=/<script\b[^>]*storage-guard\.js/i.test(cleaned)?'':`<script src="${BASE}/assets/storage-guard.js?v=${SG_VERSION}"></script>\n`;
    /* увеличение картинок по нажатию (решение Виктории 30.12.2026): assets/img-zoom.js, на каждый материал, кроме трекеров */
    const izTag = isMaterial && !isTracker && !/<script\b[^>]*img-zoom\.js/i.test(cleaned)
      ? `<script src="${BASE}/assets/img-zoom.js?v=${IZ_VERSION}" defer></script>\n` : '';
    const tags = `${guardTag}${celebrationTag}${fixedBadgeTag}${trackerBadgeTag}${rewardTag}${pickerTag}${photoTag}${submissionTag}${scopeTag}${iconTags}${ogTags(cleaned, p)}${swTag}${wxTag}${ttTag}${wtTag}${izTag}${worksheetUi}`;
    const out = !hasHead
      ? `${tags}${cleaned}`
      : /<meta\s+charset=[^>]*>/i.test(cleaned)
        ? cleaned.replace(/<meta\s+charset=[^>]*>/i, (m) => `${m}\n${tags}`)
        : cleaned.replace(/<head(?:\s[^>]*)?>/i, (h) => `${h}\n${tags}`);
    if (out !== src) fs.writeFileSync(p, out);
  }
}

/* ---------- 2. собираем материалы ---------- */

const materials = [];
const seenPaths = new Set();

/* Ищет материалы на любой глубине внутри папки курса: сама папка материала —
   первая по пути вниз, у которой есть index.html. Так юниты можно сгруппировать
   в подпапки (as4/unit9/water-test), не трогая site.config.json. */
function findMaterialSlugs(dir, prefix = '') {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const sub = path.join(dir, entry.name);
    if (fs.existsSync(path.join(sub, '.site-tool'))) continue; // navigation apps are not assignable worksheets
    const slug = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (fs.existsSync(path.join(sub, 'index.html'))) {
      out.push(slug);
    } else {
      out = out.concat(findMaterialSlugs(sub, slug));
    }
  }
  return out;
}

/* Личные папки (фидбек конкретному ученику — PDF/HTML-экспорты без
   index.html, то есть НЕ материалы: findMaterialSlugs их не видит, в
   каталог и панель преподавателя они не попадают, ws:*-метаданные им не
   нужны). Сами файлы build.mjs всё равно копирует в _site как есть (общее
   копирование статики, см. ниже), так что по прямой ссылке они и так
   открывались бы — просто без этой ссылки на странице курса их никто не
   найдёт. Чтобы такая папка появилась отдельным блоком со ссылками на
   странице курса — положите прямо в её корень пустой файл-маркер
   `.personal`. Больше ничего регистрировать не нужно: подпапки внутри
   стают заголовками-темами, остальные файлы — ссылками, пустые папки
   (ни одного файла ни на одном уровне) в блок не попадают. */
const PERSONAL_ASSET_DIRS = new Set(['img', 'images', 'audio', 'video', 'media', 'fonts', 'assets', '_previous', '_archive']);
const PERSONAL_ASSET_EXT = /\.(png|jpe?g|webp|gif|svg|mp3|mp4|m4a|wav|ogg|webm|woff2?|css|js|json|py|md|txt)$/i;
function walkPersonalTree(dir, relPrefix) {
  const files = [];
  const groups = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'ru'))) {
    if (entry.name.startsWith('.')) continue;
    /* Служебные папки и файлы материалов (картинки, медиа) — не пункты списка.
       Решение Виктории 30.12.2026: рабочие файлы в личных папках не показывать. */
    if (entry.isDirectory() && PERSONAL_ASSET_DIRS.has(entry.name.toLowerCase())) continue;
    if (!entry.isDirectory() && PERSONAL_ASSET_EXT.test(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      groups.push({ name: entry.name, ...walkPersonalTree(full, rel) });
    } else {
      files.push({ name: entry.name, rel });
    }
  }
  return { files, groups };
}
const personalTreeHasFiles = (node) => node.files.length > 0 || node.groups.some(personalTreeHasFiles);
function findPersonalFolders(courseDir) {
  const out = [];
  if (!fs.existsSync(courseDir)) return out;
  for (const entry of fs.readdirSync(courseDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const sub = path.join(courseDir, entry.name);
    if (!fs.existsSync(path.join(sub, '.personal'))) continue;
    const tree = walkPersonalTree(sub, entry.name);
    if (personalTreeHasFiles(tree)) out.push({ name: entry.name, tree });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

/* автозащита «для ученика»: на публичной странице курса личная папка
   никогда не должна показать файл, помеченный как учительский (имя
   содержит «для учителя» или «(учитель)» — та же пометка, которой
   Виктория уже помечает такие файлы вручную при уборке папок). Раньше
   это приходилось отслеживать руками при каждой чистке — теперь это
   встроено в саму сборку: даже если такой файл случайно останется в
   папке ученика, build.mjs его не отрисует и не посчитает на публичной
   странице. В панели преподавателя (findPersonalFolders без фильтра,
   см. personalFoldersByCourse ниже) дерево остаётся полным — Виктории
   там нужны и свои файлы тоже. */
const TEACHER_ONLY_FILE_RE = /для\s+учител|\(учитель\)/i;
function filterStudentFacingTree(node) {
  const files = node.files.filter((f) => !TEACHER_ONLY_FILE_RE.test(f.name));
  const groups = node.groups.map((g) => ({ name: g.name, ...filterStudentFacingTree(g) })).filter(personalTreeHasFiles);
  return { files, groups };
}
function findPersonalFoldersForStudent(courseDir) {
  return findPersonalFolders(courseDir)
    .map((f) => ({ name: f.name, tree: filterStudentFacingTree(f.tree) }))
    .filter((f) => personalTreeHasFiles(f.tree));
}

for (const course of courses) {
  const courseDir = path.join(ROOT, course.id);
  if (!fs.existsSync(courseDir)) continue;

  for (const slug of findMaterialSlugs(courseDir)) {
    const file = path.join(courseDir, slug, 'index.html');

    const rel  = `${course.id}/${slug}`;
    const html = fs.readFileSync(file, 'utf8');
    const meta = readMeta(html);

    const missing = REQUIRED.filter((k) => !meta[k]);
    if (missing.length) {
      fail(`${rel}/index.html`,
        `не заполнены обязательные поля: ${missing.map((k) => 'ws:' + k).join(', ')}\n` +
        `      Возьмите готовый блок из _templates/test.html или _templates/worksheet.html.`);
      continue;
    }
    if (meta['course-id'] !== course.id) {
      fail(`${rel}/index.html`,
        `ws:course-id = "${meta['course-id']}", а материал лежит в папке "${course.id}". ` +
        `Либо исправьте метаданные, либо перенесите папку.`);
    }
    if (!TYPES.includes(meta.type)) {
      fail(`${rel}/index.html`, `ws:type = "${meta.type}", допустимо: ${TYPES.join(' | ')}`);
    }
    if (!STATUSES.includes(meta.status)) {
      fail(`${rel}/index.html`, `ws:status = "${meta.status}", допустимо: ${STATUSES.join(' | ')}`);
    }
    if (seenPaths.has(rel)) fail(`${rel}/index.html`, 'такой путь уже занят другим материалом');
    seenPaths.add(rel);

    /* если на странице есть кнопка отправки — должен быть указан адрес */
    if (/id=["']sendBtn["']/.test(html) && !meta.formspree) {
      fail(`${rel}/index.html`,
        'на странице есть кнопка «Отправить результат учителю», но ws:formspree пустой — ' +
        'результаты никуда не придут.');
    }
    /* забытый base64 — то, ради чего всё затевалось */
    if (/src\s*=\s*["']data:(image|font)\//i.test(html)) {
      fail(`${rel}/index.html`,
        'внутри страницы есть картинка или шрифт в base64. Положите файл в img/ рядом ' +
        'с материалом (или в /assets/, если он общий) и сошлитесь на него по пути.');
    }
    /* встроенное аудио и видео — с 18.12.2026 только через angle-media */
    if (/src\s*=\s*["']data:(audio|video)\//i.test(html)) {
      fail(`${rel}/index.html`,
        'внутри страницы есть аудио или видео в base64. Опубликуйте файл в angle-media ' +
        'и подключите его полным HTTPS URL (см. CLAUDE.md, «Аудио и видео в материалах»).');
    }

    /* ВНИМАНИЕ: ключ courseCfg, а не course — иначе объект курса
       затрёт человекочитаемое название из ws:course. */
    /* группа — подпапка внутри курса (unit 9, module 3, 1.Путешествие…),
       если материал лежит не прямо в папке курса, а на уровень глубже */
    const rawGroup = slug.includes('/') ? slug.slice(0, slug.lastIndexOf('/')) : null;
    /* unitFolderPrefixUnits (необязательно): префикс только у этих юнитов.
       gw-b2: «GW B2 Unit 8/9» — старый учебник B2, Unit 1… — новый B2+ без префикса (04.12.2026). */
    const prefixUnits = course.unitFolderPrefixUnits;
    const group = rawGroup && course.unitFolderPrefix
      ? rawGroup.replace(/^Unit\s+(\d+)/i, (m0, n) =>
          (!prefixUnits || prefixUnits.includes(Number(n))) ? `${course.unitFolderPrefix} Unit ${n}` : m0)
      : rawGroup;

    /* реальный адрес доставки определяем по коду страницы, а не по ws:formspree —
       этот тег остался только меткой курса в письме и легко расходится с правдой
       (см. историю с mjgnbjkk). Так строка в панели не может протухнуть. */
    const backend =
      /api\.web3forms\.com/.test(html) ? 'Web3Forms' :
      /test-engine\.js/.test(html) ? 'Web3Forms (через test-engine.js)' :
      /formspree\.io\/f\//.test(html) ? 'Formspree — ' + (meta.formspree || '?') :
      null;

    /* «Продолжить, сохранено …» на карточке на странице курса — читаем
       ключ localStorage, под которым материал сам (если это тест со
       save/resume) хранит прогресс ученика. У 119 из ~160 материалов это
       есть, но КАЖДЫЙ файл написан руками отдельно — единого формата
       сохранённых данных нет (см. разбор перед тем, как это строить),
       поэтому процент выполнения посчитать нельзя, а вот сам факт
       сохранения и его дату — можно, через общее поле savedAt. Если в
       файле такого ключа нет (не тест, или сделан по-другому) —
       progressKey просто null, бейдж для него не рисуется. */
    const progressKeyMatch = html.match(/PROGRESS_KEY\s*=\s*['"]([^'"]+)['"]/);

    materials.push({
      ...meta,
      url: `${BASE}/${rel}/`,
      dir: rel,
      group,
      courseCfg: course,
      backend,
      progressKey: progressKeyMatch ? progressKeyMatch[1] : null,
      bytes: Buffer.byteLength(html),
    });
  }
}

if (problems.length) {
  console.error(`\nСборка остановлена. Проблем: ${problems.length}\n`);
  console.error(problems.join('\n\n'));
  console.error('\nИсправьте и запустите ещё раз: node build.mjs\n');
  process.exit(1);
}

/* сортировка: по курсу как в конфиге, внутри — по юниту (числа по-человечески) */
const byUnit = (a, b) =>
  String(a.unit).localeCompare(String(b.unit), 'ru', { numeric: true }) ||
  a.title.localeCompare(b.title, 'ru');
materials.sort((a, b) =>
  courses.findIndex((c) => c.id === a['course-id']) -
  courses.findIndex((c) => c.id === b['course-id']) || byUnit(a, b));

// Place these folders under Gateway B2 in navigation while keeping their published URLs and course metadata.
const catalogMaterials = materials.map((m) =>
  m['course-id'] === 'gateway/gw-b2' && /^GW B2 Unit [89]$/.test(m.group || '')
    ? { ...m, 'course-id': 'gateway/gateway-to-the-world-b2' }
    : m);

/* ---------- 3. страницы ---------- */

/* Фирменный бейдж ANGLE — трассированный вордмарк, fill наследует цвет
   через currentColor. Взят как есть из скилла angle-sticky-badge,
   руками не редактировать. */
const ANGLE_WORDMARK = `<svg class="wordmark" viewBox="0 0 2190 640" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ANGLE">
  <g transform="translate(0.000000,640.000000) scale(0.100000,-0.100000)" fill="currentColor">
    <path d="M4253 6000 c-18 -4 -49 -20 -69 -36 -39 -30 -101 -79 -230 -179 -43 -33 -94 -73 -115 -90 -41 -33 -162 -127 -243 -190 -96 -73 -200 -154 -267 -208 -68 -54 -406 -318 -508 -397 -32 -25 -96 -74 -141 -110 -46 -36 -106 -83 -135 -105 -50 -38 -81 -62 -225 -176 -36 -28 -96 -75 -135 -105 -38 -30 -101 -79 -140 -109 -38 -30 -101 -79 -140 -109 -38 -30 -99 -77 -135 -106 -128 -101 -148 -116 -221 -172 -41 -31 -103 -80 -139 -108 -36 -28 -96 -75 -135 -105 -38 -30 -99 -77 -135 -106 -36 -28 -89 -70 -119 -92 -188 -146 -276 -215 -391 -307 -41 -33 -100 -78 -131 -99 -57 -40 -119 -104 -119 -122 0 -42 21 -51 190 -79 36 -6 110 -24 165 -39 55 -16 164 -41 241 -56 165 -31 177 -29 290 61 34 27 92 73 130 102 69 53 110 84 239 186 101 80 111 80 364 18 113 -28 246 -58 294 -67 48 -9 113 -25 144 -36 30 -10 128 -32 217 -49 88 -17 204 -43 256 -59 52 -16 165 -42 250 -59 85 -17 200 -43 255 -57 55 -14 120 -30 145 -35 83 -19 104 -67 75 -165 -8 -27 -23 -92 -31 -145 -9 -52 -25 -121 -35 -153 -25 -79 -11 -117 52 -140 89 -32 218 -66 356 -93 192 -38 210 -29 238 122 9 43 26 112 39 154 13 41 31 118 40 170 9 52 37 173 61 269 25 96 45 184 45 196 0 12 13 69 30 126 16 57 45 183 64 279 20 96 45 204 56 240 11 35 32 127 46 205 15 77 37 174 49 215 13 41 35 136 49 211 15 75 39 183 56 240 16 57 34 136 40 174 7 39 29 140 51 225 21 85 50 209 63 275 14 66 32 139 40 163 9 24 25 91 36 150 11 59 28 137 36 173 32 134 0 165 -211 203 -77 14 -176 37 -220 50 -71 22 -182 46 -270 59 -16 2 -45 1 -62 -3z m-65 -974 c2 -15 -10 -70 -27 -124 -16 -53 -44 -168 -61 -255 -17 -87 -40 -186 -50 -220 -11 -34 -29 -111 -41 -172 -11 -60 -38 -177 -59 -260 -22 -82 -46 -189 -54 -237 -18 -108 -50 -213 -76 -256 -32 -52 -57 -58 -147 -34 -43 11 -123 28 -178 38 -55 9 -145 29 -200 45 -55 15 -143 35 -195 44 -52 9 -153 31 -225 50 -127 33 -202 48 -298 60 -124 16 -110 95 32 196 63 44 120 88 201 154 58 48 132 105 250 195 40 30 118 91 174 135 168 133 226 178 276 215 26 19 84 64 129 100 45 36 95 75 111 86 44 33 147 114 199 159 159 135 230 159 239 81z M5488 5700 c-39 -30 -54 -72 -82 -230 -15 -80 -40 -194 -57 -253 -17 -60 -34 -134 -39 -165 -8 -51 -61 -280 -135 -582 -14 -58 -43 -189 -64 -291 -22 -103 -49 -216 -60 -253 -11 -36 -34 -141 -51 -232 -17 -91 -40 -191 -51 -222 -11 -31 -29 -106 -41 -167 -11 -60 -33 -162 -50 -225 -16 -63 -40 -167 -53 -231 -13 -64 -35 -156 -49 -205 -13 -49 -39 -161 -56 -248 -17 -88 -40 -185 -52 -215 -69 -190 -35 -234 216 -276 50 -9 137 -29 194 -46 170 -51 195 -30 243 204 16 79 35 163 44 186 8 23 28 113 45 199 17 86 44 204 59 262 16 58 42 170 57 250 15 80 37 175 50 212 12 36 27 99 33 140 6 40 31 154 56 253 24 99 49 209 55 245 7 36 23 103 36 150 14 47 38 153 55 235 16 83 38 179 48 215 11 36 25 94 31 130 16 90 33 120 70 120 34 0 56 -27 90 -115 13 -33 45 -103 71 -155 26 -52 86 -174 134 -270 47 -96 95 -191 106 -210 11 -19 33 -64 49 -100 17 -36 39 -81 51 -100 11 -19 32 -60 45 -90 50 -109 125 -266 144 -302 47 -89 69 -133 258 -518 110 -223 308 -623 440 -890 132 -267 252 -510 265 -541 43 -97 90 -122 317 -163 78 -15 195 -42 259 -60 190 -56 266 -59 296 -12 8 12 26 80 40 151 13 70 33 156 44 189 11 34 36 140 56 237 19 96 41 195 50 218 8 23 22 82 30 129 14 79 58 266 146 627 17 72 46 203 65 293 18 90 42 193 53 230 12 37 34 139 51 227 16 88 39 187 50 220 12 33 30 107 41 165 10 58 33 159 50 225 16 66 43 184 60 262 16 79 34 154 39 168 5 14 23 86 40 161 46 207 34 234 -116 260 -49 8 -147 31 -219 51 -273 75 -273 76 -350 -340 -9 -49 -27 -125 -41 -169 -13 -44 -33 -131 -44 -192 -30 -163 -39 -203 -65 -286 -14 -41 -31 -118 -40 -170 -9 -52 -34 -162 -55 -245 -21 -82 -41 -170 -45 -195 -4 -25 -24 -112 -45 -195 -21 -82 -51 -210 -65 -284 -14 -74 -32 -149 -40 -167 -7 -18 -30 -117 -50 -220 -46 -238 -68 -309 -101 -330 -33 -22 -69 -6 -88 38 -55 126 -316 674 -357 748 -46 84 -340 681 -359 731 -12 29 -35 76 -51 103 -17 26 -39 71 -50 100 -11 28 -34 73 -50 100 -17 26 -39 71 -50 100 -11 28 -34 73 -50 100 -17 26 -38 69 -49 95 -10 25 -36 77 -59 116 -23 38 -41 74 -41 79 0 5 -23 57 -51 115 -71 145 -295 598 -319 641 -10 19 -48 96 -85 170 -94 188 -81 178 -277 215 -73 13 -160 34 -193 45 -33 11 -96 27 -140 35 -44 7 -93 19 -108 24 -46 18 -111 13 -139 -9z M11020 4450 c-189 -30 -353 -70 -430 -104 -41 -19 -93 -39 -115 -46 -117 -36 -405 -219 -550 -350 -233 -210 -442 -499 -526 -728 -17 -48 -42 -108 -55 -133 -22 -45 -83 -327 -102 -479 -31 -234 26 -703 107 -888 16 -37 40 -94 52 -127 81 -217 315 -548 503 -710 142 -123 334 -256 412 -287 24 -10 62 -29 85 -43 22 -15 86 -42 142 -62 56 -19 113 -41 127 -48 83 -42 468 -95 660 -91 165 4 425 44 530 80 98 35 229 93 270 120 20 13 58 35 85 49 28 14 84 52 125 86 95 76 123 88 151 60 24 -24 21 -60 -17 -204 -13 -49 -36 -135 -50 -189 -49 -185 -31 -201 285 -255 115 -20 175 -46 186 -81 5 -15 15 -20 43 -20 62 1 118 109 158 310 18 85 46 208 63 272 16 64 37 159 46 210 9 51 27 127 40 168 13 42 33 130 45 195 11 66 34 167 50 225 16 58 45 182 64 276 19 94 41 187 50 208 57 137 3 179 -299 236 -88 16 -187 39 -220 50 -33 11 -112 30 -175 41 -63 12 -164 34 -225 50 -60 16 -164 40 -230 53 -66 14 -183 41 -260 62 -288 78 -302 71 -345 -167 -11 -64 -34 -156 -50 -205 -65 -192 -39 -219 275 -279 355 -68 379 -103 207 -305 -233 -276 -562 -418 -912 -394 -143 9 -438 86 -516 134 -19 12 -61 35 -94 51 -168 81 -437 345 -520 509 -13 24 -33 61 -46 80 -43 65 -121 297 -139 415 -44 277 16 642 139 845 19 30 43 73 54 95 70 139 331 399 472 470 19 10 54 31 77 46 49 34 268 114 368 135 198 41 537 23 674 -35 37 -16 94 -36 126 -46 124 -36 349 -189 481 -326 68 -72 156 -184 203 -262 43 -70 83 -78 226 -48 50 10 161 27 249 36 135 15 162 21 184 40 40 35 35 87 -17 173 -22 37 -41 73 -41 79 0 38 -210 322 -330 446 -178 186 -494 402 -665 457 -22 7 -74 28 -116 46 -226 99 -692 149 -969 104z M21320 3909 c-74 -4 -840 -7 -1701 -8 -1527 -1 -1567 -1 -1590 -20 -24 -19 -24 -19 -29 -1863 -5 -1800 -5 -1845 14 -1931 20 -87 20 -87 1786 -87 1765 0 1765 0 1778 65 16 84 16 519 1 565 -23 64 61 61 -1459 60 -865 -1 -1386 3 -1397 9 -48 25 -55 44 -63 188 -15 238 -16 665 -2 690 31 57 -46 54 1428 54 1472 -1 1402 -3 1440 54 15 24 17 56 17 293 0 266 0 266 -27 289 -15 13 -37 23 -49 23 -12 0 -636 2 -1387 3 -1307 2 -1366 3 -1392 20 -40 27 -39 23 -40 456 0 431 0 428 55 461 31 19 63 20 1420 20 1527 0 1433 -4 1456 61 15 44 15 519 0 553 -21 46 -70 54 -259 45z M14548 3809 c-27 -15 -35 -37 -58 -150 -12 -57 -30 -135 -42 -174 -11 -38 -33 -131 -49 -205 -16 -74 -40 -178 -54 -230 -14 -52 -34 -142 -46 -200 -11 -58 -31 -139 -44 -180 -12 -41 -37 -148 -55 -238 -17 -90 -40 -189 -51 -220 -11 -31 -29 -104 -40 -162 -10 -58 -30 -148 -44 -200 -14 -52 -34 -138 -46 -190 -12 -52 -41 -174 -64 -270 -24 -96 -50 -214 -59 -261 -9 -47 -25 -112 -36 -143 -11 -32 -35 -135 -54 -229 -19 -95 -42 -192 -51 -217 -9 -25 -27 -99 -40 -165 -13 -66 -31 -151 -39 -190 -9 -38 -16 -96 -16 -128 0 -57 0 -57 1947 -55 1946 3 1946 3 1965 68 20 74 27 515 8 565 -22 58 52 56 -1533 55 -799 0 -1462 0 -1474 0 -68 1 -79 72 -34 219 16 53 43 166 60 251 17 86 39 181 50 213 11 32 32 118 46 192 14 73 39 180 55 237 17 57 37 142 45 190 9 48 24 116 35 150 23 78 53 206 74 319 9 47 25 112 36 143 10 31 35 138 55 237 19 99 44 202 55 228 10 27 28 100 40 162 29 154 55 260 81 333 25 71 21 108 -15 131 -30 20 -206 70 -277 80 -30 4 -96 16 -148 26 -103 21 -157 23 -183 8z"/>
  </g>
</svg>`;

const ANGLE_BADGE = `<div class="angle-badge">${ANGLE_WORDMARK}<div class="credit">by ${esc(config.author || '')}</div></div>`;

/* headingIcon — необязательный путь к фирменному стикеру ANGLE (см.
   assets/brand/heading-*.png), рисуется перед заголовком на лендинге и
   в панели преподавателя вместо обычного эмодзи курса — просили именно
   фирменные стикеры из папки Виктории, не юникод-эмодзи. headingIconSmall —
   стикер заменяет собой именно юникод-эмодзи (курс/семья курсов), поэтому
   должен быть размером с этот эмодзи и вписываться в строку текста
   (.heading-icon--inline, высота 1em); без этого флага — крупный фирменный
   стикер ANGLE Student/ANGLE Teacher, для него размер прежний (1.6em). */
const page = ({ title, heading, sub, body, extraScript = '', headingIcon = '', headingIconSmall = false, headingLogo = '', parent = null }) => `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, maximum-scale=1, user-scalable=no">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
<script src="${BASE}/assets/storage-guard.js?v=${SG_VERSION}"></script>
<link rel="stylesheet" href="${BASE}/assets/catalog.css?v=${CSS_VERSION}">
<link rel="stylesheet" href="${BASE}/assets/catalog-share.css?v=1">
<script src="${BASE}/assets/catalog-share.js?v=4" defer></script>
<script src="${BASE}/assets/assignment-parts.js?v=1" defer></script>
<script src="${BASE}/assets/assign-task.js?v=11" defer></script>
<link rel="icon" href="${BASE}/favicon.ico?v=${ICON_VERSION}" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="${BASE}/assets/brand/favicon-32.png?v=${ICON_VERSION}">
<link rel="apple-touch-icon" sizes="180x180" href="${BASE}/apple-touch-icon.png?v=${ICON_VERSION}">
<meta name="apple-mobile-web-app-title" content="ANGLE">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="theme-color" content="#5E4877">
</head>
<body>
<div class="bg-photo"></div>
<div class="bg-wash"></div>
${ANGLE_BADGE}
<header class="cat-header">
  <h1 data-name="${esc(heading)}"${headingLogo ? ` data-logo="${BASE}${headingLogo}"` : ''}>${headingLogo ? `${headingIcon ? `<img class="heading-icon" src="${BASE}${headingIcon}" alt="">` : ''}<img class="heading-logo" src="${BASE}${headingLogo}" alt="${esc(heading)}">` : `${headingIcon ? `<img class="heading-icon${headingIconSmall ? ' heading-icon--inline' : ''}" src="${BASE}${headingIcon}" alt="">` : ''}${esc(heading)}`}</h1>
  ${sub ? `<p>${esc(sub)}</p>` : ''}
</header>
<div class="page">
${parent ? `<div class="up-row" id="upRow"><a class="link-copy" id="upLink" href="${esc(parent.href)}" data-label="${esc(parent.label)}">← ${esc(parent.label)}</a></div>
` : ''}${body}
</div>
<script>
/* Приложение с экрана «Домой», панель преподавателя. iOS считает «своими» только страницы внутри папки,
   с которой иконку добавили (/${staffPath}/). Материалы лежат вне её, и iOS открывал их во встроенном
   браузере Safari с белыми рамками сверху и снизу. Поэтому в таком режиме материал показываем
   поверх каталога, в iframe на весь экран, с кнопкой «Go back». То же в панели ученика (там у приложения
   нет кнопки «назад», кроме жеста). В обычном браузере ничего не меняется. */
(function () {
  var standalone = window.navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  if (!standalone) return;
  if (window.__angleShell) return;
  window.__angleShell = true;
  /* Use native fixed positioning: applying visualViewport.offsetTop again moves the header across iOS content. */
  (function () {
    var vv = window.visualViewport;
    function pin() {
      var h = document.querySelector('.cat-header');
      if (h) h.style.removeProperty('transform');
    }
    if (vv) { vv.addEventListener('resize', pin); vv.addEventListener('scroll', pin); }
    window.addEventListener('pageshow', pin); window.addEventListener('orientationchange', pin); window.addEventListener('resize', pin);
    pin(); setTimeout(pin, 300); setTimeout(pin, 1200);
  })();
  var inStaff = location.pathname.indexOf('${BASE}/${staffPath}/') === 0;
  var overlay = null;
  function closeOverlay() { if (overlay) { overlay.remove(); overlay = null; } }
  function openOverlay(href) {
    closeOverlay();
    overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:-120px;z-index:100000;background:#2b1d33;';
    var f = document.createElement('iframe');
    f.src = href;
    f.setAttribute('allow', 'microphone; camera; autoplay; clipboard-write; fullscreen');
    f.style.cssText = 'position:absolute;top:var(--angle-shell-safe-top,0px);left:0;width:100%;height:calc(100% - 120px - var(--angle-shell-safe-top,0px));border:0;background:#2b1d33;';
    if (matchMedia('(max-width:600px)').matches) overlay.style.setProperty('--angle-shell-safe-top','env(safe-area-inset-top,0px)');
    f.addEventListener('load', function () {
      try {
        var doc = f.contentDocument;
        doc.documentElement.style.setProperty('--angle-hw-safe-top','0px');
        if (!doc.getElementById('angle-shell-header-inset')) {
          var insetStyle = doc.createElement('style');
          insetStyle.id = 'angle-shell-header-inset';
          insetStyle.textContent = '.topbar-inner{padding-top:'+(doc.querySelector('.hw-name-top')?'4px':'8px')+'!important}header.topbar,.topbar{background:rgba(255,255,255,.9)!important}';
          doc.head.appendChild(insetStyle);
        }
      } catch (_) {}
    });
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = '← Go back';
    b.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);bottom:calc(132px + env(safe-area-inset-bottom,0px));z-index:2;padding:6px 14px;border:0;border-radius:999px;background:#FED500;color:#2D2926;font:800 13px/1.2 sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35);opacity:.92;';
    b.addEventListener('click', function () { history.back(); });
    overlay.appendChild(f); overlay.appendChild(b);
    document.body.appendChild(overlay);
    history.pushState({ angleOverlay: 1 }, '');
  }
  window.addEventListener('popstate', closeOverlay);
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[target="_blank"]');
    if (!a || a.origin !== location.origin || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    openOverlay(a.href);
  }, true);

  /* Панель ученика в приложении: переходы между страницами (главная, курс, хаб) без перезагрузки — как в панели
     преподавателя, где всё одна страница. Каждая загрузка страницы заставляла iOS заново «расширять» окно, и фон
     с значком ползли вниз. Здесь страница подгружается и подменяется на месте, окно не пересчитывается. */
  if (!inStaff) {
    var curPath = location.pathname;
    var swap = function (url, push) {
      fetch(url, { credentials: 'same-origin' }).then(function (r) {
        if (!r.ok) throw new Error('http');
        return r.text();
      }).then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        if (push) history.pushState({ angleNav: 1, view: 'top', currentTheme: null, currentGroup: null, currentPrefix: false, currentIsPersonal: false }, '', url);
        curPath = new URL(url, location.href).pathname;
        document.title = doc.title;
        while (document.body.firstChild) document.body.removeChild(document.body.firstChild);
        Array.prototype.slice.call(doc.body.childNodes).forEach(function (n) {
          if (n.nodeName === 'SCRIPT') {
            var s = document.createElement('script');
            s.textContent = n.textContent;
            document.body.appendChild(s);
          } else {
            document.body.appendChild(document.importNode(n, true));
          }
        });
        window.scrollTo(0, 0);
      }).catch(function () { location.assign(url); });
    };
    window.addEventListener('popstate', function (e) {
      if (location.pathname !== curPath) {
        e.stopImmediatePropagation();
        swap(location.href, false);
      }
    });
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.target === '_blank' || a.origin !== location.origin || e.metaKey || e.ctrlKey || e.shiftKey || a.hasAttribute('download')) return;
      if (a.pathname === location.pathname || a.pathname.slice(-1) !== '/') return;
      e.preventDefault();
      swap(a.href, true);
    }, true);
  }
})();
</script>
${extraScript}
</body>
</html>
`;

const shareTitle = (title,emoji='') => [emoji,String(title).replace(/^\s*\d+[.)]\s*/, '').trim()].filter(Boolean).join(' ');
const shareButton = (url,title,emoji='') => `<button type="button" data-share-url="${esc(url)}" data-share-title="${esc(shareTitle(title,emoji))}">Поделиться</button>`;
// Keep the material's topic-specific icon; do not replace it with an unrelated mascot.
const SUBMISSION_GROUPS = [['as2','Starters','AS2 · 1st edition'],['as3','Movers','AS3 · 1st edition'],['as5','Flyers','AS5 · 2nd edition']];
const submissionsTile = (courseId='',label='Homework submissions',detail='Фото ДЗ',teacher=false) => `<a class="tile tile-submissions" href="${BASE}${teacher?'/homework-submissions/teacher/':courseId?'/'+courseId+'/homework/':'/homework-submissions/'}"><span class="tile-icon"><img class="tile-logo" src="${BASE}/assets/brand/material-icons/homework-submissions.svg" alt="" width="44" height="44"></span><span class="tile-name">${esc(label)}</span><span class="tile-count">${esc(detail)}</span></a>`;

const materialIcon = (m) => m.audience === 'teacher' ? `<img src="${BASE}/assets/brand/material-icons/tracker-rings-3d.png?v=1" alt="" width="24" height="24" style="vertical-align:middle;margin-right:6px">` : m.emoji ? esc(m.emoji) + ' ' : '';
const card = (m) => `  <article class="card" data-group="${esc(m.group || '')}"
     data-date="${esc(m.date)}" data-title="${esc(m.title)}" data-unit="${esc(m.unit)}"${m.progressKey ? ` data-progress-key="${esc(m.progressKey)}"` : ''}>
    <a class="material-open" href="${esc(m.url)}" target="_blank" rel="noopener"><div class="row">
      <span class="name">${materialIcon(m)}${esc(m.title)}</span>
      <span class="pill ${esc(m.type)}">${esc(m.type)}</span>
    </div>
    ${m.tags ? `<div class="meta"><span>${esc(m.tags)}</span></div>` : ''}
    ${m.progressKey ? '<p class="resume-note" hidden></p>' : ''}</a>
    <div class="actions"><a class="open" href="${esc(m.url)}" target="_blank" rel="noopener">Открыть</a>
      ${m.audience==='teacher'?'':`<button type="button" hidden data-assign-url="${esc(m.url)}" data-assign-title="${esc(m.title)}" data-assign-course="${esc(m['course-id'])}">Назначить задание</button>`}${shareButton(m.url,m.title,m.emoji)}</div>
  </article>`;

/* «Продолжить · сохранено …» — читает localStorage по ключу, который
   сама страница теста использует для сохранения прогресса (см.
   progressKey выше). Структура сохранённых данных у каждого файла своя
   (fib/mcq/textareas/matched/…), единого формата нет, поэтому процент
   выполнения не считаем — только факт «есть сохранённый черновик» и
   дату (поле savedAt есть почти везде, где есть сам PROGRESS_KEY). Если
   чтение/разбор не удалось (старый формат без savedAt, повреждённые
   данные и т.п.) — просто не показываем подпись, ничего не ломаем. */
const resumeScript = `<script>
(function(){
  document.querySelectorAll('.card[data-progress-key]').forEach(function(card){
    var note = card.querySelector('.resume-note');
    if(!note) return;
    var raw;
    try{ raw = localStorage.getItem(card.dataset.progressKey); }catch(e){ return; }
    if(!raw) return;
    var state;
    try{ state = JSON.parse(raw); }catch(e){ return; }
    if(!state || !state.savedAt) return;
    var d = new Date(state.savedAt);
    if(isNaN(d.getTime())) return;
    var when;
    try{ when = d.toLocaleDateString('ru-RU', {day:'numeric', month:'short'}); }catch(e){ return; }
    note.textContent = '▶ Продолжить · сохранено ' + when;
    note.hidden = false;
  });
})();
</script>`;

/* Панель сортировки — переставляет карточки внутри контейнера по дате
   (когда добавили материал), по имени или по теме (юниту). Разметка
   одинаковая для страницы курса и панели преподавателя, скрипт общий
   (см. sortScript), различается только то, какой контейнер он сортирует. */
/* startHidden — для страниц с плитками-папками (см. groupFolderNav):
   сортировка относится к списку материалов, а он сам скрыт, пока не
   зайти в юнит, — без этого кнопки сортировки до захода в юнит висели
   бы прямо под сеткой плиток, наезжая на неё визуально. Скрываем сразу
   в разметке (не только через JS), чтобы не было вспышки при загрузке. */
const sortToolbar = (startHidden) => `  <div class="sort-toolbar"${startHidden ? ' hidden' : ''}>
    <span class="sort-label">Сортировка:</span>
    <button type="button" class="filter-btn" data-sort="date">🕓 По дате</button>
    <button type="button" class="filter-btn" data-sort="title">🔤 По имени</button>
    <button type="button" class="filter-btn" data-sort="unit">📚 По теме</button>
  </div>
`;

/* containerSel — что переставляем местами, itemSel — что именно является
   элементом списка внутри контейнера. Клик по уже активной кнопке меняет
   направление на обратное; по дате по умолчанию сначала новые. */
const sortScript = (containerSel, itemSel) => `<script>
(function(){
  var container = document.querySelector(${JSON.stringify(containerSel)});
  var toolbar = document.querySelector('.sort-toolbar');
  if(!container || !toolbar) return;
  var btns = Array.prototype.slice.call(toolbar.querySelectorAll('.filter-btn'));
  var state = { key: null, dir: 1 };

  function compare(a, b){
    var pa = a.dataset.pin === '1' ? 0 : 1, pb = b.dataset.pin === '1' ? 0 : 1;
    if(pa !== pb) return pa - pb;
    var av = a.dataset[state.key] || '';
    var bv = b.dataset[state.key] || '';
    var res = state.key === 'date'
      ? (av < bv ? -1 : av > bv ? 1 : 0)
      : av.localeCompare(bv, 'ru', { numeric: true, sensitivity: 'base' });
    return res * state.dir;
  }

  function apply(){
    var items = Array.prototype.slice.call(container.querySelectorAll(${JSON.stringify(itemSel)}));
    items.sort(compare);
    items.forEach(function(el){ container.appendChild(el); });
  }

  btns.forEach(function(b){
    b.addEventListener('click', function(){
      var key = b.dataset.sort;
      if(state.key === key){ state.dir *= -1; }
      else { state.key = key; state.dir = key === 'date' ? -1 : 1; }
      btns.forEach(function(x){ x.classList.remove('on'); });
      b.classList.add('on');
      apply();
    });
  });
})();
</script>`;

/* Юниты/темы внутри курса — на странице курса выглядят и ведут себя
   как плитки уровней на лендинге (см. /oxford-phonics/): плиточная
   сетка «папок», клик по плитке заходит внутрь (прячет сетку, кладёт
   список материалов), кнопка «← Назад» возвращает. Для курсов, где
   темы вложены на два уровня (Тема/Навык, например
   "2. Высшая школа/аудирование"), плитка темы с навыками ведёт не
   сразу на материалы, а на второй экран плиток-навыков (плюс плитка
   «Все», чтобы увидеть все материалы темы целиком). Для курсов без
   такой вложенности (GW B2 "unit 8" и т.п.) плитка темы сразу ведёт
   на материалы — второго экрана просто нет. */
const themeOf = (g) => (g.includes('/') ? g.slice(0, g.indexOf('/')) : g);
const skillOf = (g) => (g.includes('/') ? g.slice(g.indexOf('/') + 1) : null);
const isHierGroups = (list) => list.some((m) => m.group && m.group.includes('/'));

/* Общие для лендинга и панели преподавателя: считает темы/навыки и их
   счётчики материалов один раз, дальше оба места просто рисуют плитки
   из готового дерева — чтобы не дублировать подсчёты и не разойтись
   в поведении между публичной страницей курса и панелью учителя. */
const groupTileTree = (list, extras = []) => {
  const groups = [...new Set([...list.map((m) => m.group), ...extras.map((e) => e.group)].filter(Boolean))];
  if (!groups.length) return null;
  const themes = [...new Set(groups.map(themeOf))]
    .sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
  const inPrefix = (x, t) => x === t || (x && x.indexOf(t + '/') === 0);
  const countExact = (g) => list.filter((m) => m.group === g).length + extras.filter((e) => e.group === g).reduce((n, e) => n + e.count, 0);
  const countPrefix = (t) => list.filter((m) => inPrefix(m.group, t)).length + extras.filter((e) => inPrefix(e.group, t)).reduce((n, e) => n + e.count, 0);
  const ungroupedCount = list.filter((m) => !m.group).length;
  return { groups, themes, countExact, countPrefix, ungroupedCount };
};

/* Названия плиток-папок часто начинаются с номера юнита («1. Путешествие»,
   «2. Высшая школа») — обычный пробел после точки давал браузеру право
   перенести строку прямо там, и если дальше шло одно длинное слово без
   других пробелов («Путешествие»), номер при переносе оставался сиротой
   на своей строке, а слово — на следующей. Склеиваем номер с первым
   словом неразрывным пробелом (overflow-wrap в CSS уже умеет переносить
   сам длинное слово при нехватке места — см. .tile-name). */
const tileNameText = (name) => name.replace(/^(\d+\.)\s/, '$1\u00A0');
const groupTileHtml = (attrs, emoji, name, count, words = ['материал', 'материала', 'материалов']) => `      <a class="tile" href="javascript:void(0)"${attrs}>
        <span class="tile-icon"><span class="tile-emoji">${emoji}</span></span>
        <span class="tile-name">${esc(tileNameText(name))}</span>
        <span class="tile-count">${count} ${wordForm(count, ...words)}</span>
      </a>`;

/* personalFolders (см. findPersonalFolders выше) — папки с именами учеников
   лежат в той же сетке плиток, что и темы курса, и открываются той же
   логикой «зайти внутрь» (см. groupFolderScript) — просто внутри не
   карточки материалов, а список файлов фидбека (см. personalFolderCard). */
/* Личная папка ученика раскладывается на «листья» — группы вида
   «Ульяна/1. Путешествие», которые идут через ТУ ЖЕ плиточную навигацию,
   что и темы/навыки курса (тема → плитки → список). Файлы в корне папки
   (если есть и подпапки) собираются в «Остальное». */
const personalLeaves = (folders) => folders.flatMap((f) => {
  const kids = f.tree.groups.filter(personalTreeHasFiles);
  if (!kids.length) return [{ name: f.name, tree: f.tree }];
  const out = kids.map((g) => ({ name: `${f.name}/${g.name}`, tree: g }));
  if (f.tree.files.length) out.unshift({ name: `${f.name}/Остальное`, tree: { files: f.tree.files, groups: [] } });
  return out;
});
const leafExtras = (leaves) => leaves.map((l) => ({ group: l.name, count: countPersonalFiles(l.tree) }));
const countPersonalFiles = (node) => node.files.length + node.groups.reduce((sum, g) => sum + countPersonalFiles(g), 0);

const groupFolderNav = (list, leaves = []) => {
  const tree = groupTileTree(list, leafExtras(leaves));
  const leafSet = new Set(leaves.map((l) => l.name));
  const fileWords = ['файл', 'файла', 'файлов'];
  if (!tree) return '';
  const { groups, themes, countExact, countPrefix, ungroupedCount } = tree || { groups: [], themes: [], countExact: () => 0, countPrefix: () => 0, ungroupedCount: 0 };

  const topTiles = themes.map((t) => {
    const hasSkills = groups.some((g) => themeOf(g) === t && skillOf(g));
    const count = hasSkills ? countPrefix(t) : countExact(t);
    const isLeaf = !hasSkills && leafSet.has(t);
    return groupTileHtml(` data-group-tile="${esc(t)}"${hasSkills ? ' data-has-skills="1"' : ''}${isLeaf ? ' data-personal="1"' : ''}`, '📁', t, count, isLeaf ? fileWords : undefined);
  });
  if (ungroupedCount) {
    topTiles.push(groupTileHtml(' data-group-tile=""', '📁', 'Без юнита', ungroupedCount));
  }
  const skillGrids = themes
    .filter((t) => groups.some((g) => themeOf(g) === t && skillOf(g)))
    .map((t) => {
      const skills = [...new Set(groups.filter((g) => themeOf(g) === t).map(skillOf).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
      const allTile = groupTileHtml(` data-group-tile="${esc(t)}" data-prefix="1"`, '📂', 'Все', countPrefix(t));
      const skillTiles = skills.map((s) => {
        const full = `${t}/${s}`;
        return groupTileHtml(` data-group-tile="${esc(full)}"${leafSet.has(full) ? ' data-personal="1"' : ''}`, '📁', s, countExact(full), leafSet.has(full) ? fileWords : undefined);
      }).join('\n');
      return `    <div class="tile-grid" data-skill-grid-for="${esc(t)}" hidden>
${allTile}
${skillTiles}
    </div>`;
    }).join('\n');

  return `  <div class="folder-nav">
    <nav class="folder-crumbs" id="folderCrumbs" hidden></nav>
    <button type="button" class="link-copy" id="groupBack" hidden>← Назад</button>
    <button type="button" class="link-copy" id="groupLinkBtn" data-copy="" hidden>🔗 Скопировать ссылку на эту папку</button>
    <div class="tile-grid" id="groupTopGrid">
${topTiles.join('\n')}
    </div>
${skillGrids}
  </div>
`;
};

/* Клик по плитке юнита/темы «заходит внутрь» ровно по той же логике,
   что и плитки курсов/семей в панели преподавателя: прячет текущую
   сетку плиток, показывает либо следующий уровень плиток (навыки),
   либо отфильтрованный список материалов, плюс кнопку «← Назад». */
const groupFolderScript = `<script>
(function(){
  var nav = document.querySelector('.folder-nav');
  if(!nav) return;
  var backBtn = document.getElementById('groupBack');
  var linkBtn = document.getElementById('groupLinkBtn');
  var pageLinkBtn = document.getElementById('pageLinkBtn');
  var topGrid = document.getElementById('groupTopGrid');
  var skillGrids = Array.prototype.slice.call(document.querySelectorAll('[data-skill-grid-for]'));
  var materials = document.getElementById('groupMaterials');
  var sortToolbarEl = document.querySelector('.sort-toolbar');
  var crumbsEl = document.getElementById('folderCrumbs');
  var courseNameEl = document.querySelector('.cat-header h1');
  var upRow = document.getElementById('upRow');
  var upLinkEl = document.getElementById('upLink');
  var view = 'top';
  var currentTheme = null;
  var currentGroup = null;
  var currentPrefix = false;
  var currentIsPersonal = false;

  /* Хлебные крошки (Курс / Тема / Навык) — заменяют собой счёт «на
     сколько уровней вглубь я зашёл», который раньше можно было понять
     только по тому, сколько раз нажать «← Назад». Строятся из того же
     состояния (view/currentTheme/currentGroup/currentPrefix), что и
     render() ниже — никаких отдельных данных не нужно. Названия темы и
     навыка — просто значения тех же group-строк, которые уже участвуют
     в фильтрации (themeOf/skillOf на стороне сборки), название курса
     берём из уже отрисованного заголовка страницы, а не дублируем его
     в скрипте отдельной переменной. */
  function crumbEsc(s){
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function renderCrumbs(){
    if(!crumbsEl) return;
    if(view === 'top'){ crumbsEl.hidden = true; crumbsEl.innerHTML = ''; return; }
    var courseName = courseNameEl ? (courseNameEl.getAttribute('data-name') || courseNameEl.textContent).trim() : 'Курс';
    var parts = [];
    if(upLinkEl) parts.push({ label: upLinkEl.dataset.label, action: 'up' });
    parts.push({ label: courseName, action: 'top', logo: courseNameEl ? courseNameEl.getAttribute('data-logo') : '' });
    if(view === 'skills'){
      parts.push({ label: currentTheme, action: 'skills' });
    } else if(currentIsPersonal){
      parts.push({ label: currentGroup });
    } else if(currentTheme){
      parts.push({ label: currentTheme, action: 'skills' });
      parts.push({ label: currentPrefix ? 'Все' : currentGroup.slice(currentTheme.length + 1) });
    } else {
      parts.push({ label: currentGroup || 'Без юнита' });
    }
    crumbsEl.innerHTML = parts.map(function(p, i){
      if(i === parts.length - 1) return '<span class="crumb-current">' + crumbEsc(p.label) + '</span>';
      return '<button type="button" class="crumb-link" data-crumb-action="' + p.action + '">' + (p.logo ? '<img class="crumb-logo" src="' + crumbEsc(p.logo) + '" alt="' + crumbEsc(p.label) + '">' : crumbEsc(p.label)) + '</button>';
    }).join('<span class="crumb-sep">/</span>');
    crumbsEl.hidden = false;
  }
  if(crumbsEl){
    crumbsEl.addEventListener('click', function(e){
      var btn = e.target.closest('[data-crumb-action]');
      if(!btn) return;
      if(btn.dataset.crumbAction === 'up'){ location.href = upLinkEl.href; return; }
      if(btn.dataset.crumbAction === 'top') showTop();
      else if(btn.dataset.crumbAction === 'skills') showSkills(currentTheme);
      pushFolderNav();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  function filterMaterials(group, prefix){
    document.querySelectorAll('.card[data-group]').forEach(function(c){
      var g = c.dataset.group;
      var show = prefix ? (g === group || g.indexOf(group + '/') === 0) : g === group;
      c.style.display = show ? '' : 'none';
    });
  }
  function render(){
    topGrid.hidden = view !== 'top';
    skillGrids.forEach(function(g){ g.hidden = !(view === 'skills' && g.dataset.skillGridFor === currentTheme); });
    if(materials) materials.hidden = view !== 'materials';
    if(sortToolbarEl) sortToolbarEl.hidden = view !== 'materials' || currentIsPersonal;
    backBtn.hidden = view === 'top';
    if(upRow) upRow.hidden = view !== 'top';
    renderCrumbs();
    if(view === 'materials') filterMaterials(currentGroup, currentPrefix);
    /* ссылка на конкретную папку — видна только когда открыт её список
       материалов (не на сетке плиток и не на экране навыков), ведёт
       прямо в этот же вид через ?g=группа(&p=1 для «Все» внутри темы) —
       см. разбор параметров внизу файла */
    if(linkBtn){
      if(view === 'materials'){
        linkBtn.dataset.copy = location.pathname + '?g=' + currentGroup + (currentPrefix ? '&p=1' : '');
        linkBtn.hidden = false;
      } else {
        linkBtn.hidden = true;
      }
    }
    /* ссылка на папку уже даёт прямой путь к этому же месту — ссылка на
       всю страницу курса рядом с ней только дублирует смысл и путает,
       какую из двух копировать; прячем общую ссылку, пока видна ссылка
       на конкретную папку */
    if(pageLinkBtn) pageLinkBtn.hidden = view === 'materials';
  }
  function showTop(){ view = 'top'; currentTheme = null; currentGroup = null; currentPrefix = false; currentIsPersonal = false; render(); }
  function showSkills(theme){ view = 'skills'; currentTheme = theme; render(); }
  function showMaterials(group, prefix, parentTheme, isPersonal){
    view = 'materials';
    currentTheme = parentTheme || null;
    currentGroup = group;
    currentPrefix = prefix;
    currentIsPersonal = !!isPersonal;
    render();
  }

  /* iOS-свайп вправо (и кнопка «Назад» браузера) должны листать экраны
     папок так же, как видимая кнопка «← Назад»: каждый переход на экран
     глубже кладёт в историю запись-снимок (pushFolderNav), а возврат —
     жестом, кнопкой браузера или самой кнопкой «← Назад» — вызывает
     popstate и восстанавливает ровно предыдущий снимок. */
  function pushFolderNav(){
    history.pushState({ view: view, currentTheme: currentTheme, currentGroup: currentGroup, currentPrefix: currentPrefix, currentIsPersonal: currentIsPersonal }, '');
  }
  window.addEventListener('popstate', function(e){
    if(e.state){
      view = e.state.view; currentTheme = e.state.currentTheme;
      currentGroup = e.state.currentGroup; currentPrefix = e.state.currentPrefix;
      currentIsPersonal = !!e.state.currentIsPersonal;
      render();
    } else {
      showTop();
    }
  });

  document.querySelectorAll('.tile[data-group-tile]').forEach(function(t){
    t.addEventListener('click', function(){
      var val = t.dataset.groupTile;
      var grid = t.closest('[data-skill-grid-for]');
      if(t.dataset.hasSkills === '1'){
        showSkills(val);
      } else if(grid){
        showMaterials(val, t.dataset.prefix === '1', grid.dataset.skillGridFor, false);
      } else {
        showMaterials(val, false, null, t.dataset.personal === '1');
      }
      pushFolderNav();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  backBtn.addEventListener('click', function(){
    history.back();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* открытие по ссылке с ?g=...: сразу показываем нужную папку, минуя
     клик по плитке — g без «/» и без p=1 — обычная плоская папка;
     p=1 — плитка «Все» внутри темы с навыками (g тогда сама тема);
     g с «/» — конкретный навык внутри темы (тема — часть до «/») */
  var params = new URLSearchParams(location.search);
  var gParam = params.get('g');
  if(gParam){
    if(params.get('p') === '1'){
      showMaterials(gParam, true, gParam);
    } else if(gParam.indexOf('/') !== -1){
      showMaterials(gParam, false, gParam.slice(0, gParam.indexOf('/')));
    } else {
      var tile = document.querySelector('.tile[data-group-tile="' + gParam.replace(/"/g, '\\"') + '"]');
      showMaterials(gParam, false, null, !!tile && tile.dataset.personal === '1');
    }
  } else {
    showTop();
  }
})();
</script>`;

/* копирование ссылки по клику — общее для страницы курса и панели преподавателя */
const copyScript = `<script>
  document.querySelectorAll('[data-copy]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var url = encodeURI(location.origin + btn.dataset.copy);
      navigator.clipboard.writeText(url).then(function(){
        var old = btn.textContent;
        btn.textContent = 'Скопировано ✓';
        btn.classList.add('copied');
        setTimeout(function(){ btn.textContent = old; btn.classList.remove('copied'); }, 1600);
      });
    });
  });
</script>`;

const courseLinkRow = (course) => `  <div class="course-link-row">
    <button type="button" class="link-copy" id="pageLinkBtn" data-copy="${esc(`${BASE}/${course.id}/`)}">🔗 Скопировать ссылку на эту страницу</button>
  </div>
`;

/* Один и тот же документ часто лежит в нескольких форматах (pdf/html) и
   иногда с лишним дублем имени («ANGLE - …» и без него) — списком это
   выглядело как мусор из одинаковых на вид строк. Группируем файлы по
   названию без расширения: одна строка — название + расширения-ссылки
   через точку, а не отдельная строка на каждый формат. */
const personalFileHref = (course, rel) => `${BASE}/${course.id}/${rel.split('/').map(encodeURIComponent).join('/')}`;
function groupFilesByLabel(files) {
  const map = new Map();
  for (const f of files) {
    const label = path.basename(f.rel).replace(/\.[^.]+$/, '');
    const ext = (path.extname(f.rel).slice(1) || 'файл').toUpperCase();
    if (!map.has(label)) map.set(label, []);
    map.get(label).push({ ext, rel: f.rel });
  }
  return [...map.entries()].map(([label, variants]) => ({ label, variants }));
}
function renderPersonalNode(course, node, depth, staff = false) {
  /* Решение Виктории 24.12.2026: файлы в личных папках учеников — списком
     карточек, как обычные материалы (название, тип, кнопки «Открыть»,
     «Копировать ссылку», «Поделиться», «Назначить задание», «исходник»),
     а не плитками. Название и значок берутся из ws:title / ws:emoji, если
     это HTML-материал с метаданными; иначе — имя файла. Другие форматы того
     же документа (PDF и т. п.) — ссылками в той же строке. */
  const rawHref = (rel) => `${BASE}/${course.id}/${rel}`;
  const rows = groupFilesByLabel(node.files).map(({ label, variants }) => {
    const main = variants.find((v) => v.ext === 'HTML') || variants[0];
    let meta = {};
    if (main.ext === 'HTML') {
      try { meta = readMeta(fs.readFileSync(path.join(ROOT, course.id, main.rel), 'utf8')); } catch (e) { meta = {}; }
    }
    const title = meta.title || label;
    const emoji = meta.emoji || (main.ext === 'HTML' ? '🧩' : main.ext === 'PDF' ? '📄' : '📎');
    const pill = meta.type ? `<span class="pill ${esc(meta.type)}">${esc(meta.type)}</span>` : `<span class="pill">${esc(main.ext)}</span>`;
    const draft = meta.status === 'draft' ? '<span class="pill draft">черновик</span>' : '';
    const others = variants.filter((v) => v !== main)
      .map((v) => `<a href="${esc(personalFileHref(course, v.rel))}" target="_blank" rel="noopener">${esc(v.ext)}</a>`).join('\n      ');
    const assign = staff && main.ext === 'HTML' && meta['course-id']
      ? `<button type="button" hidden data-assign-url="${esc(rawHref(main.rel))}" data-assign-title="${esc(title)}" data-assign-course="${esc(meta['course-id'])}">Назначить задание</button>` : '';
    const repo = staff && config.repoUrl
      ? `<a href="${esc(config.repoUrl)}/blob/main/${esc(course.id)}/${esc(main.rel)}" target="_blank" rel="noopener">исходник</a>` : '';
    return `      <div class="personal-file-row" data-title="${esc(title)}">
    <div class="row"><span class="name">${esc(emoji)} ${esc(title)}</span>${pill}${draft}</div>
    <div class="actions">
      <a class="open" href="${esc(personalFileHref(course, main.rel))}" target="_blank" rel="noopener">Открыть</a>
      ${staff ? `<button type="button" data-copy="${esc(rawHref(main.rel))}">Копировать ссылку</button>` : ''}
      ${shareButton(rawHref(main.rel), title, emoji)}
      ${assign}
      ${others}
      ${repo}
    </div>
  </div>`;
  }).sort((a, b) => {
    const ta = a.match(/data-title="([^"]*)"/)[1], tb = b.match(/data-title="([^"]*)"/)[1];
    return ta.localeCompare(tb, 'ru', { numeric: true });
  });
  const filesHtml = rows.length ? `<div class="personal-file-list">\n${rows.join('\n')}\n    </div>` : '';
  const groupsHtml = node.groups
    .filter(personalTreeHasFiles)
    .map((g) => `      <div class="personal-group">
        <h${Math.min(depth + 4, 6)}>${esc(g.name)}</h${Math.min(depth + 4, 6)}>
        ${renderPersonalNode(course, g, depth + 1, staff)}
      </div>`)
    .join('\n');
  return `${filesHtml}${groupsHtml}`;
}
/* личная папка лежит в той же сетке плиток, что темы курса (см.
   groupFolderNav), а открывшись — в той же общей ленте, что карточки
   материалов (#groupMaterials/.course-block): это тоже .card с
   data-group, чтобы её показывал/прятал тот же filterMaterials, только
   внутри не ссылка на материал, а список файлов фидбека. */
const personalFolderCard = (course, folder) => `  <div class="card personal-card" data-group="${esc(folder.name)}">
    <div class="row"><span class="name">📁 ${esc(folder.name.split('/').join(' — '))}</span></div>
    ${renderPersonalNode(course, folder.tree, 0)}
  </div>`;

/* Курсы с одинаковым config.courses[].family группируются в один блок
   с общим заголовком (см. site.config.json, поле "family") — используется
   и на лендинге (плитки), и в панели преподавателя (кнопка + подвкладки). */
const familyOrder = [];
const familyCourses = new Map(); // famId -> [course, ...]
const familyId = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const standaloneCourses = [];
for (const c of visibleCourses) {
  if (c.family) {
    const fid = familyId(c.family);
    if (!familyCourses.has(fid)) { familyCourses.set(fid, []); familyOrder.push([fid, c.family]); }
    familyCourses.get(fid).push(c);
  } else {
    standaloneCourses.push(c);
  }
}

/* --- лендинг: плитки папок курсов, без списков материалов и без общего «Все» --- */
const wordForm = (n, one, few, many) =>
  n % 10 === 1 && n % 100 !== 11 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many;

/* Семьи, где вместо плитки на каждый уровень показываем одну общую плитку
   на всю семью (уровни-заглушки без единого материала выглядят как мусор).
   Плитка ведёт на уровень с наибольшим числом материалов; появятся материалы
   в других уровнях — просто уберите семью отсюда, когда решите их показать. */
const COLLAPSED_FAMILIES = ['Oxford Phonics'];

/* Логотипы учебников вместо эмодзи на плитках курса — файлы лежат в
   assets/brand/logos/. Добавили лого для нового курса — впишите сюда его
   course-id, эмодзи останется запасным вариантом для всех остальных. */
const LOGO_MAP = {
  'ege-2027': 'ege-2027.png',
  as2: 'academy-stars-2.png',
  as3: 'academy-stars-3.png',
  as4: 'academy-stars-4.png',
  as5: 'academy-stars-5.png',
  'empower-b1': 'empower-b1.png',
  'gateway/gateway-to-the-world-b1': 'gateway-to-the-world-b1.png',
  'gateway/gateway-to-the-world-b2': 'gateway-to-the-world-b2.png',
  'oxford-phonics/1': 'oxford-phonics.png',
  'oxford-phonics/2': 'oxford-phonics.png',
  'oxford-phonics/3': 'oxford-phonics.png',
  'oxford-phonics/4': 'oxford-phonics.png',
  'oxford-phonics/5': 'oxford-phonics.png',
  'expert-advanced': 'expert-advanced-sticker.png',
  'gateway/gw-b2': 'gateway-to-the-world-b2-plus.svg',
  'a2-key-for-schools': 'a2-key-for-schools.png',
  'placement-tests': 'placement-tests-cambridge.png',
};
/* .tile-icon — общая рамка высотой 44px под лого/эмодзи: у всех логотипов
   разное соотношение сторон (Gateway — широкий и низкий, Academy Stars —
   почти квадратный), поэтому просто высота+object-fit давала им разный
   видимый размер. Рамка ограничивает и высоту, и максимальную ширину —
   картинка сама вписывается по большей стороне (см. .tile-logo в catalog.css). */
const GATEWAY_STICKERS = {
  'gateway/gateway-to-the-world-b1':'gateway-b1-v2.png',
  'gateway/gateway-to-the-world-b1-plus':'gateway-b1-plus-v2.png',
  'gateway/gateway-to-the-world-b2':'gateway-b2-v2.png',
  'gateway/gw-b2':'gateway-b2-plus-v2.png',
};
const courseLogoPath = (course) => GATEWAY_STICKERS[course.id]
  ? `${BASE}/assets/brand/gateway-stickers/${GATEWAY_STICKERS[course.id]}`
  : `${BASE}/assets/brand/logos/${LOGO_MAP[course.id]}`;
const tileIconFor = (course) => (GATEWAY_STICKERS[course.id] || LOGO_MAP[course.id])
  ? `<span class="tile-icon"><img class="tile-logo${['placement-tests', 'a2-key-for-schools'].includes(course.id) ? ' tile-logo-cambridge' : ''}" src="${esc(courseLogoPath(course))}" alt=""></span>`
  : `<span class="tile-icon"><span class="tile-emoji">${esc(course.emoji || '📁')}</span></span>`;

/* Иконка перед названием семьи курсов (заголовок «🌟 Academy Stars» и т.п.,
   и на лендинге, и в панели преподавателя) — фирменный стикер вместо
   юникод-эмодзи, там где он заведён; для остальных семей эмодзи остаётся
   запасным вариантом. Файлы лежат в assets/brand/course/ — общие с
   иконками заголовков страниц курса (см. COURSE_HEADING_ICON_MAP ниже),
   переиспользуем те же картинки, где это в тему. */
const FAMILY_ICON_MAP = {
  'Academy Stars': 'academy-stars-angle.png',
  Gateway: 'gateway-door.png',
  'Oxford Phonics': 'oxford-phonics.png',
};
const familyIconFor = (famName, emoji) => FAMILY_ICON_MAP[famName]
  ? `<img class="family-icon" src="${esc(`${BASE}/assets/brand/course/${FAMILY_ICON_MAP[famName]}`)}" alt="">`
  : (emoji ? esc(emoji) + ' ' : '');

const tileFor = (course, label, overrideCount) => {
  const count = overrideCount != null
    ? overrideCount
    : catalogMaterials.filter((m) => m['course-id'] === course.id && m.status === 'published' && m.audience !== 'teacher').length;
  return `      <a class="tile" href="${esc(`${BASE}/${course.id}/`)}">
        ${tileIconFor(course)}
        <span class="tile-name">${esc(label)}</span>
        <span class="tile-count">${count} ${wordForm(count, 'материал', 'материала', 'материалов')}</span>
      </a>`;
};

/* Если у всех курсов схлопнутой семьи общий префикс пути (oxford-phonics/1,
   oxford-phonics/2, …) — у семьи будет отдельная хаб-страница с плитками
   по уровням, и общая плитка семьи ведёт на неё, а не сразу на курс. */
const familyPrefix = (fam) => {
  const parts = fam.map((c) => (c.id.includes('/') ? c.id.slice(0, c.id.indexOf('/')) : null));
  return parts.every((p) => p && p === parts[0]) ? parts[0] : null;
};

const landingFamilyBlocks = familyOrder.map(([fid, famName]) => {
  const fam = familyCourses.get(fid);
  const emoji = fam.find((c) => c.emoji)?.emoji || '';
  const countPublished = (c) => catalogMaterials.filter((m) => m['course-id'] === c.id && m.status === 'published' && m.audience !== 'teacher').length;
  let tiles;
  if (COLLAPSED_FAMILIES.includes(famName)) {
    const prefix = familyPrefix(fam);
    const total = fam.reduce((sum, c) => sum + countPublished(c), 0);
    const repCourse = fam.reduce((a, b) => (countPublished(b) > countPublished(a) ? b : a));
    const href = prefix ? `${BASE}/${prefix}/` : `${BASE}/${repCourse.id}/`;
    tiles = `      <a class="tile" href="${esc(href)}">
        ${tileIconFor(repCourse)}
        <span class="tile-name">${esc(famName)}</span>
        <span class="tile-count">${total} ${wordForm(total, 'материал', 'материала', 'материалов')}</span>
      </a>`;
  } else {
    tiles = fam.map((c) => tileFor(c, c.name.replace(famName, '').trim() || c.name)).join('\n');
  }
  return `  <div class="tile-family">
    <h2>${familyIconFor(famName, emoji)}${esc(famName)}</h2>
    <div class="tile-grid">
${tiles}
    </div>
  </div>`;
}).join('\n');

/* куда ведёт «← назад» с верхнего экрана курса: на хаб семьи (Oxford Phonics) или на список курсов */
const parentOf = (courseId) => {
  for (const [fid, famName] of familyOrder) {
    if (!COLLAPSED_FAMILIES.includes(famName)) continue;
    const fam = familyCourses.get(fid);
    const prefix = familyPrefix(fam);
    if (prefix && fam.some((c) => c.id === courseId)) return { href: `${BASE}/${prefix}/`, label: famName };
  }
  return { href: `${BASE}/`, label: 'Все курсы' };
};

/* хаб-страницы схлопнутых семей — плитки по уровням, ведущие на реальные
   страницы курсов; генерируются только если есть общий префикс пути. */
for (const [fid, famName] of familyOrder) {
  if (!COLLAPSED_FAMILIES.includes(famName)) continue;
  const fam = familyCourses.get(fid);
  const prefix = familyPrefix(fam);
  if (!prefix) continue;
  const dir = path.join(OUT, prefix);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page({
    title: `${famName} — материалы`,
    heading: famName,
    headingIcon: FAMILY_ICON_MAP[famName] ? `/assets/brand/course/${FAMILY_ICON_MAP[famName]}` : '',
    headingIconSmall: true,
    sub: 'Выберите уровень',
    parent: { href: `${BASE}/`, label: 'Все курсы' },
    body: `  <div class="tile-grid">
${fam.map((c) => tileFor(c, c.name.replace(famName, '').trim() || c.name)).join('\n')}
  </div>`,
  }));
}

const landingStandaloneBlock = standaloneCourses.length
  ? `  <div class="tile-family">
    <div class="tile-grid">
${standaloneCourses.map((c) => tileFor(c, c.name)).join('\n')}
    </div>
  </div>`
  : '';

fs.writeFileSync(path.join(OUT, 'index.html'), page({
  title: 'ANGLE Student',
  heading: 'ANGLE Student',
  headingIcon: '/assets/brand/heading-student.png',
  sub: '',
  body: `${landingFamilyBlocks}
${landingStandaloneBlock}`,
}));

/* Иконка в заголовке страницы курса — фирменный стикер вместо юникод-
   эмодзи, там где он заведён (course.emoji остаётся запасным вариантом
   для остальных курсов, как раньше). */
const COURSE_HEADING_ICON_MAP = {
  'gateway/gateway-to-the-world-b1': 'gateway-door.png',
  'gateway/gateway-to-the-world-b2': 'gateway-door.png',
  as2: 'academy-stars-angle.png',
  as3: 'academy-stars-angle.png',
  as4: 'academy-stars-angle.png',
  as5: 'academy-stars-angle.png',
  'ege-2027': 'ege.png',
  'empower-b1': 'empower.png',
  'gateway/gw-b2': 'gw-b2.png',
  'expert-advanced': 'expert-advanced.png',
  'oxford-phonics/1': 'oxford-phonics.png',
  'oxford-phonics/2': 'oxford-phonics.png',
  'oxford-phonics/3': 'oxford-phonics.png',
  'oxford-phonics/4': 'oxford-phonics.png',
  'oxford-phonics/5': 'oxford-phonics.png',
  'placement-tests': 'placement-tests.png',
  'a2-key-for-schools': 'a2-key.png',
};

/* Картинка-название курса вместо текста в шапке и «хлебной крошке» (механизм
   работает, но сейчас отключён: в шапке снова текст с названием курса и
   стикер-звёзды). Чтобы включить для курса — добавить сюда
   course-id: '/assets/brand/course/<файл>.png'. */
const COURSE_TITLE_LOGO = {};

/* --- страница курса: только опубликованное --- */
for (const course of courses) {
  const list = catalogMaterials.filter((m) => m['course-id'] === course.id && m.status === 'published' && m.audience !== 'teacher');
  const dir = path.join(OUT, course.id);
  fs.mkdirSync(dir, { recursive: true });
  const personalFolders = personalLeaves(findPersonalFoldersForStudent(path.join(ROOT, course.id)));
  const hasGroups = list.some((m) => m.group);
  const showFolderNav = hasGroups || personalFolders.length > 0;
  const hasAnyContent = list.length > 0 || personalFolders.length > 0;
  const cardsHtml = list.map(card).join('\n') + (personalFolders.length ? '\n' + personalFolders.map((f) => personalFolderCard(course, f)).join('\n') : '');
  const headingIconPath = GATEWAY_STICKERS[course.id] ? `/assets/brand/gateway-stickers/${GATEWAY_STICKERS[course.id]}` : COURSE_HEADING_ICON_MAP[course.id]
    ? `/assets/brand/course/${COURSE_HEADING_ICON_MAP[course.id]}` : '';
  fs.writeFileSync(path.join(dir, 'index.html'), page({
    title: `${course.name} — материалы`,
    heading: headingIconPath ? course.name : `${course.emoji ? course.emoji + ' ' : ''}${course.name}`,
    headingIcon: headingIconPath,
    headingIconSmall: !/academy-stars-angle/.test(headingIconPath || ''),
    headingLogo: COURSE_TITLE_LOGO[course.id] || '',
    parent: parentOf(course.id),
    sub: `${list.length} ${list.length === 1 ? 'материал' : list.length < 5 ? 'материала' : 'материалов'}`,
    body: hasAnyContent
      ? `${SUBMISSION_GROUPS.some(([id])=>id===course.id)?'<div class="tile-grid" style="margin-bottom:20px">'+submissionsTile(course.id)+'</div>':''}${courseLinkRow(course)}${showFolderNav ? groupFolderNav(list, personalFolders) : ''}${sortToolbar(showFolderNav)}<div class="course-block"${showFolderNav ? ' id="groupMaterials" hidden' : ''}>\n${cardsHtml}\n</div>`
      : `${courseLinkRow(course)}  <p class="empty">Пока пусто.</p>`,
    extraScript: copyScript + (showFolderNav ? groupFolderScript : '') + (hasAnyContent ? sortScript('.course-block', '.card') + resumeScript : ''),
  }));
}

/* --- учительский индекс: всё, с фильтрами и копированием ссылок --- */
// Teacher controls belong only in the staff panel; copied links stay student links.
const collabConfigPath = path.join(ROOT, 'assets/collab-config.js');
const collabConfigText = fs.existsSync(collabConfigPath) ? fs.readFileSync(collabConfigPath, 'utf8') : '';
const collabTeacherKey = collabConfigText.match(/teacherKey\s*:\s*['"]([^'"]+)['"]/)?.[1] || 'angle';
const isTrackerM = (m) => m.audience === 'teacher';
const staffCard = (m) => {
  const materialHtml = fs.readFileSync(path.join(ROOT, m.dir, 'index.html'), 'utf8');
  const hasCollab = /<script\b[^>]*\bsrc=["'][^"']*\/collab\.js(?:[?#][^"']*)?["']/i.test(materialHtml);
  const teacherLink = hasCollab
    ? `<a class="open" href="${esc(m.url + '?teacher=' + encodeURIComponent(collabTeacherKey))}" target="_blank" rel="noopener">Учительский режим</a>`
    : '';
  const repo = config.repoUrl
    ? `<a href="${esc(config.repoUrl)}/blob/main/${esc(m.dir)}/index.html" target="_blank" rel="noopener">исходник</a>`
    : '';
  return `  <div class="staff-card${m.status === 'draft' ? ' is-draft' : ''}"
       data-search="${esc((m.title + ' ' + m.course + ' ' + (m.tags || '') + ' unit ' + m.unit).toLowerCase())}"
       data-course="${esc(m['course-id'])}" data-type="${esc(m.type)}" data-status="${esc(m.status)}" data-group="${esc(m.group || '')}"
       data-date="${esc(m.date)}" data-title="${esc(m.title)}" data-unit="${esc(m.unit)}" data-pin="${isTrackerM(m) ? 1 : 0}">
    <div class="row">
      <span class="name">${materialIcon(m)}${esc(m.title)}</span>
      <span class="pill ${isTrackerM(m) ? 'tracker' : esc(m.type)}">${isTrackerM(m) ? 'tracker' : esc(m.type)}</span>
      ${m.status === 'draft' ? '<span class="pill draft">черновик</span>' : ''}
    </div>
    <div class="actions">
      <a class="open" href="${esc(m.url)}" target="_blank" rel="noopener">Открыть</a>
      ${teacherLink}
      <button type="button" data-copy="${esc(m.url)}">Копировать ссылку</button>
      ${shareButton(m.url,m.title,m.emoji)}
      ${isTrackerM(m)?'':`<button type="button" hidden data-assign-url="${esc(m.url)}" data-assign-title="${esc(m.title)}" data-assign-course="${esc(m['course-id'])}">Назначить задание</button>`}
      ${repo}
    </div>
    ${m['legacy-url'] ? `<div class="legacy">Старая ссылка на Netlify всё ещё живёт:
      <a href="${esc(m['legacy-url'])}" target="_blank" rel="noopener">${esc(m['legacy-url'])}</a></div>` : ''}
  </div>`;
};

/* личная папка в панели преподавателя — та же карточка, что на странице
   курса (personalFolderCard), только с классом staff-card, чтобы её
   находил общий поиск/фильтр staffScript (cards = .staff-card), и без
   кнопки «Открыть» — файлов внутри несколько, ссылки уже в списке. */
const personalFolderStaffCard = (course, folder) => `  <div class="staff-card personal-card"
       data-search="${esc(folder.name.toLowerCase())}"
       data-course="${esc(course.id)}" data-type="" data-status="published" data-group="${esc(folder.name)}"
       data-date="" data-title="${esc(folder.name)}" data-unit="">
    <div class="row"><span class="name">📁 ${esc(folder.name.split('/').join(' — '))}</span></div>
    ${renderPersonalNode(course, folder.tree, 0, true)}
  </div>`;

/* familyOrder / familyCourses / standaloneCourses уже посчитаны выше,
   для плиток на лендинге — переиспользуем их и здесь для кнопок-фильтров. */
const familyBtns = familyOrder.map(([fid, famName]) =>
  `<button type="button" class="filter-btn" data-filter="family:${esc(fid)}" data-has-sub="${esc(fid)}">${esc(famName)}</button>`);

const familyMapJson = JSON.stringify(
  Object.fromEntries(familyOrder.map(([fid]) => [fid, familyCourses.get(fid).map((c) => c.id)]))
);

/* третий уровень навигации в панели преподавателя — по подпапкам внутри
   курса (unit 9, module 3, 1.Путешествие…). Строится из тех же данных,
   что и вкладки на страницах курсов, отдельно ничего в site.config.json
   заводить не нужно. С сентября 2026 — те же плитки-папки с заходом
   внутрь/кнопкой «Назад», что и на публичной странице курса (см.
   groupFolderNav): плитка юнита прячет сетку юнитов и показывает
   материалы, плитка темы с навыками — открывает второй экран плиток
   навыков. Считаем ПО ВСЕМ материалам курса, включая черновики — в
   панели преподавателя это принципиально, в отличие от публичной
   страницы курса, где список уже отфильтрован на published. */
/* личные папки (findPersonalFolders) — те же папки учеников, что в
   сетке плиток на публичной странице курса (см. groupFolderNav), должны
   быть доступны и здесь: считаем их по курсу один раз, дальше и список
   курсов с «папками» (courseGroupsMap — курс считается таким, если у
   него есть юниты ИЛИ личные папки), и сама сетка плиток ниже это
   учитывают. */
const personalFoldersByCourse = new Map(); // courseId -> [{name, tree}, ...]
const courseGroupsMap = new Map(); // courseId -> [group, ...]
for (const c of visibleCourses) {
  const groups = [...new Set(
    catalogMaterials.filter((m) => m['course-id'] === c.id && m.group).map((m) => m.group)
  )].sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
  const personalFolders = personalLeaves(findPersonalFolders(path.join(ROOT, c.id)));
  if (personalFolders.length) personalFoldersByCourse.set(c.id, personalFolders);
  if (groups.length || personalFolders.length) courseGroupsMap.set(c.id, groups);
}

const courseGroupRows = [...courseGroupsMap.keys()].map((courseId) => {
  const list = catalogMaterials.filter((m) => m['course-id'] === courseId);
  const personalFolders = personalFoldersByCourse.get(courseId) || [];
  const leafSet = new Set(personalFolders.map((l) => l.name));
  const fileWords = ['файл', 'файла', 'файлов'];
  const tree = groupTileTree(list, leafExtras(personalFolders));
  if (!tree) return '';
  const { groups, themes, countExact, countPrefix } = tree;
  /* «Без юнита»: материалы курса без папки (например, инструкции MEE в
     GW B2) раньше в панели были недоступны через плитки, если у курса
     есть хотя бы одна папка — теперь для них есть своя плитка. */
  const ungroupedCount = list.filter((m) => !m.group && m.audience !== 'teacher').length;
  const trackerTiles = list.filter((m) => m.audience === 'teacher').map((m) => `      <a class="tile tile-tracker" href="${esc(m.url)}" target="_blank" rel="noopener">
        <span class="tile-icon"><img class="tile-logo" src="${BASE}/assets/brand/material-icons/tracker-rings-3d.png?v=1" alt="" width="44" height="44"></span>
        <span class="tile-name">Homework tracker</span>
        <span class="tile-count">открыть трекер</span>
      </a>`);

  const topTiles = themes.map((t) => {
    const hasSkills = groups.some((g) => themeOf(g) === t && skillOf(g));
    const count = hasSkills ? countPrefix(t) : countExact(t);
    const isLeaf = !hasSkills && leafSet.has(t);
    return groupTileHtml(
      ` data-group-tile="${esc(t)}" data-course-tile="${esc(courseId)}"${hasSkills ? ` data-has-skills="${esc(courseId + '::' + t)}"` : ''}${isLeaf ? ' data-personal="1"' : ''}`,
      '📁', t, count, isLeaf ? fileWords : undefined
    );
  });
  topTiles.unshift(...trackerTiles);
  if(SUBMISSION_GROUPS.some(([id])=>id===courseId))topTiles.unshift(submissionsTile(courseId));
  if (ungroupedCount) {
    topTiles.push(groupTileHtml(` data-group-tile="" data-course-tile="${esc(courseId)}"`, '📁', 'Без юнита', ungroupedCount));
  }
  const groupGrid = `  <div class="tile-grid sub-tabs-group" data-group-for="${esc(courseId)}" hidden>
${topTiles.join('\n')}
  </div>`;

  const skillGrids = themes
    .filter((t) => groups.some((g) => themeOf(g) === t && skillOf(g)))
    .map((t) => {
      const skills = [...new Set(groups.filter((g) => themeOf(g) === t).map(skillOf).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
      const allTile = groupTileHtml(` data-group-tile="${esc(t)}" data-prefix="1" data-course-tile="${esc(courseId)}"`, '📂', 'Все', countPrefix(t));
      const skillTiles = skills.map((s) => {
        const full = `${t}/${s}`;
        return groupTileHtml(` data-group-tile="${esc(full)}" data-course-tile="${esc(courseId)}"${leafSet.has(full) ? ' data-personal="1"' : ''}`, '📁', s, countExact(full), leafSet.has(full) ? fileWords : undefined);
      }).join('\n');
      return `  <div class="tile-grid sub-tabs-skill" data-skill-for="${esc(courseId + '::' + t)}" hidden>
${allTile}
${skillTiles}
  </div>`;
    }).join('\n');

  return skillGrids ? `${groupGrid}\n${skillGrids}` : groupGrid;
}).join('\n');

const courseGroupIdsJson = JSON.stringify([...courseGroupsMap.keys()]);

/* ссылка курса → адрес его открытой страницы, для кнопки копирования,
   которая появляется в панели преподавателя, когда выбран конкретный курс */
const courseUrlMapJson = JSON.stringify(
  Object.fromEntries(courses.map((c) => [c.id, `${BASE}/${c.id}/`]))
);

/* название курса/семьи для хлебных крошек в панели преподавателя (см.
   renderStaffCrumbs в staffScript) — та же идея, что courseUrlMap выше,
   только текст вместо ссылки. */
const courseNameMapJson = JSON.stringify(Object.fromEntries(courses.map((c) => [c.id, c.name])));
const courseLogoMapJson = JSON.stringify(Object.fromEntries(courses.filter((c) => COURSE_TITLE_LOGO[c.id]).map((c) => [c.id, `${BASE}${COURSE_TITLE_LOGO[c.id]}`])));
const familyNameMapJson = JSON.stringify(Object.fromEntries(familyOrder));

const filterBtns = [
  '<button type="button" class="filter-btn" data-filter="all">Все</button>',
  ...familyBtns,
  ...standaloneCourses.map((c) => `<button type="button" class="filter-btn" data-filter="course:${esc(c.id)}">${esc(c.name)}</button>`),
].join('\n    ');

const staffScript = `<script>
(function(){
  var cards = Array.prototype.slice.call(document.querySelectorAll('.staff-card'));
  var search = document.getElementById('q');
  var count = document.getElementById('count');
  var active = 'none';
  var activeGroup = 'all';
  var activeGroupPrefix = false;
  var activeGroupPersonal = false;
  var familyMap = ${familyMapJson};
  var courseUrlMap = ${courseUrlMapJson};
  var courseGroupIds = ${courseGroupIdsJson};
  var courseNameMap = ${courseNameMapJson};
  var courseLogoMap = ${courseLogoMapJson};
  var familyNameMap = ${familyNameMapJson};
  var courseLinkBtn = document.getElementById('courseLinkBtn');
  var hint = document.getElementById('pickHint');
  var courseTilesWrap = document.getElementById('courseTilesWrap');
  var backBtn = document.getElementById('backToCourses');
  var searchToggleBtn = document.getElementById('searchToggleBtn');
  var sortToolbarEl = document.querySelector('.sort-toolbar');
  var crumbsEl = document.getElementById('staffCrumbs');

  /* Хлебные крошки «Все курсы / Семья / Курс / Тема / Навык» — та же
     идея и разметка (.folder-crumbs/.crumb-link/.crumb-current из
     catalog.css), что и на публичной странице курса (см.
     groupFolderScript), только состояние тут другое: courseNavCourseId
     задан только когда реально зашли внутрь конкретного курса — на
     экране выбора семьи/курса (courseNavCourseId === null) крошки не
     нужны, там и так видно, что выбрано, по подсвеченной кнопке
     фильтра. Семья в крошках появляется, только если в этот курс зашли
     именно через неё (courseNavFamily) — для курса вне семьи это
     поле всегда null. */
  function staffCrumbEsc(s){
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function renderStaffCrumbs(){
    if(!crumbsEl) return;
    if(!courseNavCourseId){ crumbsEl.hidden = true; crumbsEl.innerHTML = ''; return; }
    var parts = [{ label: 'Все курсы', action: 'top' }];
    if(courseNavFamily && familyNameMap[courseNavFamily]){
      parts.push({ label: familyNameMap[courseNavFamily], action: 'family' });
    }
    parts.push({ label: courseNameMap[courseNavCourseId] || courseNavCourseId, action: 'course', logo: courseLogoMap[courseNavCourseId] || '' });
    var themeName = (courseNavTheme && (courseNavLevel === 'skill' || courseNavLevel === 'materials'))
      ? courseNavTheme.slice(courseNavTheme.indexOf('::') + 2)
      : null;
    if(themeName) parts.push({ label: themeName, action: 'theme' });
    if(courseNavLevel === 'materials'){
      var lastLabel;
      if(activeGroupPersonal) lastLabel = activeGroup;
      else if(themeName) lastLabel = activeGroupPrefix ? 'Все' : activeGroup.slice(themeName.length + 1);
      else lastLabel = activeGroup || 'Без юнита';
      parts.push({ label: lastLabel });
    }
    crumbsEl.innerHTML = parts.map(function(p, i){
      if(i === parts.length - 1) return '<span class="crumb-current">' + staffCrumbEsc(p.label) + '</span>';
      return '<button type="button" class="crumb-link" data-crumb-action="' + p.action + '">' + (p.logo ? '<img class="crumb-logo" src="' + staffCrumbEsc(p.logo) + '" alt="' + staffCrumbEsc(p.label) + '">' : staffCrumbEsc(p.label)) + '</button>';
    }).join('<span class="crumb-sep">/</span>');
    crumbsEl.hidden = false;
  }
  if(crumbsEl){
    crumbsEl.addEventListener('click', function(e){
      var btn = e.target.closest('[data-crumb-action]');
      if(!btn) return;
      var act = btn.dataset.crumbAction;
      if(act === 'top'){
        resetToTop();
      } else if(act === 'family'){
        var famBtn = document.querySelector('.toolbar > .filter-btn[data-filter="family:' + courseNavFamily + '"]');
        if(famBtn) famBtn.click();
        return;
      } else if(act === 'course'){
        showGroupTabsFor(courseNavCourseId);
        apply();
      } else if(act === 'theme'){
        showSkillLevelFor(courseNavTheme);
        apply();
      }
      pushStaffNav();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* строка поиска свёрнута в иконку по умолчанию — разворачивается по
     клику и сворачивается обратно, если её очистить и убрать фокус,
     чтобы не занимала место на экране, когда ей не пользуются */
  if(searchToggleBtn){
    searchToggleBtn.addEventListener('click', function(){
      search.hidden = !search.hidden;
      if(!search.hidden) search.focus();
    });
    search.addEventListener('blur', function(){
      if(!search.value.trim()) search.hidden = true;
    });
  }

  /* Юниты/темы внутри курса — те же плитки-папки, что и на публичной
     странице курса (см. groupFolderNav): зайти в курс без юнитов сразу
     показывает материалы, а курс с юнитами сначала показывает только
     сетку плиток юнитов, пока не выбрать одну из них — courseNavLevel
     отслеживает это, чтобы кнопка «← Назад» знала, на сколько уровней
     подняться (материалы → навыки → юниты → все курсы). */
  var courseNavCourseId = null;
  var courseNavLevel = 'top'; // 'top' | 'group' | 'skill' | 'materials'
  var courseNavTheme = null;  // ключ "courseId::тема" — откуда пришли на материалы, если из навыков
  var courseNavFamily = null; // fid семьи, если в этот курс зашли через её ряд уровней (иначе null)

  function apply(){
    var q = search.value.trim().toLowerCase();
    var shown = 0;
    var scoped = 0;
    var shownFolders = 0;
    var topNoPick = active === 'none' && !q;
    /* выбрана целая семья (например Oxford Phonics), но конкретный
       уровень ещё не выбран — показываем только плитки уровней, без
       материалов, точно как на публичном хабе /oxford-phonics/ (там
       тоже нет варианта «показать все уровни разом», нужно выбрать
       один уровень) */
    var familyGated = active.indexOf('family:') === 0 && !q;
    /* курс с юнитами: пока юнит не выбран (activeGroup === 'none'),
       список пуст — вместо «стены» из всех материалов курса сразу
       после входа, точно как на публичной странице курса */
    var courseGated = active.indexOf('course:') === 0 && courseGroupIds.indexOf(active.slice(7)) !== -1 && activeGroup === 'none' && !q;
    var noPickYet = topNoPick || familyGated || courseGated;
    cards.forEach(function(c){
      var okFilter = noPickYet ? false : active === 'all' || active === 'none' ||
        (active.indexOf('course:') === 0 && c.dataset.course === active.slice(7)) ||
        (active.indexOf('family:') === 0 && (familyMap[active.slice(7)] || []).indexOf(c.dataset.course) !== -1) ||
        (active.indexOf('type:')   === 0 && c.dataset.type   === active.slice(5)) ||
        (active.indexOf('status:') === 0 && c.dataset.status === active.slice(7));
      var okGroup = activeGroup === 'all' ||
        (activeGroupPrefix ? (c.dataset.group === activeGroup || c.dataset.group.indexOf(activeGroup + '/') === 0) : c.dataset.group === activeGroup);
      var okSearch = !q || c.dataset.search.indexOf(q) !== -1;
      var personalFolder = c.classList.contains('personal-card');
      if(okFilter && okGroup && !personalFolder) scoped++;
      var show = okFilter && okGroup && okSearch;
      c.style.display = show ? '' : 'none';
      if(show){ if(personalFolder) shownFolders++; else shown++; }
    });
    if(hint) hint.hidden = !topNoPick;
    count.hidden = noPickYet;
    count.textContent = q ? 'Найдено: ' + shown + ' из ' + scoped + ' в выбранном разделе' : 'В этом разделе: ' + shown;
    if(shownFolders) count.textContent += ' · Папок с файлами: ' + shownFolders;
    if(sortToolbarEl) sortToolbarEl.hidden = noPickYet || activeGroupPersonal;
  }

  function showSubTabsFor(famId){
    document.querySelectorAll('.sub-tabs:not(.sub-tabs-group):not(.sub-tabs-skill)').forEach(function(row){
      row.hidden = row.dataset.subFor !== famId;
    });
  }

  function showSkillTabsFor(key){
    document.querySelectorAll('.sub-tabs-skill').forEach(function(row){
      row.hidden = row.dataset.skillFor !== key;
    });
  }

  /* Заходим в курс (или сбрасываем эту вложенность, если courseId === null —
     например, когда сверху выбрана целая семья без конкретного курса).
     Показывает верхнюю сетку плиток-юнитов курса и прячет всё глубже.
     Если courseId задан — значит, зашли в конкретный курс внутри семьи
     (например World 3 внутри Oxford Phonics), и ряд уровней семьи
     («Все уровни», World 1/2/3…) больше не нужен: внутри курса должны
     быть видны только его собственные юниты/папки и строка поиска, без
     набора всех остальных уровней семьи рядом. Когда courseId === null,
     наоборот, ничего не трогаем — этот ряд уровней в этот момент как
     раз показывает вызывающий код (клик по плитке семьи). */
  function showGroupTabsFor(courseId){
    courseNavCourseId = courseId;
    courseNavLevel = 'group';
    courseNavTheme = null;
    showSkillTabsFor(null);
    if(courseId){ showSubTabsFor(null); }
    document.querySelectorAll('.sub-tabs-group').forEach(function(row){
      row.hidden = row.dataset.groupFor !== courseId;
    });
    activeGroup = (courseId && courseGroupIds.indexOf(courseId) !== -1) ? 'none' : 'all';
    activeGroupPrefix = false;
    activeGroupPersonal = false;
    updateCourseLinkBtn();
    renderStaffCrumbs();
  }

  /* Заходим во второй экран — плитки навыков внутри темы (только для
     курсов с вложенностью Тема/Навык, например ЕГЭ). key — это
     "courseId::тема", как в data-has-skills/data-skill-for. */
  function showSkillLevelFor(key){
    courseNavLevel = 'skill';
    courseNavTheme = key;
    document.querySelectorAll('.sub-tabs-group').forEach(function(row){ row.hidden = true; });
    showSkillTabsFor(key);
    activeGroup = 'none';
    activeGroupPrefix = false;
    activeGroupPersonal = false;
    renderStaffCrumbs();
  }

  /* Плитка-лист (юнит, «Все» темы, конкретный навык или личная папка) —
     прячем все сетки плиток этого курса и показываем отфильтрованные
     материалы (для личной папки — её список файлов фидбека). */
  function showMaterialsFor(group, prefix, fromSkillKey, isPersonal){
    courseNavLevel = 'materials';
    courseNavTheme = fromSkillKey || null;
    document.querySelectorAll('.sub-tabs-group').forEach(function(row){ row.hidden = true; });
    document.querySelectorAll('.sub-tabs-skill').forEach(function(row){ row.hidden = true; });
    activeGroup = group;
    activeGroupPrefix = prefix;
    activeGroupPersonal = !!isPersonal;
    updateCourseLinkBtn();
    renderStaffCrumbs();
  }
  /* Раньше кнопка копирования ссылки в панели преподавателя всегда вела
     на страницу курса целиком, даже когда открыт конкретный юнит/папка —
     по той же логике, что уже есть на публичной странице курса (?g=...,
     см. groupFolderScript), подменяем ссылку на ссылку именно на эту
     папку, пока открыт её список материалов. */
  function updateCourseLinkBtn(){
    if(!(courseNavCourseId && courseNavLevel !== 'top' && courseUrlMap[courseNavCourseId])){
      courseLinkBtn.hidden = true;
      return;
    }
    if(courseNavLevel === 'materials' && activeGroup && activeGroup !== 'none' && activeGroup !== 'all'){
      courseLinkBtn.dataset.copy = courseUrlMap[courseNavCourseId] + '?g=' + activeGroup + (activeGroupPrefix ? '&p=1' : '');
      courseLinkBtn.textContent = '🔗 Скопировать ссылку на эту папку';
    } else {
      courseLinkBtn.dataset.copy = courseUrlMap[courseNavCourseId];
      courseLinkBtn.textContent = '🔗 Скопировать ссылку на страницу курса';
    }
    courseLinkBtn.hidden = false;
  }

  /* iOS-свайп вправо (и обычная кнопка «Назад» браузера) должны листать
     экраны панели так же, как кнопка «← Назад» на странице курса у
     ученика: каждый переход на экран глубже кладёт в историю браузера
     запись-снимок текущего состояния (pushStaffNav), а возврат — свайпом,
     жестом или через сам браузер — вызывает popstate и восстанавливает
     ровно предыдущий снимок (applyStaffState). Видимая кнопка «← Назад»
     теперь тоже просто вызывает history.back() — и жест, и кнопка идут
     через один и тот же код, так что их поведение не может разойтись. */
  function pushStaffNav(){
    history.pushState({
      active: active, activeGroup: activeGroup, activeGroupPrefix: activeGroupPrefix,
      activeGroupPersonal: activeGroupPersonal,
      courseNavCourseId: courseNavCourseId, courseNavLevel: courseNavLevel,
      courseNavTheme: courseNavTheme, courseNavFamily: courseNavFamily
    }, '');
  }
  function resetToTop(){
    active = 'none';
    activeGroup = 'all';
    activeGroupPrefix = false;
    activeGroupPersonal = false;
    courseNavCourseId = null;
    courseNavLevel = 'top';
    courseNavTheme = null;
    courseNavFamily = null;
    search.value = '';
    document.querySelectorAll('.toolbar > .filter-btn').forEach(function(x){ x.classList.remove('on'); });
    showSubTabsFor(null);
    document.querySelectorAll('.sub-tabs-group').forEach(function(row){ row.hidden = true; });
    showSkillTabsFor(null);
    courseTilesWrap.hidden = false;
    backBtn.hidden = true;
    courseLinkBtn.hidden = true;
    renderStaffCrumbs();
    apply();
  }
  function applyStaffState(s){
    active = s.active; activeGroup = s.activeGroup; activeGroupPrefix = s.activeGroupPrefix;
    activeGroupPersonal = !!s.activeGroupPersonal;
    courseNavCourseId = s.courseNavCourseId; courseNavLevel = s.courseNavLevel;
    courseNavTheme = s.courseNavTheme; courseNavFamily = s.courseNavFamily;

    var famForButton = courseNavFamily || (active.indexOf('family:') === 0 ? active.slice(7) : null);
    document.querySelectorAll('.toolbar > .filter-btn').forEach(function(x){
      x.classList.toggle('on', famForButton ? x.dataset.filter === 'family:' + famForButton : x.dataset.filter === active);
    });
    /* Внутри конкретного курса (courseNavCourseId задан) строка
       уровней семьи не нужна — см. тот же принцип в showGroupTabsFor
       выше (комментарий «без набора всех остальных уровней семьи
       рядом»). Раньше applyStaffState всегда звал
       showSubTabsFor(famForButton), даже уже внутри курса — из-за
       этого при возврате назад (кнопка «← Назад», iOS-свайп,
       браузерная история) плитки уровней семьи (2/3/4/5 и т.п.)
       оставались видны рядом с папками курса, хотя при обычном
       клике внутрь курса они корректно прячутся. */
    showSubTabsFor(courseNavCourseId ? null : famForButton);
    /* Та же причина, что и в комментарии выше про showSubTabsFor: ряд
       плиток-папок курса (sub-tabs-group) нужен только НА САМОМ уровне
       папок (courseNavLevel === 'group') — как только зашли глубже, в
       навыки или в сами материалы, showSkillLevelFor/showMaterialsFor
       явно прячут этот ряд. Раньше applyStaffState проверял только
       courseNavCourseId (он остаётся одним и тем же на всех уровнях
       внутри курса), поэтому при возврате назад на уровень навыков или
       материалов (кнопка «← Все курсы», iOS-свайп, браузерная история)
       ряд папок курса снова появлялся поверх/рядом с уже открытым
       уровнем — те же папки и список навыков одновременно. */
    document.querySelectorAll('.sub-tabs-group').forEach(function(row){
      row.hidden = courseNavLevel !== 'group' || row.dataset.groupFor !== courseNavCourseId;
    });
    showSkillTabsFor(courseNavLevel === 'skill' ? courseNavTheme : null);

    courseTilesWrap.hidden = active !== 'none';
    backBtn.hidden = active === 'none';
    updateCourseLinkBtn();
    renderStaffCrumbs();
    apply();
  }
  window.addEventListener('popstate', function(e){
    if(e.state) applyStaffState(e.state);
    else resetToTop();
  });

  document.querySelectorAll('.toolbar .filter-btn').forEach(function(b){
    b.addEventListener('click', function(){
      document.querySelectorAll('.toolbar .filter-btn').forEach(function(x){ x.classList.remove('on'); });
      b.classList.add('on');
      active = b.dataset.filter;
      courseNavFamily = null;
      if(b.dataset.hasSub){
        /* плитка целой семьи (например Oxford Phonics) — показываем
           только сетку уровней-плиток, без варианта «Все уровни»:
           материалы остаются скрыты, пока не выбрать конкретный
           уровень (см. familyGated в apply()) */
        showSubTabsFor(b.dataset.hasSub);
        showGroupTabsFor(null);
      } else {
        showSubTabsFor(null);
        showGroupTabsFor(active.indexOf('course:') === 0 ? active.slice(7) : null);
      }
      apply();
      pushStaffNav();
    });
  });

  /* Клик по плитке юнита/темы/навыка внутри курса — заходит внутрь ровно
     по той же логике, что и плитки курсов/семей выше: либо открывает
     следующий экран плиток (навыки), либо показывает отфильтрованные
     материалы. Один обработчик на все такие плитки — group-плитки и
     skill-плитки устроены одинаково, отличает их только data-has-skills. */
  document.querySelectorAll('.tile[data-group-tile]').forEach(function(t){
    t.addEventListener('click', function(){
      if(t.dataset.hasSkills){
        showSkillLevelFor(t.dataset.hasSkills);
      } else {
        var skillGrid = t.closest('.sub-tabs-skill');
        showMaterialsFor(t.dataset.groupTile, t.dataset.prefix === '1', skillGrid ? skillGrid.dataset.skillFor : null, t.dataset.personal === '1');
      }
      apply();
      pushStaffNav();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
  search.addEventListener('input', apply);

  document.querySelectorAll('.tile[data-tile-course]').forEach(function(t){
    t.addEventListener('click', function(){
      var courseId = t.dataset.tileCourse;
      /* два случая: (1) плитка отдельного (не входящего в семью) курса
         прямо на домашнем экране — для неё в скрытом тулбаре есть
         готовая кнопка-фильтр, проще всего «нажать» на неё (её обработчик
         сам вызовет pushStaffNav); (2) плитка уровня ВНУТРИ семьи
         (например World 3 внутри Oxford Phonics, см. subTabRows) —
         отдельной кнопки для конкретного уровня в тулбаре нет и не нужно,
         выставляем active сами и кладём свою запись в историю. */
      var topBtn = document.querySelector('.toolbar > .filter-btn[data-filter="course:' + courseId + '"]');
      if(topBtn){
        topBtn.click();
      } else {
        var famId = null;
        Object.keys(familyMap).forEach(function(fid){ if(familyMap[fid].indexOf(courseId) !== -1) famId = fid; });
        document.querySelectorAll('.toolbar > .filter-btn').forEach(function(x){ x.classList.remove('on'); });
        if(famId){
          var famBtn = document.querySelector('.toolbar > .filter-btn[data-filter="family:' + famId + '"]');
          if(famBtn) famBtn.classList.add('on');
          showSubTabsFor(famId);
        }
        active = 'course:' + courseId;
        courseNavFamily = famId;
        showGroupTabsFor(courseId);
        apply();
        pushStaffNav();
      }
      /* «заходим внутрь» курса — плитки всех курсов прячем, показываем
         только материалы этого курса (и его юниты-плитки, если есть) */
      courseTilesWrap.hidden = true;
      backBtn.hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  document.querySelectorAll('.tile[data-tile-family]').forEach(function(t){
    t.addEventListener('click', function(){
      /* плитка схлопнутой семьи (например Oxford Phonics) — не выбирает
         курс сама, а открывает ряд уровней внутри (тоже плитками);
         выбор конкретного уровня — обычный клик по .tile[data-tile-course]
         чуть выше по коду, ничего дополнительно писать не нужно. Клик
         «нажимает» настоящую кнопку семьи в тулбаре — та сама положит
         запись в историю через pushStaffNav. */
      var famId = t.dataset.tileFamily;
      var famBtn = document.querySelector('.toolbar > .filter-btn[data-filter="family:' + famId + '"]');
      if(famBtn) famBtn.click();
      courseTilesWrap.hidden = true;
      backBtn.hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  /* «← Назад» просто листает историю браузера на один шаг — экран,
     который при этом покажется, восстановит popstate (applyStaffState),
     так что кнопка и iOS-свайп вправо ведут себя абсолютно одинаково. */
  backBtn.addEventListener('click', function(){
    history.back();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  apply();
})();
</script>`;

/* плитки курсов в шапке панели преподавателя — быстрый переход к курсу,
   кликом «нажимают» те же скрытые кнопки-фильтры тулбара (см. staffScript
   выше). Показывают счётчик по ВСЕМ материалам курса, включая черновики —
   в отличие от плиток на лендинге, где считаются только published. */
const staffTileFor = (course, label, overrideCount) => {
  const count = overrideCount != null ? overrideCount : catalogMaterials.filter((m) => m['course-id'] === course.id).length;
  return `      <a class="tile" href="javascript:void(0)" data-tile-course="${esc(course.id)}">
        ${tileIconFor(course)}
        <span class="tile-name">${esc(label)}</span>
        <span class="tile-count">${count} ${wordForm(count, 'материал', 'материала', 'материалов')}</span>
      </a>`;
};

/* Ряд уровней внутри схлопнутой семьи (Oxford Phonics) в панели
   преподавателя — плитки, а не кнопки-пилюли (см. staffTileFor выше,
   те же самые), и без варианта «Все уровни»: как и на публичном хабе
   /oxford-phonics/, нужно выбрать конкретный уровень, ничего не
   показывается заранее. Клик по такой плитке ловит уже существующий
   обработчик `.tile[data-tile-course]` в staffScript — отдельный
   JS-обработчик здесь не нужен. */
const subTabRows = familyOrder.map(([fid, famName]) => {
  const levelTiles = familyCourses.get(fid).map((c) => {
    const label = c.name.replace(famName, '').trim() || c.name;
    return staffTileFor(c, label);
  }).join('\n');
  return `  <div class="tile-grid sub-tabs" data-sub-for="${esc(fid)}" hidden>
${levelTiles}
  </div>`;
}).join('\n');
/* плитка схлопнутой семьи в панели преподавателя — ведёт не на конкретный
   курс, а «внутрь» семьи: клик открывает её ряд уровней (тоже плитками,
   см. .sub-tabs в catalog.css), точно как «зайти в папку phonics и увидеть
   плитки уровней внутри». Обрабатывается отдельным JS-обработчиком
   data-tile-family (см. staffScript). */
const staffFamilyTileFor = (fid, famName, repCourse, total) => `      <a class="tile" href="javascript:void(0)" data-tile-family="${esc(fid)}">
        ${tileIconFor(repCourse)}
        <span class="tile-name">${esc(famName)}</span>
        <span class="tile-count">${total} ${wordForm(total, 'материал', 'материала', 'материалов')}</span>
      </a>`;
const staffTileFamilyBlocks = familyOrder.map(([fid, famName]) => {
  const fam = familyCourses.get(fid);
  const emoji = fam.find((c) => c.emoji)?.emoji || '';
  const countAll = (c) => catalogMaterials.filter((m) => m['course-id'] === c.id).length;
  const tiles = COLLAPSED_FAMILIES.includes(famName)
    ? staffFamilyTileFor(fid, famName, fam.reduce((a, b) => (countAll(b) > countAll(a) ? b : a)),
        fam.reduce((sum, c) => sum + countAll(c), 0))
    : fam.map((c) => staffTileFor(c, c.name.replace(famName, '').trim() || c.name)).join('\n');
  return `  <div class="tile-family">
    <h2>${familyIconFor(famName, emoji)}${esc(famName)}</h2>
    <div class="tile-grid">
${tiles}
    </div>
  </div>`;
}).join('\n');
const staffTileStandaloneBlock = standaloneCourses.length
  ? `  <div class="tile-family">
    <div class="tile-grid">
${standaloneCourses.map((c) => staffTileFor(c, c.name)).join('\n')}
    </div>
  </div>`
  : '';

/* сводная строка над плитками курсов — общая картина по ВСЕМ материалам
   сразу, без необходимости заходить в фильтры и вручную считать черновики
   по карточкам. Строится один раз при сборке, не зависит от выбранного в
   панели фильтра. (Раньше сюда же добавлялся счётчик «сдано N из M» —
   убран вместе со всей функцией статуса сдачи, см. коммит с откатом.) */
const visibleStaffMaterials = catalogMaterials.filter((m) => !m.courseCfg?.hidden);
const staffDraftCount = visibleStaffMaterials.filter((m) => m.status === 'draft').length;
const staffSummary = [
  `Всего: ${materials.length} ${pluralRu(materials.length, 'материал', 'материала', 'материалов')}`,
  staffDraftCount ? `из них ${staffDraftCount} ${pluralRu(staffDraftCount, 'черновик', 'черновика', 'черновиков')}` : null,
].filter(Boolean).join(' · ');

const staffDir = path.join(OUT, staffPath);
fs.mkdirSync(staffDir, { recursive: true });
fs.writeFileSync(path.join(staffDir, 'index.html'), page({
  title: 'ANGLE Teacher',
  heading: 'ANGLE Teacher',
  headingIcon: '/assets/brand/heading-teacher.png',
  sub: '',
  body: `  <div class="staff-nav-row">
  <div class="search-toggle toolbar">
    <button type="button" class="link-copy" id="searchToggleBtn" aria-label="Поиск">🔍</button>
    <input type="search" id="q" placeholder="Поиск по названию, теме, юниту…" hidden>
  </div>
  <button type="button" class="link-copy" id="backToCourses" hidden>← Назад</button>
  <nav class="folder-crumbs" id="staffCrumbs" hidden></nav>
  <p class="count" id="count"></p>
  </div>
  <div id="courseTilesWrap">
  <p class="count" id="staffSummary">${esc(staffSummary)}</p>
  <p class="teacher-device-row"><button type="button" class="link-copy" id="teacherDeviceBtn">👁 Режим учителя на этом устройстве: выкл</button> <span class="count" style="margin:0">глаз вписывает ключ без ввода, в классных и домашних работах</span></p>
  <script>(function(){var K='angle_teacher_device',V='vika-sx9jg9',b=document.getElementById('teacherDeviceBtn');
  function on(){try{return localStorage.getItem(K)===V}catch(e){return false}}
  function draw(){var o=on();b.textContent='👁 Режим учителя на этом устройстве: '+(o?'вкл':'выкл');b.style.background=o?'#fff5c2':'';b.style.boxShadow=o?'0 0 0 2px #e0b400':'';}
  b.addEventListener('click',function(){try{on()?localStorage.removeItem(K):localStorage.setItem(K,V)}catch(e){alert('Браузер не даёт сохранить настройку')}draw();});draw();})();</script>
  <div class="tile-grid" style="margin-bottom:14px"><a class="tracker-symbol" href="${BASE}/all-trackers/" title="Все трекеры" aria-label="Все трекеры"><img src="${BASE}/assets/brand/material-icons/tracker-rings-3d.png?v=1" alt="" width="84" height="84"></a><a class="tracker-symbol card-symbol" href="${BASE}/viktoria/" title="Моя визитка" aria-label="Моя визитка"><img src="${BASE}/viktoria/photo.jpg" alt="" width="84" height="84"></a></div>
${staffTileFamilyBlocks}
${staffTileStandaloneBlock}
  </div>
  <div hidden>
    <div class="toolbar">
      ${filterBtns}
    </div>
  </div>
${subTabRows}
${courseGroupRows}
  <p class="empty" id="pickHint"></p>
  <button type="button" class="link-copy" id="courseLinkBtn" data-copy="" hidden>🔗 Скопировать ссылку на страницу курса</button>
${sortToolbar(true)}
  <div class="staff-list" id="staffList">
${[...visibleStaffMaterials.filter(isTrackerM), ...visibleStaffMaterials.filter((m) => !isTrackerM(m))].map(staffCard).join('\n')}
${courses.flatMap((c) => (personalFoldersByCourse.get(c.id) || []).map((f) => personalFolderStaffCard(c, f))).join('\n')}
  </div>`,
  extraScript: copyScript + staffScript + sortScript('#staffList', '.staff-card'),
}));

/* --- машиночитаемый каталог для агентов --- */
fs.writeFileSync(path.join(OUT, 'catalog.json'), JSON.stringify({
  generated: 'при сборке; поле намеренно без даты, чтобы сборки были воспроизводимыми',
  staffPath: `${BASE}/${staffPath}/`,
  courses,
  materials: materials.filter((m) => m.audience !== 'teacher').map(({ courseCfg, bytes, ...m }) => m),
}, null, 2));

/* ---------- иконки и превью ссылок во все страницы ---------- */

injectHead(OUT);

/* ---------- итог ---------- */

console.log(`Собрано в _site/`);
for (const c of courses) {
  const list = materials.filter((m) => m['course-id'] === c.id);
  const drafts = list.filter((m) => m.status === 'draft').length;
  console.log(`  /${c.id}/  ${c.name}: ${list.length}${drafts ? ` (черновиков: ${drafts})` : ''}`);
}
console.log(`  /${staffPath}/  панель преподавателя: ${materials.length}`);

