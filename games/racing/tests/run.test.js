import assert from 'node:assert/strict';
import test from 'node:test';
import {run,advance,load,save,KEY,pickups} from '../src/run.js';
import {GAS,BRAKE} from '../src/vehicle.js';

test('fuel waits for gas, drains under power and ends once',()=>{
 const r=run();
 for(let i=0;i<500;i++)advance(r,0);
 assert.equal(r.fuel,100);
 for(let i=0;i<120;i++)advance(r,GAS);
 assert.ok(Math.abs(r.fuel-96)<1e-8);
 let ends=0;
 for(let i=0;i<10000;i++)advance(r,BRAKE,k=>{if(k==='empty')ends++});
 assert.equal(ends,1);assert.equal(r.reason,'empty');
});
test('last-tick fuel precedes ending, bottles and coins never respawn',()=>{
 const r=run();pickups(r); r.b.x=60;r.fuel=.01;
 advance(r,GAS);assert.ok(!r.reason && r.fuel>47 && r.fuel<48);
 r.b.x=4;advance(r,GAS);assert.equal(r.coins,1);
 r.b.x=122;pickups(r);r.b.x=4;advance(r,GAS);
 assert.equal(r.coins,1);assert.ok(r.items.every(p=>p.x!==60));
});
test('furthest position wins despite rolling back, jump and record events once',()=>{
 const r=run(10);let pb=0;
 for(let i=0;i<6000;i++)advance(r,GAS,k=>{if(k==='best')pb++});
 assert.equal(pb,1);assert.equal(r.reason,'roll');
 assert.equal(r.distance,173);assert.equal(r.coins,36);
 assert.ok(r.landings>=4 && r.time>.7 && r.longest>7);
 const b=run();b.b.x=60;advance(b,GAS);b.b.x=2;advance(b,0);
 assert.equal(b.distance,60);
});
test('recorded input edges reproduce an identical course, fuel and terminal pose',()=>{
 const r=run();
 for(let i=0;i<5500;i++){
   const a=r.b.a+.1*r.b.w;
   advance(r,r.b.contacts?GAS:a>.05?BRAKE:a<-.25?GAS:0);
 }
 assert.ok(r.distance>300 && r.fuel>0);
 const replay=run();let mask=0;
 const inputs=new Map(r.trace);
 for(let i=0;i<r.ticks;i++){mask=inputs.get(i)??mask;advance(replay,mask)}
 assert.deepEqual(replay,r);
});
test('driver, sound and versioned records round trip, denial is harmless',()=>{
 const map=new Map([['flappyBarberV1','untouched']]);
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)
 }});
 const p=load();p.driver=1;p.sound=false;p.best[1]=58;save(p);
 assert.deepEqual(load(),p);
 map.set(KEY,'{');assert.deepEqual(load().best,[0,0]);
 assert.equal(map.get('flappyBarberV1'),'untouched');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('denied')}});
 assert.ok(!save(p));assert.equal(load().driver,0);
 delete globalThis.localStorage;
});
