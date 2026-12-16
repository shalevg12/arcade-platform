/* BarberCommon Ads v2.2 — shared skippable in-game interstitials for Avi & Koko. */
(function (root) {
  'use strict';
  if (root.BarberCommonAds) return;

  const STORAGE_KEY = 'barberCommon:ads:v1';
  // Optional analytics bridge: core/analytics.js defines window.ArcadeStats. Never let it break a game.
  const stat = (type, extra) => { try { root.ArcadeStats && root.ArcadeStats.track(type, extra); } catch (e) { /* ignore */ } };
  const COPY = {
    title: 'אבי × קוקו',
    sub: 'המספרה היחידה שבה גם המודעה מספרת בדיחות',
    remove: '🎁 הסר פרסומות',
    gift: 'סתם, אי אפשר לבטל פרסומות 😅 אבל העיקר הבריאות והתסרוקת! ✂️',
    continue: 'ממשיכים לשחק!'
  };
  /* ART */
  const catalog=[{id:'racing',name:'גבאי רייסינג',title:'הפן המעופף',beats,draw:scene},flappy,runner,battle];
  const DEFAULTS = Object.freeze({ gameId: 'barberGame', deathsPerAd: 2, durationSeconds: 15, skipAfterSeconds: 5, minIntervalMs: 180000, playerId: null });
  const STYLE = `
.bc-ad-cover,.bc-ad-gift{
 position:fixed!important;inset:0!important;z-index:2147483000!important;display:grid;place-items:center;
 grid-template: minmax(0,1fr) / minmax(0,1fr);box-sizing:border-box;
 padding:max(9px,env(safe-area-inset-top)) max(9px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(9px,env(safe-area-inset-left));
 background:#081f3dda;color:#102944;direction:rtl;font:800 16px/1.2 Arial,system-ui,sans-serif;text-align:center;
}
.bc-ad-cover *,.bc-ad-gift *{box-sizing:border-box}
.bc-ad-panel,.bc-ad-gift-card{background:#fffdf2;border:3px solid #102944;box-shadow:0 5px #102944;border-radius:25px;padding:9px}
.bc-ad-panel{display:grid;width:min(100%,460px);height:min(100%,805px);grid-template-rows:auto minmax(0,1fr) auto;gap:8px;outline:none}
.bc-ad-head{display:flex;align-items:center;justify-content:space-between;padding:1px 8px;gap:5px}
.bc-ad-head strong{font:900 21px/1.2 Arial,sans-serif;color:#102944}
.bc-ad-head span{font-size:13px;border-radius:20px;background:#102944;color:white;padding:4px 11px}
.bc-ad-video{position:relative;overflow:hidden;border:3px solid #102944;border-radius:17px;background:linear-gradient(#57d4ff,#e2fbff)}
.bc-ad-video canvas{display:block;position:absolute;inset:0;width:100%;height:100%;background:none;pointer-events:none}
.bc-ad-caption{position:absolute;inset:5% 2% auto;display:flex;align-items:center;flex-direction:column;transform:rotate(-2deg)}
.bc-ad-caption b,.bc-ad-caption span{font:900 clamp(18px,5.4vw,26px)/1.18 Arial,sans-serif;border:3px solid #102944;border-radius:16px;padding:7px 11px;background:white;box-shadow:0 4px #102944;color:#102944}
.bc-ad-caption b{font-size:15px;background:#ffda4b;transform:rotate(4deg);margin-bottom:-3px;padding:3px 14px}
.bc-ad-caption span{padding-top:10px}
.bc-ad-actions{display:grid;grid-template-columns:1fr 1fr;gap:7px;padding:0 1px 4px}
.bc-ad-track,.bc-ad-countdown,.bc-ad-skip:last-child{grid-column:1/-1}
.bc-ad-track{height:7px;border-radius:12px;background:#d1e5ea;overflow:hidden}
.bc-ad-progress{height:100%;background:#148576;transition:width .16s linear}
.bc-ad-countdown{font:700 14px/1.3 Arial,sans-serif}
.bc-ad-cover button,.bc-ad-gift button{position:static;display:block;appearance:none;cursor:pointer;touch-action:manipulation;min-height:46px;padding:6px 3px;font:900 15px/1.2 Arial,sans-serif;border-radius:15px;border:2.5px solid #102944;color:#102944;box-shadow:0 4px #102944;background:#ffda4b}
.bc-ad-cover .bc-ad-skip,.bc-ad-gift button{background:#56ecc0}
.bc-ad-cover .bc-ad-skip:disabled{background:#d4e4ef;opacity:1;color:#415268;cursor:default}
.bc-ad-gift-card{max-width:370px;padding:18px}
.bc-ad-gift-card h2,.bc-ad-gift-card p{font:900 20px/1.3 Arial,sans-serif;color:#102944;margin:8px 0;background:none;transform:none}
.bc-ad-gift-card p{font-size:15px}
.bc-ad-gift button{width:100%}
@media(orientation:landscape) and (min-width:490px){
 .bc-ad-panel{width:min(100%,960px);height:min(100%,540px);grid-template-columns:min(29%,212px) minmax(0,1fr);grid-template-rows:1fr 2fr}
 .bc-ad-video{grid-area:1/2/3}
 .bc-ad-actions{grid-template-columns:1fr;align-content:center;gap:10px}
 .bc-ad-head{flex-direction:column;justify-content:center}
 .bc-ad-caption{top:3%}
 .bc-ad-caption span{font-size:clamp(16px,5.4vh,25px);padding-block:6px}
 .bc-ad-caption b{font-size:13px}
}
  `;
  let styleInjected=false;
  let currentOverlay=null;
  const defaultState=()=>({deaths:{}, lastShown:{}, views:{},next:0,jokeSeen:false});
  let memory=defaultState();
  function load() {
    try { const parsed=JSON.parse(localStorage.getItem(STORAGE_KEY));
      if(parsed && typeof parsed==='object')return {deaths:parsed.deaths||{},lastShown:parsed.lastShown||{},views:parsed.views||{},next:Number.isSafeInteger(parsed.next)&&parsed.next>=0?parsed.next:0,jokeSeen:parsed.jokeSeen===true};
    }catch(e){return memory}
    return defaultState();
  }
  function save(state) { memory=state; try { localStorage.setItem(STORAGE_KEY,JSON.stringify(state)); } catch(e) {} }
  function insertStyle(){ if(styleInjected)return;let st=document.createElement('style');st.id='bc-ad-style';st.textContent=STYLE;document.head.appendChild(st);styleInjected=true;}
  function normalizePlayer(v){const s=String(v===undefined||v===null?'guest':v).trim();return s.length?s.slice(0,120):'guest';}
  function makeNode(cls, html){const el=document.createElement('div');el.className=cls;el.innerHTML=html;document.body.appendChild(el);return el;}
  function showJoke(){
    insertStyle();
    {const st=load();st.jokeSeen=true;save(st);}
    const el=makeNode('bc-ad-gift',`<div class="bc-ad-gift-card" role="dialog" aria-modal="true" aria-label="הבדיחה על הסרת פרסומות"><div class="bc-ad-gift-emoji">😂✂️</div><h2>${COPY.gift}</h2><p>הפרסומות נשארות, אבל אפשר לדלג עליהן. יאללה חוזרים לשחק!</p><button type="button">${COPY.continue}</button></div>`);
    const button=el.querySelector('button');const close=()=>{el.remove();document.removeEventListener('keydown',keyClose)};
    const keyClose=e=>{if(e.key==='Escape')close()};button.addEventListener('click',close);document.addEventListener('keydown',keyClose);
    button.focus();
    return true;
  }
  function showInterstitial(options){
    if(currentOverlay)return currentOverlay.promise;
    insertStyle();
    const totalMs=Math.max(5,Number(options.durationSeconds)||15)*1000;
    const requestedSkip=Number(options.skipAfterSeconds);
    const skipMs=Math.min(totalMs,Math.max(0,Number.isFinite(requestedSkip)?requestedSkip:5)*1000);
    let resolveResult;
    const promise=new Promise(resolve=>{resolveResult=resolve;});
    const html=`<div class="bc-ad-panel" role="dialog" aria-modal="true" aria-label="פרסומת אבי וקוקו"><div class="bc-ad-head"><strong>מספרת גבאי</strong><span>פרסומת</span></div><div class="bc-ad-video"><canvas aria-hidden="true"></canvas><div class="bc-ad-caption"><b>אבי × קוקו</b><span>העיקר הבריאות והתסרוקת!</span></div></div><div class="bc-ad-actions"><div class="bc-ad-track"><div class="bc-ad-progress"></div></div><div class="bc-ad-countdown" aria-live="off"></div><button class="bc-ad-skip" type="button" disabled>דלג על המודעה</button>${load().jokeSeen?'':`<button class="bc-ad-remove" type="button">${COPY.remove}</button>`}</div></div>`;
    const el=makeNode('bc-ad-cover',html);

    const progress=el.querySelector('.bc-ad-progress'),skip=el.querySelector('.bc-ad-skip'),label=el.querySelector('.bc-ad-countdown'),remove=el.querySelector('.bc-ad-remove');
    let finished=false;const started=Date.now();let intervalId;
    let stopFilm=()=>{};
    const close=reason=>{if(finished)return;finished=true;stat(reason==='skipped'?'ad_skip':'ad_end',{spot:options.spot&&options.spot.id,ms:Date.now()-started});clearInterval(intervalId);stopFilm();el.remove();currentOverlay=null;document.removeEventListener('keydown',onEscape);resolveResult({shown:true,reason});};
    const onEscape=e=>{if(e.key==='Escape'&&!skip.disabled)close('skipped')};
    function tick(){const elapsed=Date.now()-started;const leftSkip=Math.max(0,Math.ceil((skipMs-elapsed)/1000));const leftTotal=Math.max(0,Math.ceil((totalMs-elapsed)/1000));progress.style.width=(Math.min(1,elapsed/totalMs)*100)+'%';skip.disabled=elapsed<skipMs;label.textContent=elapsed<skipMs?'ניתן לדלג בעוד '+leftSkip+' שניות':'הפרסומת תסתיים בעוד '+leftTotal+' שניות';skip.textContent=elapsed<skipMs?'דלג בעוד '+leftSkip+' שניות':'דלג על המודעה ✕';if(elapsed>=totalMs)close('completed');}
    skip.addEventListener('click',()=>{if(!skip.disabled)close('skipped')});
    remove?.addEventListener('click',()=>{stat('remove_ads_click');remove.remove();showJoke();});
    document.addEventListener('keydown',onEscape);
    stat('ad_view',{spot:options.spot&&options.spot.id});
    currentOverlay={promise,close};tick();intervalId=setInterval(tick,160);
    // Keep timing and controls independent of canvas or image availability.
    try { stopFilm=project(el,started,totalMs,options.spot); } catch { /* retain text fallback */ }
    return promise;
  }
  function create(userConfig){
    const options={...DEFAULTS,...userConfig};
    const gameId=String(options.gameId||'barberGame').slice(0,60);
    const playerKey=()=>{let p=options.playerId;try{if(typeof p==='function')p=p();}catch(e){p='guest';}return normalizePlayer(p);};
    const isAdFree=()=>false;
    const removeAds=()=>{stat('remove_ads_click');return showJoke();};
    function recordGameOver(){
      if(currentOverlay)return currentOverlay.promise;
      const key=playerKey();const state=load();
      const id=gameId+'::'+key;
      state.deaths[id]=(Number(state.deaths[id])||0)+1;
      const interval=Math.max(1,Math.floor(Number(options.deathsPerAd)||2));
      const due=state.deaths[id]%interval===0;
      const lastAny=Math.max(0,...Object.values(state.lastShown).map(v=>Number(v)||0));
      const enoughTime=Date.now()-lastAny>=Math.max(0,Number(options.minIntervalMs)||0);
      if(due&&enoughTime){
        state.lastShown[id]=Date.now();
        const viewNumber=(Number(state.views[key])||0)+1;
        state.views[key]=viewNumber;
        // One cursor per browser origin, independent of the game and player key.
        const spot=catalog[state.next%catalog.length];
        state.next=(state.next+1)%catalog.length;
        save(state);
        const skipAfterSeconds=viewNumber===1?5:viewNumber===2?3:0;
        return showInterstitial({...options,spot,playerKey:key,skipAfterSeconds});
      }
      save(state);return Promise.resolve({shown:false,reason:'not-due',deaths:state.deaths[id]});
    }
    return {recordGameOver,removeAds,isAdFree,getDeaths:()=>load().deaths[gameId+'::'+playerKey()]||0,getAdViews:()=>load().views[playerKey()]||0,playerId:playerKey};
  }
  // Opt-in screening page only. Never mutate the production loss or view counters.
  if(document.currentScript?.hasAttribute('data-screening')){
    root.screening={
      list:catalog.map(({name,title})=>({name,title})),
      play(index){
        currentOverlay?.close('switched');
        return showInterstitial({spot:catalog[index],durationSeconds:15,skipAfterSeconds:0});
      }
    };
  }
  root.BarberCommonAds=Object.freeze({create,version:'2.2.0'});
})(window);