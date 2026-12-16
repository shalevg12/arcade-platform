// No audio files. A quiet two-oscillator motor plus short pitch envelopes.
const notes={
  coin:[[0,932,1480,.085,'sine'],[.075,1470,1865,.1,'sine']],
  fuel:[[0,230,530,.13],[.115,490,990,.18]],
  roll:[[0,174,50,.25,'sawtooth'],[.1,770,95,.39]],
  land:[[0,125,43,.12]],spring:[[.04,324,139,.15]],
  jump:[[0,320,790,.26,'sine']],brake:[[0,330,89,.14,'sawtooth']],
  empty:[[0,150,56,.2],[.2,115,38,.2]],low:[[0,420,420,.09],[.16,420,420,.09]],
  best:[[0,523,523,.1],[.08,659,659,.12],[.17,784,784,.1],[.27,1047,1047,.24]],
  start:[[0,294,460,.11],[.1,587,780,.13]]
};
export function sound(enabled){
  let ctx,out,engine,gain,lastBrake=0;
  function unlock(){
    if(!enabled)return;
    try{
      if(!ctx){
        ctx=new AudioContext();
        out=ctx.createGain();out.connect(ctx.destination);
        gain=ctx.createGain();gain.gain.value=0;gain.connect(out);
        engine=ctx.createOscillator();engine.type='triangle';engine.connect(gain);engine.start();
      }
      if(ctx.state!=='running')ctx.resume().catch(()=>{});
      out.gain.setTargetAtTime(.44,ctx.currentTime,.02);
    }catch{ctx=null}
  }
  function play(key){
    if(!ctx||!enabled)return;
    for(const [delay,f,end,duration,type] of notes[key]||[]){
      const o=ctx.createOscillator(), g=ctx.createGain(),t=ctx.currentTime+delay;
      o.type=type||'triangle';o.frequency.setValueAtTime(f,t);
      o.frequency.exponentialRampToValueAtTime(end,t+duration);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(type==='sawtooth'?.055:.18,t+.01);
      g.gain.exponentialRampToValueAtTime(.0001,t+duration);
      o.connect(g);g.connect(out);o.start(t);o.stop(t+duration+.01);
    }
  }
  function motor(b,mask,k){
    if(!ctx||!enabled)return;
    const t=ctx.currentTime;
    engine.frequency.setTargetAtTime((k?63:44)+Math.abs(b.wheels[0].omega)*3+(mask===1?17:0),t,.06);
    gain.gain.setTargetAtTime(mask===1?.132:.045,t,.04);
    if((mask&2)&&Math.abs(b.vx)>2&&t-lastBrake>.75){play('brake');lastBrake=t}
  }
  function stop(all=true){
    if(!ctx)return;
    gain.gain.setTargetAtTime(0,ctx.currentTime,.012);
    if(all)out.gain.setTargetAtTime(0,ctx.currentTime,.01);
  }
  return {play,motor,unlock,stop,set(value){enabled=value;if(value)unlock();else stop()}};
}
