const flappy={
 id:'flappy',name:'ציפור מספרה',title:'הפוני ברח',
 beats:[[0,'אבי','קוקו, ראית את הפוני שלי?'],[2.4,'קוקו','הוא טס דרומה!'],
 [4.6,'אבי','אחריו! בלי לגעת בעמודים!'],[7.2,'קוקו','ימינה! לא, ימינה שלי!'],
 [10,'אבי','תפסתי! רגע… איפה הוא?'],[12.5,'קוקו','ענן עם פוני. עכשיו ראיתי הכול.']],
 draw(c,w,h,t,still){
  stage(c,w,h,['#40cafa','#a3f3ff','#fff5b0'],(W,H)=>{
    const q=still?0:t, final=ease((t-10)/1.7), scroll=still?0:Math.min(t,10.4)*188;
    const mid=H*.59;
    disc(c,113,H*.32,65,'#fff29b');rays(c,H*.33,q*.02);
    for(let i=-3;i<=3;i++)part(c,'cloud',i*236-scroll*.21%236,H*.33+sin(i)*64,.85);
    for(let i=-2;i<=2;i++)part(c,'house',i*672-scroll*.46%672,H+86);
    if(t<11)for(let i=-3;i<=3;i++){
      const x=i*332-scroll%332, gap=mid+32*sin(i+Math.floor(scroll/332));
      for(const d of [-1,1]){
        const y=gap+d*136;
        line(c,INK,38,x,y,x,y+d*H);
        for(let j=0;j<H/24;j++)line(c,j%2?'#fffdf1':'#ff605f',30,x,y+d*j*24,x,y+d*(j+1)*24);
        part(c,'pole',x,y+d*93,1,d<0?PI:0);
      }
    }
    const swoop=still?0:sin(q*3.3);
    for(const k of [0,1]){
      const x=(k?96:-93)+(still?0:12*cos(q*3+k)*(1-final));
      const y=mid+36+(k?1:-1)*swoop*32*(1-final)+final*Math.min(49,H*.07);
      actor(c,k,x,y,H<500?.73:.79,q,{fly:true,tilt:.14*swoop,reach:.21});
    }
    const x=(1-final)*sin(q*1.7)*19,y=mid-95+9*sin(q*3);
    c.save();c.translate(x,y);
    if(final>0){
      part(c,'cloud',0,22,final*.64);
      disc(c,-18,1,4,INK);disc(c,18,1,4,INK);
      c.beginPath();c.arc(0,6,8,0,PI);c.strokeStyle=INK;c.lineWidth=3;c.stroke();
    }
    c.translate(0,-16*final);c.rotate(.2*sin(q*6));
    for(let i=-3;i<=3;i++)disc(c,i*9,-15+Math.abs(i)*2,12,'#b86132',INK);
    line(c,'#ffb756',4,-25,-19,-13,-25,4,-26);
    c.restore();
    if(H>530)tag(c,'ציפור מספרה',H-64);
  });
 }
};
