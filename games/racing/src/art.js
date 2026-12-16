import atlas from '../assets/atlas.js';
import {clamp} from './vehicle.js';
const faces=[];
let sheet;
function surface(w,h){
  const c=document.createElement('canvas'); c.width=w;c.height=h;return c;
}
function image(name){
  return new Promise((resolve,reject)=>{
    const im=new Image();
    im.onload=()=>resolve(im);im.onerror=()=>reject(name);
    im.src=new URL('../assets/'+name,import.meta.url);
  });
}
async function face(k){
  const img=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(k);im.src=new URL('../../core/faces/'+(k?'koko':'avi')+'.webp',import.meta.url);});
  const c=surface(232,Math.round(img.height/img.width*216)+16),ctx=c.getContext('2d');
  const stamp=(x,y)=>ctx.drawImage(img,8+x,8+y,216,c.height-16);
  for(let i=0;i<16;i++)stamp(Math.cos(i*Math.PI/8)*5,Math.sin(i*Math.PI/8)*5);
  ctx.globalCompositeOperation='source-in';ctx.fillStyle='#fffdf1';ctx.fillRect(0,0,c.width,c.height);
  ctx.globalCompositeOperation='source-over';stamp(0,0);faces[k]=c;
}
export async function loadArt(){
  const drawings=image('parts.svg').then(img=>{
    sheet=surface(img.width*2,img.height*2);
    sheet.getContext('2d').drawImage(img,0,0,sheet.width,sheet.height);
  });
  await Promise.all([drawings,face(0).catch(()=>{}),face(1).catch(()=>{})]);
  return [!!faces[0],!!faces[1]];
}
export function part(c,name,x=0,y=0,s=1,a=0,sy=s){
  const [u,v,w,h,dx,dy]=atlas[name];
  c.save();c.translate(x,y);c.rotate(a);c.scale(s,sy);
  c.drawImage(sheet,u*2,v*2,w*2,h*2,dx,dy,w,h);
  c.restore();
}
export function line(c,color,width,...coords){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(coords[0],coords[1]);
  for(let i=2;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);
  c.stroke();
}
export const INK='#102944';
export function rider(c,k,x,y,size,t,pose={},reduced=false){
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
export function portrait(canvas,k,t,chosen,reduced){
  const c=canvas.getContext('2d');
  c.clearRect(0,0,canvas.width,canvas.height);
  c.fillStyle='#10294438';c.beginPath();c.ellipse(188,335,142,14,0,0,7);c.fill();
  rider(c,k,194,251,1.04,t,{angle:chosen?.045:0,gas:false},reduced);
}
