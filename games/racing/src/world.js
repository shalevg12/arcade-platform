import {height,grade,hash} from './terrain.js';
import {clamp} from './vehicle.js';
import {part,rider,INK,line} from './art.js';
const mix=(a,b,t)=>a+(b-a)*t;
function oval(c,x,y,w,h,col){
  c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
}
function sign(c,x,y,label,angle=0){
  c.save();c.translate(x,y);c.rotate(angle);
  c.fillStyle='#ffda4b';c.strokeStyle=INK;c.lineWidth=3;
  c.beginPath();c.roundRect(-62,-19,124,38,10);c.fill();c.stroke();
  c.font='900 16px Arial, sans-serif';c.fillStyle=INK;c.textAlign='center';c.direction='rtl';
  c.fillText(label,0,6,114);c.restore();
}
function scenery(c,x,t,w,h,s,base){
  // Screen-space background layers slide at different fractions of road speed.
  const sun=clamp((x-265)/45,0,1);
  const sky=c.createLinearGradient(0,0,0,h*.74);
  sky.addColorStop(0,'#59ceff');sky.addColorStop(1,'#effff3');
  c.fillStyle=sky;c.fillRect(0,0,w,h);
  if(sun){
    const warm=c.createLinearGradient(0,0,0,h*.74);
    warm.addColorStop(0,'#ffb951');warm.addColorStop(1,'#ff9277');
    c.globalAlpha=sun;c.fillStyle=warm;c.fillRect(0,0,w,h);c.globalAlpha=1;
  }
  oval(c,w*.74,h*.29,69,69,'#fff8a859');
  oval(c,w*.74,h*.29,47,47,'#fff5ae');
  for(let i=-1;i<w/225+1;i++)part(c,'cloud',i*225-(x*1.5)%225+90,h*(.23+.07*(i%3)),.62);
  for(let j=0;j<3;j++){
    const d=x*(2+j*1.5);
    for(let i=-1;i<w/190+2;i++){
      const cx=i*190-d%190;
      const cy=base-38+j*38+45*hash(i+Math.floor(d/190)+j);
      oval(c,cx,cy,160,100,['#94dbe7','#68bcb5','#4fa688'][j]);
      if(sun){
        c.globalAlpha=sun;
        c.fillStyle=['#e57762','#be545b','#8e3857'][j];
        c.beginPath();c.moveTo(cx-232,cy+90);c.lineTo(cx,cy-143);
        c.lineTo(cx+232,cy+90);c.fill();
        c.fillRect(cx-110,cy+15,240,h);c.globalAlpha=1;
      }
    }
  }
  if(sun<1){
    c.globalAlpha=(1-sun)*.88;
    const d=x*6;
    for(let i=-1;i<=w/672+1;i++)part(c,'house',i*672-d%672,base+16);
    c.fillStyle='#5faf85';c.fillRect(0,base+12,w,h);
    const shift=x*12;
    for(let j=Math.floor(shift/244);j*244-shift<w+150;j++){
      const cx=j*244-shift+70;
      part(c,'palm',cx,base+10,.72+hash(j)*.21,-.1);
      if(j%4===0)part(c,'store',cx+36,base-126,.89);
    }
    c.globalAlpha=1;
  }
  if(sun){
    c.globalAlpha=sun;
    const shift=x*9;
    for(let j=Math.floor(shift/269);j*269-shift<w+170;j++){
      const cx=j*269-shift+84,sz=.57+hash(j)*.32;
      part(c,'stripe',cx-14*sz,base-145*sz,sz,0,sz*1.7);
      part(c,'fan',cx,base-142*sz,sz,t*.55+j);
    }
    c.globalAlpha=1;
  }
  const door=w*.65-x*9;
  if(door>-220){
    c.save();c.beginPath();c.rect(0,0,door,h);c.clip();
    const wall=c.createLinearGradient(0,0,0,base);
    wall.addColorStop(0,'#103453');wall.addColorStop(1,'#347794');
    c.fillStyle=wall;c.fillRect(0,0,w,h);
    for(let i=door;i>-186;i-=185)part(c,'station',i-184,base-253);
    c.fillStyle='#0a284028';c.fillRect(0,0,w,h);
    c.restore();
    c.fillStyle=INK;c.fillRect(door-6,0,12,h);
    part(c,'pole',door,base-34,1.15);
    for(let i=0;i<7;i++){
      c.fillStyle=i%2?'#fffdf1':'#ff675b';c.beginPath();
      c.roundRect(door+6+35*i,-26,36,100,16);c.fill();c.lineWidth=2;c.strokeStyle=INK;c.stroke();
    }
    sign(c,Math.min(w-69,door+98),base-148,'יציאה →');
  }
}
export function pose(b){
  return {x:b.x,y:b.y,a:b.a,spin:b.wheels.map(w=>w.spin),travel:b.wheels.map(w=>w.travel)};
}
export class World{
  constructor(canvas){
    this.canvas=canvas;this.c=canvas.getContext('2d',{alpha:false});
    this.particles=[];this.hit=0;
  }
  resize(w,h){
    const d=Math.min(2,devicePixelRatio||1,Math.sqrt(2400000/(w*h)));
    this.w=w;this.h=h;this.canvas.width=Math.round(d*w);this.canvas.height=Math.round(d*h);
    this.c.setTransform(d,0,0,d,0,0);
  }
  burst(x,y,count,kind){
    for(let i=0;i<count && this.particles.length<48;i++){
      this.particles.push({x,y,vx:(Math.random()-.6)*5,vy:Math.random()*4,life:.28+Math.random()*.26,kind});
    }
  }
  draw(r,k,prev,alpha,t,dt,reduced,end=0){
    const {w,h,c}=this, b=r.b;
    const x=mix(prev.x,b.x,alpha),y=mix(prev.y,b.y,alpha),a=mix(prev.a,b.a,alpha);
    const wide=w>h;
    const unit=wide?Math.min(h*.111,w*.058,80):Math.min(w*.124,h*.077,75);
    // Ease out on fast approaches. A long jump still needs room above the
    // helmet and below the wheels, especially on short landscape screens.
    const clearance=Math.max(0,y-height(x)-1.1);
    const s=unit*(1-clamp((b.vx-4)*.017,0,.135))/(1+Math.min(3,clearance)*(wide?.086:.045));
    const left=wide?w*.303:Math.max(83,w*.288);
    const road=height(x), forward=height(x+Math.min(6,Math.max(0,b.vx*.5)));
    const ceiling=wide?1.54:(h<640?1.42:1.85);
    const center=Math.max(road+.22*(forward-road),y-ceiling);
    const base=wide?h*.657:h*.577;
    const X=xx=>left+(xx-x)*s, Y=yy=>base+(center-yy)*s;
    c.lineJoin='round';c.lineCap='round';
    scenery(c,x,t,w,h,s,base);
    const from=x-left/s-2,to=x+(w-left)/s+2;
    if(r.record>0 && r.record>=from-2 && r.record<to+2){
      const xx=X(r.record), yy=Y(height(r.record));
      part(c,'pole',xx,yy,1.04);
      sign(c,xx,yy-113,'שיא '+r.record+' מ׳',reduced?0:clamp((x-r.record)*.55,0,Math.PI*2));
    }
    const q=Math.max(.72,Math.min(1.38,unit/42));
    const roadPath=new Path2D();
    for(let px=-52;px<=w+64;px+=6){
      const py=Y(height(x+(px-left)/s))+20*q;
      if(px===-52)roadPath.moveTo(px,py);else roadPath.lineTo(px,py);
    }
    const soil=new Path2D(roadPath);soil.lineTo(w+66,h+10);soil.lineTo(-54,h+10);soil.closePath();
    c.fillStyle=x>300?'#933e50':'#a45250';c.fill(soil);
    c.save();c.clip(soil);
    for(let j=Math.floor(from);j<to;j++){
      const px=X(j);
      for(let i=0;i<7;i++)oval(c,px+hash(i+j)*14,base+60+i*39+hash(j*i)*28,7,4,'#61284444');
      if(j%7===0)part(c,j%2?'comb':'shears',px,base+140+hash(j)*51,.86,hash(j)*2-1);
    }
    if(x<28){
      c.globalAlpha=clamp((28-x)/10,0,1);
      for(let i=0;i<Math.ceil(h/34);i++)for(let j=-1;j<w/31+3;j++){
        c.fillStyle=(i+j)%2?'#213d5b':'#ddcca7';c.fillRect(j*31-(x*s)%62,base+i*26,32,27);
      }
    }
    c.restore();
    for(const [width,color] of [[73,'#de7654'],[55,'#ffb659'],[41,INK],[35,'#ffd655'],[25,'#32465e'],[2.8,'#fff0ae']]){
      c.lineWidth=width*q;c.strokeStyle=color;
      if(width<3){c.setLineDash([16*q,18*q]);c.lineDashOffset=x*s-left-52}
      c.stroke(roadPath);
    }
    c.setLineDash([]);
    for(const p of r.items){
      if(p.x<from||p.x>to)continue;
      const fuel=p.type==='fuel';
      const bob=reduced?0:Math.sin(t*4+p.x)*3;
      const size=clamp(s/46,.72,1.3)*(fuel?1.12:1);
      part(c,p.type,X(p.x),Y(p.y)+bob,size*(fuel||reduced?1:.82+.18*Math.sin(t*6+p.x)),0,size);
    }
    const gas=r.mask===1&&!end;
    const ry=Y(y), scale=s/75.9;
    c.save();c.translate(left,Y(road)+3);c.rotate(-Math.atan(grade(x)));
    oval(c,0,0,s*1.68,7*q,'#09203855');c.restore();
    if(!reduced&&dt){
      if(gas && b.contacts && b.vx>1 && Math.random()<dt*18)this.burst(x-1.05,road+.04,1,'dust');
      if(gas&&!k&&Math.random()<dt*10)this.burst(x-1.8,y+1.2,1,'smoke');
    }
    for(let i=this.particles.length-1;i>=0;i--){
      const p=this.particles[i];
      p.life-=dt;p.x+=dt*p.vx;p.y+=dt*p.vy;
      if(p.life<=0||reduced){this.particles.splice(i,1);continue}
      c.globalAlpha=Math.min(1,p.life*3);
      if(p.kind==='star')part(c,'star',X(p.x),Y(p.y),.46,p.life*7);
      else oval(c,X(p.x),Y(p.y),10*q,6*q,p.kind==='dust'?'#ffe3a1':'#fffef3a1');
      c.globalAlpha=1;
    }
    this.hit=Math.max(0,this.hit-5*dt);
    rider(c,k,left,ry-(reduced?0:Math.sin(end*Math.PI)*13),scale,t,{
      angle:a,gas,air:r.air/120,hit:reduced?0:this.hit,crash:end,
      spin:b.wheels.map((v,i)=>mix(prev.spin[i],v.spin,alpha)),
      travel:b.wheels.map((v,i)=>mix(prev.travel[i],v.travel,alpha))
    },reduced);
  }
}
