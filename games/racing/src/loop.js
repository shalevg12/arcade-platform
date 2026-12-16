import {DT} from './vehicle.js';

// Limit catch-up on slow frames. Reset after pause, never consume hidden time.
export function clock(step) {
  let last, bank=0;
  return {
    reset(){last=undefined;bank=0},
    advance(now){
      bank+=Math.min(DT*8,Math.max(0,(now-(last??now))/1000));
      last=now;
      while(bank>=DT-1e-10){
        bank-=DT;
        if(step()===false){bank=0;break}
      }
      return Math.max(0,bank/DT);
    }
  };
}
