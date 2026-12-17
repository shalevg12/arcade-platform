import {DT,GAS} from './vehicle.js';
import {run,advance,pickups,load,save} from './run.js';
import {clock} from './loop.js';
import {pedals} from './input.js';
import {sound} from './audio.js';
import {World,pose} from './world.js';
import {loadArt,portrait} from './art.js';

const $=s=>document.querySelector(s);
const buttons=[...document.querySelectorAll('.driver')];
const prefs=load(), audio=sound(prefs.sound);
{const h=window.ArcadeHero?.get();if(h)prefs.driver=h==='koko'?1:0;
 if(window.ArcadeHero?.picked){const t=document.querySelector('.menu .brand h1');if(t)t.textContent=(prefs.driver?'קוקו':'אבי')+' לוקח את הכיסא לסיבוב!';}}
const world=new World($('#scene'));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const names=['אבי','קוקו'];
let state='loading',raf=0,last=0,r,prev,finishAt=0,quipUntil=0,nextQuip=0,ads;
const sim=clock(()=>{
  prev=pose(r.b);
  advance(r,keys.mask,effect);
  if(r.reason){end();return false}
});
function persist(){
  $('#storage').hidden=save(prefs);
}
function showSound(){
  for(const el of document.querySelectorAll('.sound')){
    el.setAttribute('aria-pressed',String(prefs.sound));
    el.innerHTML='<svg viewBox="0 0 30 30" aria-hidden="true"><path fill="currentColor" d="M2 10h6l7-7v24l-7-7H2Z"/><path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" d="'+(prefs.sound?'M19 10q6 5 0 10M23 5q11 10 0 20':'M19 10l9 10m0-10-9 10')+'"/></svg>';
  }
}
function toggleSound(){
  prefs.sound=!prefs.sound;audio.set(prefs.sound);showSound();persist();audio.play('coin');
}
function renderMenu(t){
  buttons.forEach((el,k)=>{
    if(!el.disabled)portrait(el.querySelector('canvas'),k,t,k===prefs.driver,reduced.matches);
  });
}
function choose(k){
  prefs.driver=k;window.ArcadeHero?.set(k?'koko':'avi');
  buttons.forEach((el,i)=>{
    el.setAttribute('aria-pressed',String(i===k));
    el.querySelector('b').textContent=prefs.best[i]?'שיא '+prefs.best[i]+' מ׳':'סיבוב ראשון';
  });
  renderMenu(0);
}
function menu(){
  state='garage';$('#garage').hidden=false;$('#results').hidden=true;
  $('#track').hidden=true;
  choose(prefs.driver);
  let start=performance.now(),paint=0;
  function welcome(ms){
    if(state!=='garage')return;
    if(ms-paint>=34){renderMenu((ms-start)*.001);paint=ms}
    if(ms-start<1400&&!reduced.matches)raf=requestAnimationFrame(welcome);
  }
  welcome(start);
}
function size(){
  world.resize(innerWidth,innerHeight);
  if(r&&!$('#track').hidden)paint(1,0);
}
function place(text,el){
  if(el.textContent!==text)el.textContent=text;
}
function updateHud(){
  place(r.distance+' m',$('#distance'));
  place(String(r.coins),$('#coins b'));
  const fuel=Math.ceil(r.fuel);
  if($('#tank b').textContent!==fuel+'%'||!r.ticks){
    place(fuel+'%',$('#tank b'));
    $('#tank i').style.transform='scaleX('+fuel/100+')';
    $('#tank').classList.toggle('low',fuel<=25);
  }
  $('#quip').hidden=r.ticks>=quipUntil;
  $('#hint').hidden=r.ticks>480 || (r.ticks>0&&r.ticks<135);
  if(!$('#hint').hidden)place(!r.ticks?'מחזיקים גז כדי לצאת לדרך':'באוויר גז מרים אף · ברקס מוריד',$('#hint'));
}
function paint(alpha,dt,endPhase=0){
  world.draw(r,prefs.driver,prev,alpha,r.ticks*DT,dt,reduced.matches,endPhase);
  updateHud();
}
function start(){
  window.ArcadeStats?.track('game_start');window.ArcadeBoard?.hide();
  cancelAnimationFrame(raf);
  keys.clear();audio.unlock();audio.play('start');
  state='ready';r=run(prefs.best[prefs.driver]);prev=pose(r.b);
  pickups(r);world.particles.length=0;world.hit=0;
  quipUntil=0;nextQuip=630;
  $('#garage').hidden=$('#results').hidden=true;
  $('#track').hidden=false;$('#track').inert=false;
  $('#storage').hidden=true;size();
}
function begin(bit){
  if(state!=='ready'&&state!=='driving')return false;
  if(state==='ready' && bit===GAS){
    state='driving';audio.unlock();last=performance.now();sim.reset();
    sim.advance(last);raf=requestAnimationFrame(frame);
  }
}
const keys=pedals([$('#brake'),$('#gas')],begin,()=>{
  if(state==='paused')resume();
  else if(state==='driving'||state==='ready')pause();
  else return false;
  return true;
},toggleSound);
function pause(){
  if(!['driving','ready'].includes(state))return;
  state='paused';cancelAnimationFrame(raf);keys.clear();audio.stop();
  $('#track').inert=true;$('#stopped').hidden=false;
  $('#stopped strong').textContent=r.distance+' m';
  portrait($('#stopped canvas'),prefs.driver,0,false,true);
  $('#resume').focus({preventScroll:true});
}
function resume(){
  keys.clear();audio.unlock();$('#stopped').hidden=true;$('#track').inert=false;
  state='ready'; $('#pause').focus({preventScroll:true});
  if(r.ticks)begin(GAS);
}
function pop(el){
  el.classList.remove('pop'); void el.offsetWidth;el.classList.add('pop');
}
const lines={
  jump:['רגע, מי הזמין טיסה?!','רגע, הפן נשאר מאחור!'],
  climb:['מי העלה את הכיסא ככה?!','גם העלייה צריכה דירוג!'],
  hills:['עד לפה באים בשביל תספורת?!','יש פה שקע לפן?'],
  best:['השיא בכיס, השיער ברוח!','קוקו, נכנסת לספר השיאים!'],
  low:['נגמר השמפו במנוע!','לתדלק את הפן!']
};
function effect(key,val){
  const {b,ticks}=r;
  if(key!=='land'||val>1)audio.play(key);
  if(key==='land' && val>1){
    world.hit=Math.min(1,val/5);
    if(val>3)audio.play('spring');
    world.burst(b.x,b.y-1,Math.ceil(world.hit*10),'dust');
  }
  if(key==='coin'||key==='fuel'){
    world.burst(val.x,val.y,4,'star');
    pop($(key==='coin'?'#coins':'#tank'));
  }
  if(key==='roll')world.burst(b.x,b.y,16,'star');
  if(key==='best')pop($('#distance'));
  if(lines[key] && (ticks>nextQuip||key==='best'||key==='low')){
    nextQuip=ticks+1440;quipUntil=ticks+173;
    $('#quip').textContent=lines[key][prefs.driver];
  }
}
function frame(now){
  const dt=Math.min(.06,Math.max(0,(now-last)/1000));last=now;
  if(state==='driving'){
    const alpha=sim.advance(now);
    if(state==='driving'){
      paint(alpha,dt);audio.motor(r.b,keys.mask,prefs.driver);
    }
  }
  if(state==='ending'){
    const phase=Math.max(0,(now-finishAt)/(reduced.matches?120:510));
    if(phase>=1){result();return}
    paint(1,dt,phase);
  }
  if(state==='driving'||state==='ending')raf=requestAnimationFrame(frame);
}
function end(){
  state='ending';finishAt=performance.now();keys.clear();audio.stop(false);
  if(r.distance>r.record){prefs.best[prefs.driver]=r.distance;persist()}
}
async function result(){
  if(state!=='ending')return;
  state='result';$('#track').hidden=true;$('#results').hidden=false;
  const k=prefs.driver, pb=r.distance>r.record;
  $('.prize').classList.toggle('record',pb);
  portrait($('.prize canvas'),k,.3,true,reduced.matches);
  $('.prize h2').textContent=pb?'שיא אישי חדש!':'איזה סיבוב!';
  $('.prize h3').textContent=pb?'אתה בטוח שבאת להסתפר?!':
    r.reason==='empty'?(k?'מי שכח לתדלק את הפן?!':'שמפו זה לא דלק!'):
    (k?'הפן בסדר?!':'זה כיסא מספרה, לא פורמולה 1!');
  $('.receipt h4').textContent='הקבלה של '+names[k];
  $('.receipt strong').textContent=r.distance+' m';
  $('#record').textContent='שיא אישי '+prefs.best[k]+' מ׳';
  $('#earned').textContent=r.coins+' מטבעות';
  $('#jump').textContent='קפיצה של '+Math.round(r.longest)+' מ׳';
  $('#why').textContent=r.reason==='empty'?'נגמר הדלק':'הכיסא התהפך';
  if(pb&&!r.record)audio.play('best');
  window.ArcadeStats?.track('game_over');
  window.ArcadeBoard?.over({game:'racing',score:r.distance,hero:k?'koko':'avi',into:$('.again')});
  try{
    ads??=window.BarberCommonAds?.create({gameId:'gabayRacing',playerId:()=> 'guest',deathsPerAd:2,durationSeconds:15});
    await ads?.recordGameOver();
  }catch{/* Optional external script. Never block a restart. */}
  if(state==='result'&&!$('#game').inert)$('#replay').focus({preventScroll:true});
}
const adSelector='.bc-ad-cover,.bc-ad-gift';
new MutationObserver(()=>{
  const layers=[...document.querySelectorAll(adSelector)];
  const top=layers.at(-1);
  if(top){
    keys.clear();audio.stop();$('#game').inert=true;
    for(const layer of layers)layer.inert=layer!==top;
    const target=top.querySelector('[role=dialog]')||top;
    target.tabIndex=-1;target.focus({preventScroll:true});
  }else if($('#game').inert){
    $('#game').inert=false;$('#replay').focus({preventScroll:true});
  }
}).observe(document.body,{childList:true});
function interrupt(){
  keys.clear();pause();audio.stop();
}
addEventListener('blur',interrupt);
addEventListener('pagehide',interrupt);
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()});
let landscape=innerWidth>innerHeight;
addEventListener('resize',()=>{
  if(landscape!==(innerWidth>innerHeight)){landscape=!landscape;pause()}
  size();
});
buttons.forEach((el,i)=>el.onclick=()=>{choose(i);persist();audio.unlock();audio.play('coin')});
for(const el of document.querySelectorAll('.sound'))el.onclick=toggleSound;
$('#start').onclick=$('#replay').onclick=start;
$('#switch').onclick=menu;
$('#pause').onclick=pause;$('#resume').onclick=resume;
$('#retry').onclick=()=>location.reload();
showSound();
loadArt().then(ok=>{
  if(!ok.some(Boolean))throw Error('missing faces');
  buttons.forEach((el,i)=>el.disabled=!ok[i]);
  if(!ok[prefs.driver])prefs.driver=1-prefs.driver;
  $('#start').disabled=false;
  $('#status').textContent=ok.every(Boolean)?'גז לנסיעה · ברקס להאטה':'נהג אחד לא נטען';
  $('#retry').hidden=ok.every(Boolean);
  menu();
}).catch(()=>{
  $('#status').textContent='הכיסאות לא נטענו. ננסה שוב?';
  $('#start').hidden=true;$('#retry').hidden=false;
});
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
}
