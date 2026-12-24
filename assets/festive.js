/* Новогоднее оформление как в Christmas Mad Libs: ночной фон, снег, гирлянда
   на первой карточке каждой страницы (решение Виктории 24.12.2026). */
(function(){
  'use strict';
  document.documentElement.classList.add('festive');
  function init(){
    var shell=document.querySelector('.app-shell')||document.body;
    if(!shell.querySelector('.fx-night')){
      var bg=document.createElement('div'); bg.className='fx-night'; shell.insertBefore(bg, shell.firstChild);
      var c=document.createElement('canvas'); c.id='fxSnow'; shell.insertBefore(c, bg.nextSibling);
      snow(c);
    }
    var pages=document.querySelectorAll('.page'); if(!pages.length) pages=[document];
    Array.prototype.forEach.call(pages,function(p){
      var card=p.querySelector('.card'); if(!card||card.querySelector('.fx-garland')) return;
      var g=document.createElement('div'); g.className='fx-garland'; g.setAttribute('aria-hidden','true');
      for(var i=0;i<26;i++) g.appendChild(document.createElement('i'));
      card.insertBefore(g, card.firstChild);
    });
  }
  function snow(c){
    if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var x=c.getContext('2d'),W,H,f=[];
    function rs(){ W=c.width=c.clientWidth||innerWidth; H=c.height=c.clientHeight||innerHeight; }
    rs(); addEventListener('resize',rs); setTimeout(rs,300);
    for(var i=0;i<90;i++) f.push({x:Math.random()*W,y:Math.random()*H,r:1+Math.random()*2.6,s:.3+Math.random()*.9,d:Math.random()*6});
    function nx(p){ if(p.x>W) p.x=Math.random()*W; }
    (function loop(){ x.clearRect(0,0,W,H); x.fillStyle='rgba(255,255,255,.85)';
      f.forEach(function(p){ p.y+=p.s; p.x+=Math.sin((p.y+p.d*50)/40)*.4; nx(p); if(p.y>H){p.y=-5;p.x=Math.random()*W;} x.beginPath(); x.arc(p.x,p.y,p.r,0,7); x.fill(); });
      requestAnimationFrame(loop); })();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
