const runner={
 id:'runner',name:'טמפל מספרה',title:'מרדף אחרי התור',
 beats:[[0,'קוקו','קראו למספר 42!'],[2.2,'אבי','זה אני! חכו לי!'],
 [4.5,'קוקו','אבי, למה אתה רץ?!'],[7.1,'אבי','שלא ייקחו לי את התור!'],
 [10,'קוקו','אבל אתה הספר…'],[12.4,'אבי','אז מי מספר אותי?!']],
 draw(c,w,h,t,still){
  stage(c,w,h,['#0a3e66','#49d9c5','#fff4bb'],(W,H)=>{
    const q=still?0:t,stop=ease((t-9.7)/.6),speed=Math.min(q,10)*2.1;
    const horizon=H*.42;
    for(let i=-4;i<=4;i++)part(c,'station',i*185,horizon-269);
    for(let i=0;i<12;i++){
      const p=(i+speed%1)/12;
      const y=horizon+H*.58*p*p;
      c.fillStyle=(i+Math.floor(speed))%2?'#49acb4':'#5dcad3';c.fillRect(-W/2,y,W,H-y);
    }
    for(let j=-7;j<=7;j++)line(c,'#fff6c9',5,0,horizon,j*W*.48,H);
    for(let i=0;i<4;i++){
      const z=((speed*.29+i/4)%1)**2;
      for(const d of [-1,1])part(c,'chair',d*(65+z*W*.78),horizon+z*H*.57,.32+z*2.3);
    }
    const zoom=1+stop*.16;
    for(const k of [1,0]){
      const wave=sin(13*q+k*2)*(1-stop),jump=k?0:Math.max(0,1-((t-6)/.49)**2);
      const x=(k?1:-1)*(88+sin(q*3)*7),y=H*.64+28+Math.abs(wave)*10-jump*76-k*42*(1-stop);
      disc(c,x,H*.64+97,31,'#10294444');
      actor(c,k,x,y,(k?.79:.9)*zoom,q,{run:wave,tilt:wave*.1,reach:stop*.35});
    }
    c.save();c.translate(Math.min(45,H*.022)*sin(q*3)*(1-stop),H*.36-9);c.scale(.69,.69);c.rotate(.14*sin(q*8));
    c.beginPath();c.roundRect(-49,-34,98,68,11);c.fillStyle='#fffdf1';c.fill();c.lineWidth=4;c.strokeStyle=INK;c.stroke();
    line(c,'#ff6262',6,-39,-23,39,-23);
    c.fillStyle=INK;c.textAlign='center';c.font='900 42px Arial';c.fillText('42',0,21);c.restore();
    if(H>530)tag(c,'טמפל מספרה',H-66,'#fff7dc');
  });
 }
};
