/* ANGLE — shared completion-sticker tier logic.
   Load order: assets/sticker-data.js (image pool) -> assets/sticker-logic.js (this file)
   -> the page's own scoring script (test-engine.js, or a legacy/worksheet inline script).
   Exposed as plain globals (not an IIFE) so both TEST-mode engines and WORKSHEET-mode
   inline scripts can call these functions directly. See the angle-worksheet-template
   skill's "Tiered completion sticker" section for the full design rationale.
   Consolidated 2026-09-23 from three previously-duplicated per-file implementations —
   do not hand-edit a copy of this table back into an individual material's <script>.
   renderResultSticker(pct, wrap?, capEl?): wrap defaults to #completionStickers, capEl
   defaults to #resultCaption — both can be overridden (element or id string) for a page
   with more than one result panel (e.g. separate classwork/homework tabs on one file),
   so a multi-panel page still calls this exact same function, never a local copy. Added
   2026-09-27 while unifying the last few pages that had their own copy of this logic. */
const RESULT_TIERS = [
  { min: 90,  stickers: ['eggcellent-a','eggcellent-b','perfect','excellent','amazing_work','i_love_it','awesome','too_cool-a','too_cool-b','vzhukh','youre_a_star','imagination-a','imagination-b','eggcellent-rings','eggdog-strobbery','eggdog-strobbery-angle','eggdog-calling-police','purple-khinkali'], label: 'Eggcellent!' },
  { min: 75,  stickers: ['fire','great_work','good_job','ring-it-on'], label: 'On fire!' },
  { min: 60,  stickers: ['good_vibes','nice','not_bad','hehe','tiny-dog-big-progress'],  label: 'Good vibes!' },
  { min: 40,  stickers: ['strawberry-a','strawberry-b','keep_going','you_tried','loading','strawberry-sparkle','one-more-task'], label: 'Off to a good start', caption: "Not bad! A little more practice and you'll get there." },
  { min: 0,   stickers: ['plain','strawberry-full','no_luck','still_lost','not_hehe','brain-loading','eggdog-obstacles'], label: 'Try again!', caption: "Try again! You're just getting started — it only gets better from here." }
];
const SILENT_STICKERS = new Set(['strawberry-a','strawberry-b','strawberry-sparkle','plain','strawberry-full']);
// Added 2026-10-10: stickers whose <img> is missing from a page's hard-coded list are created on demand.
const MEDIUM_STICKERS = new Set(['no_luck','still_lost','youre_a_star','loading','hehe','not_hehe','strawberry-sparkle','i-need-proofs','think-again','english-please']);
const ICON_STICKERS = new Set(['plain']);
function pickRandom(arr){ return arr[Math.floor(Math.random() * arr.length)]; }
/* Мягкая шкала для диагностических страниц (placement tests): страница ставит
   window.STICKER_GENTLE = true до подключения скриптов. Верхние три уровня те же,
   в нижних нет «Try again!», no_luck, still_lost, not_hehe, you_tried.
   Добавлено 2026-10-16. */
const GENTLE_TIERS = [
  RESULT_TIERS[0], RESULT_TIERS[1], RESULT_TIERS[2],
  { min: 40, stickers: ['strawberry-a','strawberry-b','keep_going','loading','strawberry-sparkle','one-more-task'], label: 'Solid start', caption: "A solid start! This shows us exactly where to begin." },
  { min: 0,  stickers: ['strawberry-a','strawberry-b','strawberry-sparkle','loading','keep_going','brain-loading'], label: 'Fresh start', caption: "Great — now we know where to start. Every level begins somewhere!" }
];
function getResultTier(pct){ return (window.STICKER_GENTLE ? GENTLE_TIERS : RESULT_TIERS).find(t => pct >= t.min); }
/* Если на странице нет блока #completionStickers (страница вызывает renderResultSticker, но разметку не завела), создаём его сами:
   сразу после строки с баллами. Раньше в таких материалах (например, GTW B1 Unit 1) стикер молча не появлялся. */
function ensureStickerWrap(){
  var w = document.getElementById('completionStickers'); if(w) return w;
  if(!document.getElementById('awardStickerCss')){
    var st = document.createElement('style'); st.id = 'awardStickerCss';
    st.textContent = '.completion-sticker,.completion-sticker--medium,.completion-sticker--icon{width:min(260px,80vw)!important;max-width:260px!important;height:auto!important;max-height:none!important;object-fit:contain!important}.completion-stickers{text-align:center}.completion-sticker{display:block;max-width:260px;margin:12px auto 0;animation:stickerPop .45s cubic-bezier(.2,1.4,.4,1)}.completion-sticker[hidden]{display:none}.completion-sticker--medium{max-width:170px}.completion-sticker--icon{max-width:110px}@keyframes stickerPop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:scale(1)}}.result-caption{text-align:center;font-size:.92rem;color:#2b2b2b;margin:8px auto 0;max-width:420px}.result-caption:empty{display:none}';
    document.head.appendChild(st);
  }
  var a = null, ids = ['scoreSummary','resultsFraction','resultsPanel','resultsBreakdown','finishBig','scorePill','score','results','result'];
  for(var i = 0; i < ids.length && !a; i++) a = document.getElementById(ids[i]);
  var cap = document.getElementById('resultCaption');
  w = document.createElement('div'); w.className = 'completion-stickers'; w.id = 'completionStickers';
  if(a && a.parentNode) a.parentNode.insertBefore(w, a.nextSibling);
  else if(cap && cap.parentNode) cap.parentNode.insertBefore(w, cap);
  else return null;
  return w;
}
function angleConfettiPop(){try{if(window.AngleConfetti){AngleConfetti.burst();return}if(window.__angleConfettiLoading)return;window.__angleConfettiLoading=1;var s=document.createElement('script');s.src='/assets/confetti.js?v=4';s.onload=function(){window.__angleConfettiLoading=0;window.AngleConfetti&&AngleConfetti.burst()};s.onerror=function(){window.__angleConfettiLoading=0};document.head.appendChild(s)}catch(e){}}
function renderResultSticker(pct, wrap, capEl){
  if(typeof angleConfettiPop==='function') angleConfettiPop();
  wrap = wrap || ensureStickerWrap();
  if(!wrap || typeof STICKER_DATA === 'undefined') return;
  if(capEl === undefined) capEl = document.getElementById('resultCaption');
  else if(typeof capEl === 'string') capEl = document.getElementById(capEl);
  const tier = getResultTier(pct);
  const chosen = pickRandom(tier.stickers);
  if(!wrap.querySelector('.completion-sticker[data-tier="'+chosen+'"]') && STICKER_DATA[chosen]){
    const n = document.createElement('img');
    n.className = 'completion-sticker' + (MEDIUM_STICKERS.has(chosen) ? ' completion-sticker--medium' : ICON_STICKERS.has(chosen) ? ' completion-sticker--icon' : '');
    n.dataset.tier = chosen; n.alt = ''; n.hidden = true;
    wrap.appendChild(n);
  }
  wrap.querySelectorAll('.completion-sticker').forEach(img=>{
    const show = img.dataset.tier === chosen;
    if(show){ if(STICKER_DATA[img.dataset.tier]) img.src = STICKER_DATA[img.dataset.tier]; img.hidden = false; }
    else { img.hidden = true; }
  });
  if(capEl) capEl.textContent = SILENT_STICKERS.has(chosen) ? (tier.caption || '') : '';
  return tier;
}
