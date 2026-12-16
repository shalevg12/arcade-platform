import {DT,drive,vehicle,GAS} from './vehicle.js';
import {height,SEED} from './terrain.js';
export const RULES='chair-1';
export const KEY='gabayRacing:v1';
const defaults=()=>({driver:0,sound:true,best:[0,0]});
export function load(){
  try{
    const v=JSON.parse(localStorage.getItem(KEY));
    const p=defaults();
    if(v?.driver===1)p.driver=1;
    p.sound=v?.sound!==false;
    if(v?.rules===RULES)p.best=p.best.map((_,k)=>Number.isSafeInteger(v.best?.[k])?Math.max(0,v.best[k]):0);
    return p;
  }catch{return defaults()}
}
export function save(p){
  try{localStorage.setItem(KEY,JSON.stringify({...p,rules:RULES}));return true}catch{return false}
}
export function run(record=0){
  return {b:vehicle(),ticks:0,mask:0,record,distance:0,coins:0,fuel:100,reason:'',
    air:0,ground:0,landing:0,longest:0,time:0,landings:0,trace:[],seed:SEED,rules:RULES,
    items:[],taken:new Set(),chunk:-1};
}
// Only the current and adjacent sections are drawable. Pickup IDs survive backtracking.
export function pickups(r){
  const section=Math.floor(r.b.x/60);
  if(r.chunk===section)return;
  r.chunk=section; r.items=[];
  function put(type,x,dy){
    if(!r.taken.has(x)) r.items.push({type,x,y:height(x)+dy});
  }
  for(let j=Math.max(section-1,0);j<=section+1;j++){
    const start=60*j;
    put('fuel',start+60,1.16);
    const lip=[26,24,34,35,24][j]??(height(start+34)>1?37:25);
    for(const offset of [4,lip,47]){
      for(let i=0;i<4;i++){
        put('coin',start+offset+1.65*i,1.06+(offset===lip?(.5+Math.sin(.88*i))*(j===0?.52:1.2):0));
      }
    }
  }
}
export function advance(r,mask,emit=()=>{}){
  if(r.reason || (!r.ticks && !(mask&GAS)))return;
  if(mask!==r.mask)r.trace.push([r.ticks,mask]);
  r.mask=mask;r.ticks++;
  const b=r.b, x=b.x,y=b.y, old=r.distance;
  drive(b,mask);
  r.distance=Math.max(old,Math.floor(b.x));
  if(old<=r.record && r.record>0 && r.distance>r.record) emit('best');
  if(old<300 && r.distance>=300)emit('hills');
  if(b.a>.32&&b.contacts)emit('climb');
  if(!b.contacts){
    if(!r.air)r.takeoff=x;
    r.ground=0;r.air++;
    if(r.air===45)emit('jump');
  }else if(r.air){
    if(!r.ground) {
      r.touch=b.x;
      if(r.air>10)emit('land',b.impact);
    }
    if(++r.ground>=12) {
      if(r.air>=18 && Math.cos(b.a)>.65){
        r.landings++;
        r.longest=Math.max(r.longest,r.touch-r.takeoff);
        r.time=Math.max(r.time,r.air*DT);
      }
      r.air=0;r.ground=0;
    }
  }
  const before=r.fuel;
  r.fuel-=DT*(1.5+(mask===GAS?2.5:0));
  pickups(r);
  for(let i=r.items.length-1;i>=0;i--){
    const p=r.items[i];
    if(Math.abs(p.x-b.x)>1.35)continue;
    const dx=b.x-x,dy=b.y-y;
    const t=Math.max(0,Math.min(1,((p.x-x)*dx+(p.y-y)*dy)/(dx*dx+dy*dy||1)));
    if(Math.hypot(p.x-x-dx*t,p.y-y-dy*t)>(p.type==='fuel'?1.3:1.08))continue;
    if(p.type==='fuel')r.fuel=Math.min(100,r.fuel+48);else r.coins++;
    r.taken.add(p.x);r.items.splice(i,1);emit(p.type,p);
  }
  if(before>25 && r.fuel<=25)emit('low');
  if(b.crash||r.fuel<=1e-8){
    r.fuel=Math.max(0,r.fuel);
    r.reason=b.crash?'roll':'empty';
    emit(r.reason);
  }
}
