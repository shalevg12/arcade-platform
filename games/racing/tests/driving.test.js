import test from 'node:test';
import assert from 'node:assert/strict';
import {vehicle,drive,GAS,BRAKE} from '../src/vehicle.js';
import {height,grade} from '../src/terrain.js';
import {clock} from '../src/loop.js';

const flat=()=>0;
function steps(b,ticks,input,ground=flat){
  for(let i=0;i<ticks&&!b.crash;i++) drive(b,input,ground);
  return b;
}
test('torque, coasting, simultaneous brake priority and no reversing',()=>{
  const b=steps(vehicle(),240,GAS);
  assert.ok(b.vx>6 && b.wheels.every(w=>w.spin>10));
  const coasting=steps(structuredClone(b),120,0);
  const braking=steps(structuredClone(b),120,BRAKE);
  assert.ok(b.vx>coasting.vx && coasting.vx>braking.vx);
  assert.deepEqual(braking,steps(b,120,BRAKE|GAS));
  assert.ok(Math.abs(steps(b,240,BRAKE).vx)<.01);
});
test('drop compresses springs, rebounds, rests without road penetration',()=>{
  const b=vehicle(); b.y+=1.8;
  let peak=0,min=10;
  for(let i=0;i<480;i++){
    drive(b,0,flat);
    peak=Math.max(peak,b.wheels[0].travel);min=Math.min(min,b.y);
  }
  assert.ok(peak>.24 && min>.68 && Math.abs(b.y-1)<.005 && Math.abs(b.vy)<.005);
});
test('air controls change pitch without thrust, pressing both cancels torque',()=>{
  const fly=mask=>steps({...vehicle(),y:8},60,mask);
  assert.ok(fly(GAS).a>0 && fly(BRAKE).a<0);
  assert.equal(fly(3).a,0); assert.equal(fly(GAS).vx,0);
  assert.equal(fly(0).vy,fly(GAS).vy);
});
test('inverted guard contact ends a run, free rotation does not',()=>{
  const b=steps({...vehicle(),a:Math.PI,y:8},36,0);
  assert.ok(!b.crash);
  assert.ok(steps(b,240,0).crash);
});
test('seeded smooth joins and slope bounds',()=>{
  for(let x=7;x<5000;x+=60){
    assert.ok(Math.abs(grade(x))<.01);
    assert.equal(height(x),0);
    for(let k=0;k<60;k+=.1) assert.ok(Math.abs(grade(x+k))<.68);
  }
});
test('early jumps are forgiving, later jumps reward balance',()=>{
  const full=steps(vehicle(),4800,GAS,height);
  assert.ok(full.crash && full.x>120 && full.x<280);
  const b=vehicle();
  let air=0,max=0;
  for(let i=0;i<120*80&&!b.crash;i++){
    const attitude=b.a+b.w*.1;
    drive(b,b.contacts?GAS:attitude>.05?BRAKE:attitude<-.25?GAS:0);
    air=b.contacts?0:air+1;max=Math.max(air,max);
    assert.ok(b.y-height(b.x)>.53);
  }
  assert.ok(max>90 && b.x>600 && !b.crash);
});
test('fixed steps across frame rates and suspended clocks',()=>{
  for(const fps of [30,60,120]){
    let steps=0;const sim=clock(()=>steps++);
    for(let i=0;i<=fps;i++)sim.advance(i*1000/fps);
    assert.equal(steps,120);sim.reset();sim.advance(99000);
    assert.equal(steps,120);
  }
});
