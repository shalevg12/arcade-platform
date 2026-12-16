// Each spot paints in a shared 420-unit stage, with extra scenery on wide displays.
const {sin,cos,PI}=Math;
function stage(c,w,h,colors,draw){
  const s=Math.min(w/420,h/424),W=w/s,H=h/s;
  c.save();c.scale(s,s);c.translate(W/2,0);
  c.lineJoin=c.lineCap='round';
  const bg=c.createLinearGradient(0,0,0,H);
  colors.forEach((col,i)=>bg.addColorStop(i/(colors.length-1),col));
  c.fillStyle=bg;c.fillRect(-W/2,0,W,H);
  draw(W,H);c.restore();
}
function tag(c,text,y,color='#ffda4b',size=23){
  c.save();c.translate(0,y);c.rotate(-.035);
  c.textAlign='center';c.direction='rtl';c.font='900 '+size+'px Arial';
  const width=Math.min(c.measureText(text).width+42,380);
  c.beginPath();c.roundRect(-width/2,-24,width,48,15);
  c.fillStyle=color;c.fill();c.strokeStyle=INK;c.lineWidth=4;c.stroke();
  c.fillStyle=INK;c.fillText(text,0,8,width-24);c.restore();
}
function rays(c,y,angle){
  c.save();c.translate(0,y);c.rotate(angle);c.fillStyle='#ffffff29';
  for(let i=0;i<22;i++){
    c.rotate(PI/11);c.beginPath();c.moveTo(0,0);c.lineTo(-75,1200);c.lineTo(75,1200);c.fill();
  }
  c.restore();
}
function sparkles(c,W,H,t){
  for(let i=0;i<26;i++){
    const x=(i*139)%W-W/2;
    const y=(t*109+i*83)%H;
    if(Math.abs(x)>154||y>H*.8)part(c,'star',x,y,.36+.21*sin(i+t),t+i);
  }
}
// Anchor at jacket centre. The photograph is never mirrored with the limbs.
function actor(c,k,x,y,s,t,{run=0,fly=false,reach=0,tilt=0,scissors=false}={}){
  c.save();c.translate(x,y);c.rotate(tilt);c.scale(s,s);
  const side=k?-1:1,beat=sin(t*6+k);
  if(fly)wings(c,t);
  function limb(color,...points){
    line(c,INK,23,...points);line(c,color,16,...points);
  }
  for(const dir of [-1,1]){
    const stride=dir*run,foot=dir*23+stride*42,dy=91-Math.abs(run)*16;
    limb('#365787',dir*14,27,dir*20+stride*23+11,55,foot,dy);
    line(c,INK,23,foot,dy,foot+13,dy-2);
    line(c,'#ff5658',16,foot,dy,foot+13,dy-2);
    line(c,'white',3,foot-3,dy+6,foot+16,dy+4);
  }
  part(c,'coat'+k,0,0,1.22,beat*.05,1.36);
  part(c,'scarf'+k,-9,-15,1.08,.6+.18*beat);
  for(const dir of [-1,1]){
    const thrust=dir===side?reach:0;
    const hand=dir*(51+42*thrust)-run*dir*25;
    const tip=7+beat*7-thrust*28-run*dir*28;
    limb(k?'#3677cb':'#14ba9d',dir*31,-9,dir*55+thrust*8,18-run*dir*10,hand,tip);
    if(scissors&&dir===side){
      part(c,'shears',hand+dir*7,tip-26,1.53,dir*(1+.16*beat));
      line(c,'white',4,hand+dir*21,tip-39,hand+dir*33,tip-54);
    }
    part(c,'hand',hand,tip,.62,dir*.76);
  }
  c.translate(0,-32+beat*3);c.rotate((k?.08:-.09)+sin(t*4)*.075);
  const photo=faces[k],width=k?109:122,high=width*photo.height/photo.width;
  c.drawImage(photo,-width/2,-high,width,high);
  c.restore();
}
