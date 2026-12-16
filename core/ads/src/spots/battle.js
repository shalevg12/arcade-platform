const battle={
 id:'battle',name:'אבן נייר ומספריים',title:'דו־קרב הספרים',
 beats:[[0,'אבי','המפסיד מטאטא את המספרה!'],[2.35,'קוקו','אבן, נייר ו…'],[4,'ביחד','מספריים!'],
 [6,'אבי','עוד פעם. הפעם תפתיע!'],[8.4,'ביחד','מספריים!'],[10.5,'קוקו','נו, מה ציפית משני ספרים?'],
 [12.7,'מספרת גבאי','שני אלופים. אפס מטאטאים.']],
 draw(c,w,h,t,still){
  stage(c,w,h,['#ff905c','#ffdb68'],(W,H)=>{
    const q=still?0:t,mid=H*.61;
    c.fillStyle='#60d9ff';c.beginPath();c.moveTo(30,0);c.lineTo(-42,H);c.lineTo(W/2,H);c.lineTo(W/2,0);c.fill();
    rays(c,mid,q*.09);line(c,'white',8,30,0,-42,H);
    for(let i=0;i<3;i++)line(c,INK,9,-W/2,mid+31*i,W/2,mid+31*i);
    const since=t-(t>=8.4?8.4:4);
    const hit=ease(since*6)*(1-ease((since-1.5)*3));
    const wind=sin(q*11)*(1-hit);
    if(hit)part(c,'star',0,mid,hit*5,q*.6);
    for(const k of [0,1]){
      const dir=k?1:-1,x=dir*(112-23*hit);
      actor(c,k,x,mid+30+wind*8,.91,q,{reach:hit+.1*wind,scissors:hit>.35,tilt:dir*(.08-.2*hit)});
    }
    disc(c,0,mid-110,37,INK,'white');c.fillStyle='#ffda4b';c.textAlign='center';c.font='900 31px Arial';c.fillText(hit?'תיקו':'VS',0,mid-100);
    if(hit||t>12)sparkles(c,W,H,q);
    if(H>510)tag(c,t>12?'נגמר בתיקו!':'קרב המספריים',H-66);
  });
 }
};
