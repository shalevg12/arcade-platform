import {GAS,BRAKE} from './vehicle.js';

export function pedals(buttons,onStart,onPause,onSound) {
  const held=new Map();
  const api={
    get mask(){let n=0; for(const key of held.values()) n|=key;return n},
    clear(){held.clear();sync()}
  };
  function sync(){
    for(const [i,el] of buttons.entries()){
      el.setAttribute('aria-pressed',String(!!(api.mask & (i?GAS:BRAKE))));
    }
  }
  function press(id,bit){
    if(onStart(bit)===false) return;
    held.set(id,bit);
    sync();
  }
  function release(id){if(held.delete(id))sync()}
  buttons.forEach((el,i)=>{
    el.onpointerdown=e=>{
      if(e.button!==0)return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      press(e.pointerId,i?GAS:BRAKE);
    };
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>release(e.pointerId);
    el.oncontextmenu=e=>e.preventDefault();
  });
  const keys={ArrowLeft:BRAKE,KeyA:BRAKE,ArrowRight:GAS,KeyD:GAS};
  addEventListener('keydown',e=>{
    if(e.metaKey||e.altKey||e.ctrlKey||e.repeat)return;
    if(keys[e.code]){e.preventDefault();press(e.code,keys[e.code])}
    if(e.code==='KeyM')onSound();
    if(e.code==='Space' && onPause())e.preventDefault();
  });
  addEventListener('keyup',e=>release(e.code));
  return api;
}
