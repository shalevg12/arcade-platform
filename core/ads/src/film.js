const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const faces=[];
let sheet;
function surface(w,h){
  const c=document.createElement('canvas'); c.width=w;c.height=h;return c;
}
function image(name){
  return new Promise((resolve,reject)=>{
    const im=new Image();
    im.onload=()=>resolve(im);im.onerror=()=>reject(name);
    im.src=name;
  });
}
async function face(k){
  const img=await image(k?koko_face:avi_face);
  const c=surface(232,Math.round(img.height/img.width*216)+16),ctx=c.getContext('2d');
  const stamp=(x,y)=>ctx.drawImage(img,8+x,8+y,216,c.height-16);
  for(let i=0;i<16;i++)stamp(Math.cos(i*Math.PI/8)*5,Math.sin(i*Math.PI/8)*5);
  ctx.globalCompositeOperation='source-in';ctx.fillStyle='#fffdf1';ctx.fillRect(0,0,c.width,c.height);
  ctx.globalCompositeOperation='source-over';stamp(0,0);faces[k]=c;
}
async function loadArt(){
  const drawings=image(parts).then(img=>{
    sheet=surface(img.width*2,img.height*2);
    sheet.getContext('2d').drawImage(img,0,0,sheet.width,sheet.height);
  });
  await Promise.all([drawings,face(0),face(1)]);
  return [!!faces[0],!!faces[1]];
}
function part(c,name,x=0,y=0,s=1,a=0,sy=s){
  const [u,v,w,h,dx,dy]=atlas[name];
  c.save();c.translate(x,y);c.rotate(a);c.scale(s,sy);
  c.drawImage(sheet,u*2,v*2,w*2,h*2,dx,dy,w,h);
  c.restore();
}
function line(c,color,width,...coords){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(coords[0],coords[1]);
  for(let i=2;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);
  c.stroke();
}
const INK='#102944';
function rider(c,k,x,y,size,t,pose={},reduced=false){
  const {angle=0,spin=[0,0],travel=[.107,.107],gas=false,air=0,hit=0,crash=0}=pose;
  c.save();c.translate(x,y);c.rotate(-angle);c.scale(size,size);c.translate(-6.5,30);
  c.lineJoin='round';c.lineCap='round';
  const bounce=reduced?0:Math.sin(5*t)*2, lift=reduced?0:Math.min(air*45,14);
  const lean=clamp(angle*18,-8,10), dy=hit*11-lift+bounce;
  const color=k?'#2853a5':'#13b7a5';
  if(k&&gas&&!reduced)part(c,'fire',-142,-115,.87+Math.sin(t*45)*.19,0,.95);
  part(c,'seat'+k);
  for(let i=0;i<2;i++){
    const wx=i?90:-77,wy=(i?8:0)+(.107-travel[i])*76;
    const ax=i?50:-39;
    line(c,INK,14,ax,-6,wx,wy);
    line(c,'#ade4ef',7,ax,-6,wx,wy);
    part(c,'coil',ax,i?-25:-31,.96,i?-.5:.5,(wy+40)/52);
    part(c,'wheel'+k,wx,wy,i?.826:1,spin[i]);
    if(!i)part(c,'trim'+k,0,wy);
  }
  part(c,'engine'+k,0,gas&&!reduced?Math.sin(80*t)*2:0);
  part(c,'legs',0,dy*.25);
  const arm=(width,...points)=>{
    line(c,INK,width+6,...points);line(c,color,width,...points);
  };
  arm(16,-15+lean,-112+dy,13,-124+dy,44,-110);
  part(c,'hand',44,-111,.47,1.09);
  part(c,'coat'+k,-31+lean*.6,-100+dy*.5,1,.06+lean*.019,1-dy*.008);
  part(c,'scarf'+k,-32+lean*.6,-112+dy,.99,.1+lift*.03+bounce*.03+(gas?.13:0));
  part(c,'steer');
  arm(19,-51+lean*.6,-105+dy,-19+lean*.6,-78+dy-lift*.42,28,-98);
  part(c,'hand',28,-99,.56,1.13+dy*.01);
  part(c,'rest'+k);
  const photo=faces[k],width=k?96:111, high=width*photo.height/photo.width;
  c.translate(-29+lean,-124+dy);
  c.rotate((k?.1:-.105)+clamp(angle*.24,-.23,.23)+bounce*.015+hit*.18+crash*.24);
  c.drawImage(photo,-width/2,-high,width,high); c.restore();
}
// "Just a little air" — elapsed seconds, independent of frame rate.
const beats=[
  [0,'קוקו','אבי, רק קצת אוויר בקצוות…'],
  [2.15,'אבי','על חלש, ברור!'],
  [3.55,'מצב טורבו','אופס.'],
  [5.1,'קוקו','אמרתי קצוות, לא קצה העולם!'],
  [7.75,'אבי','קוקו! יש לך תור עוד דקה!'],
  [9.8,'קוקו','אז תעביר לרוורס!'],
  [11.85,'קוקו','כמה עולה הפן?'],
  [13.28,'אבי','כולל הטיסה?']
];
const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
function disc(c,x,y,r,fill,stroke){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
  if(stroke){c.lineWidth=3;c.strokeStyle=stroke;c.stroke()}
}
function barber(c,t,final){
  const bob=Math.sin(6*t), raise=final?0:ease((t-1.6)/1.1);
  c.save();c.translate(0,3*bob);
  for(const sign of [-1,1]){
    line(c,INK,19,sign*14,-64,sign*22,-10,sign*22+9,-10);
    line(c,'#ef5552',10,sign*22,-10,sign*22+9,-10);
  }
  part(c,'coat0',0,-97,1.16,bob*.05,1.38);
  line(c,INK,21,-35,-109,-55,-77,-29,-64);
  line(c,'#16bcad',14,-35,-109,-55,-77,-29,-64);
  part(c,'hand',-32,-64,.52,1.3);
  const handY=-86-raise*44+(final?Math.sin(t*7)*9:0);
  line(c,INK,22,32,-110,50,-85,71,handY);
  line(c,'#19cbbb',15,32,-110,50,-85,71,handY);
  c.save();c.translate(71,handY);c.rotate(.35-raise*.6+bob*.045);
  // Hand-held dryer with a spinning intake.
  line(c,INK,16,0,0,0,-24);
  line(c,INK,26,0,-25,38,-25);
  line(c,'#ff6156',18,0,-25,38,-25);
  line(c,INK,6,37,-39,37,-11);
  disc(c,0,-25,21,'#ffda4b',INK);
  disc(c,0,-25,15,'#307896',INK);
  part(c,'fan',0,-25,.155,t*(4+raise*10));
  if(raise>.8){
    for(let i=-1;i<=1;i++){
      const x=47+(t*180+14*i)%40;
      line(c,'#faffff',4,x,-25+i*10,x+25,-25+i*16);
    }
  }
  c.restore();part(c,'hand',72,handY,.52,.8);
  c.translate(0,-126);c.rotate(-.11+.05*bob+.18*raise);
  const photo=faces[0],high=118*photo.height/photo.width;
  c.drawImage(photo,-59,-high,118,high);c.restore();
}
function wings(c,t){
  for(const side of [-1,1]){
    c.save();c.scale(side,1);c.translate(54,-72);c.rotate(-.5+.43*Math.sin(t*15));
    c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(43,-50,98,-40);
    c.quadraticCurveTo(100,-20,71,-12);c.quadraticCurveTo(80,4,50,8);
    c.quadraticCurveTo(43,32,0,19);c.closePath();c.fillStyle='#fffef6';c.fill();
    c.strokeStyle=INK;c.lineWidth=4;c.stroke();
    line(c,'#68cfff',4,30,0,55,-12);c.restore();
  }
}
function scene(c,w,h,t,still){
  // Camera uses a larger horizontal field in landscape. Airspace stays below captions.
  const scale=Math.min(w/412,h/430), W=w/scale,H=h/scale;
  const outside=t>=4.35&&t<11.55;
  const clock=still?0:t;
  const floor=H*.55+137, center=H*.58;
  c.save();c.scale(scale,scale);c.translate(W/2,0);
  c.lineCap='round';c.lineJoin='round';
  const sky=c.createLinearGradient(0,0,0,H);
  sky.addColorStop(0,outside?'#44caff':'#217493');sky.addColorStop(1,outside?'#fff8bd':'#b7f9ec');
  c.fillStyle=sky;c.fillRect(-W/2,0,W,H);
  if(outside){
    const back=still?0:ease((t-9.7)/.8);
    const miles=still?0:(t<10?t-4.35:5.65-(t-10)*1.65);
    disc(c,98,H*.31,64,'#fff08d');
    for(let i=-2;i<=2;i++)part(c,'cloud',i*265-(miles*46)%265,H*.38+i%2*49,.86);
    for(let i=-2;i<=2;i++)part(c,'house',i*672-(miles*145)%672,H+46);
    for(let i=-3;i<=3;i++){
      const x=i*315-(miles*335)%315;
      part(c,'palm',x,H+68,.87,-.12);
      part(c,'stripe',x+93,H-79,1.45);
      part(c,'pole',x+114,H-68,1.35);
      if(i%2===0)part(c,'coin',x+170,center+5,1.06);
    }
    for(let i=0;i<15;i++){
      const x=((i*173+W*30-clock*525)%W+W)%W-W/2;
      line(c,'#ffffff94',2+i%3,x,H*(.22+(i*17%76)/100),x+42,H*(.22+(i*17%76)/100));
    }
    const zoom=1+.1*Math.sin(clock*2);
    c.save();const exit=still?0:ease((t-11)/.55)+ease((4.85-t)/.55);
    c.translate(35*Math.sin(clock*3)-W*.66*exit,center+84+19*Math.sin(clock*4));
    c.scale(zoom,zoom);c.rotate(.13*Math.sin(clock*5)-back*.21);
    wings(c,clock);
    rider(c,1,0,0,.87,clock,{gas:!still,air:.24,spin:[clock*14,clock*18]},still);
    c.restore();
    if(t>7.65&&t<10){
      // Avi calls in through a comic inset.
      const x=-W*.5+58,y=H-64;
      disc(c,x,y,51,'#ffda4b',INK);
      c.save();c.clip();c.translate(x,y+121);c.scale(.6,.6);barber(c,clock,true);c.restore();
    }
  }else{
    const final=t>11, turbo=still?0:final?0:ease((t-3)/1.28);
    c.save();c.translate(0,floor);c.scale(1+turbo*.06,1+turbo*.06);
    for(let i=-4;i<4;i++)part(c,'station',i*185,-306);
    c.fillStyle='#10294440';c.fillRect(-W/2,-330,W,360);
    for(let j=0;j<12;j++)for(let i=-16;i<16;i++){
      c.fillStyle=(i+j)%2?'#196a88':'#fff6de';c.fillRect(i*44,j*24,45,25);
    }
    line(c,INK,6,-W/2,0,W/2,0);
    for(let i=-15;i<=15;i++){
      c.fillStyle=i%2?'#ff645d':'#fffdf1';
      c.beginPath();c.roundRect(i*40-20,-floor-5,40,53,13);c.fill();c.strokeStyle=INK;c.lineWidth=2;c.stroke();
    }
    if(H>550){
      c.save();c.translate(0,-324);
      c.fillStyle=INK;c.strokeStyle='white';c.lineWidth=4;
      c.beginPath();c.roundRect(-135,-26,270,52,18);c.fill();c.stroke();
      c.fillStyle='white';c.textAlign='center';c.font='900 30px Arial';
      c.fillText('מספרת גבאי',0,10);
      part(c,'star',-104,0,.82,-.4);part(c,'comb',105,0,.74,.36);
      c.restore();
    }
    for(const x of [-105,95]){
      c.fillStyle='#09264a66';c.beginPath();c.ellipse(x,0,82,10,0,0,7);c.fill();
    }
    c.save();c.translate(-116-12*turbo,0);c.scale(.9,.9);barber(c,clock,final);c.restore();
    const jump=final&&!still?Math.max(0,1-(t-11.55)*1.6):0;
    const lift=turbo*27+jump*68;
    rider(c,1,94+turbo*40,-58-lift,.76,clock,{gas:turbo>.3,angle:turbo*.52-jump*.24,
      hit:jump*(1-jump),spin:[turbo*18,turbo*23]},still);
    c.restore();
  }
  if(!still && (t>11.5||t>3.4&&t<4.35)){
    for(let i=0;i<32;i++){
      const x=(i*73)%W-W/2,y=(t*123+i*91)%H;
      if(Math.abs(x)<W*.33&&y<H*.76)continue;
      part(c,i%3?'star':'comb',x,y,.36+(i%4)*.09,t*3+i);
    }
  }
  // A travelling barber-pole stripe hides both location cuts.
  if(!still)for(const cut of [4.35,11.55]){
    const phase=(t-cut)/.34;
    if(Math.abs(phase)>1)continue;
    c.save();c.translate(phase*(W+H*.4),H/2);c.rotate(-.24);
    for(let j=-8;j<8;j++){
      c.fillStyle=['#ff625d','#fffdf1','#2f95ed','#fffdf1'][(j+8)%4];
      c.fillRect(-W*.52,j*H*.135,W*1.04,H*.136);
    }
    c.restore();
  }
  if(!outside && H>550){
    c.save();c.translate(0,(H+floor)/2);c.rotate(-.045);
    c.fillStyle=INK;c.beginPath();c.roundRect(-162,-25,324,57,20);c.fill();
    c.fillStyle='#ffda4b';c.beginPath();c.roundRect(-162,-29,324,54,20);c.fill();c.lineWidth=4;c.strokeStyle=INK;c.stroke();
    c.fillStyle=INK;c.textAlign='center';c.font='900 24px Arial';
    c.fillText(t>11?'העיקר הבריאות והתסרוקת!':'הפן המעופף של אבי וקוקו',0,7);
    c.restore();
  }
  c.restore();
}
let loading;
function project(el,start,total,spot){
  const {beats,draw:paint}=spot;
  el.dataset.spot=spot.id;
  const canvas=el.querySelector('canvas'), ctx=canvas.getContext('2d');
  const title=el.querySelector('.bc-ad-caption b'), words=el.querySelector('.bc-ad-caption span');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let frame,closed=false,last=-100,beat=-1;
  function draw(now){
    if(closed||!el.isConnected)return;
    frame=requestAnimationFrame(draw);
    if(now-last<32)return;
    last=now;
    const t=15*(Date.now()-start)/total;
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio||1);
    if(!w||!h)return;
    const resize=canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr);
    if(resize){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
    let i=0;
    while(i+1<beats.length&&beats[i+1][0]<=t)i++;
    if(beat===i&&motion.matches&&!resize)return;
    if(beat!==i){
      beat=i;title.textContent=beats[i][1];words.textContent=beats[i][2];
      if(!motion.matches)words.animate?.([{transform:'scale(.86)'},{transform:'scale(1.04)'},{transform:'scale(1)'}],{duration:215});
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    paint(ctx,w,h,t,motion.matches);
  }
  loading??=loadArt();
  loading.then(()=>{if(!closed)draw(performance.now())}).catch(()=>{loading=null});
  return ()=>{closed=true;cancelAnimationFrame(frame)};
}
