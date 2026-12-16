// SI units, +y up. Positive pitch raises the nose. Pictures never enter this solver.
import {height, grade} from './terrain.js';
export const DT=1/120, GAS=1, BRAKE=2;
export const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const MASS=155, INERTIA=182, G=9.81, SAG=.107, TRAVEL=.33;
const K=MASS*G/(2*SAG), D=2*.68*Math.sqrt(K*MASS/2);
const wheel=(x,r)=>({x,r,spin:0,omega:0,load:MASS*G/2,travel:SAG});
export function vehicle() {
  return {x:0,y:1,vx:0,vy:0,a:0,w:0,guard:0,crash:false,
    wheels:[wheel(-1.1,.606),wheel(1.1,.501)],contacts:2,impact:0};
}
// Project onto the nearest patch of the smooth road, refining the circle normal.
function contact(x,y,r,h) {
  let m=grade(x,h);
  let q=x+r*m/Math.sqrt(1+m*m);
  m=grade(q,h);
  const ny=1/Math.sqrt(1+m*m), nx=-m*ny;
  q=x-r*nx;
  return {nx,ny,depth:r-((x-q)*nx+(y-h(q))*ny)};
}
function impulse(b,rx,ry,nx,ny,depth) {
  const arm=rx*ny-ry*nx;
  const speed=b.vx*nx+b.vy*ny+arm*b.w;
  const j=Math.max(0,-speed)/(1/MASS+arm*arm/INERTIA);
  b.vx+=nx*j/MASS; b.vy+=ny*j/MASS; b.w+=arm*j/INERTIA;
  b.x+=nx*depth; b.y+=ny*depth;
}
// Guard above the chair, backrest and chassis corners. Same envelope for both drivers.
const guards=[[0,2.58,.33],[-.88,2.58,.32],[.07,2.57,.32],[-1.24,1.28,.24],
              [-1.4,.14,.2],[1.42,.08,.24],[0,-.41,.23]];
export function drive(b,mask,h=height) {
  const c=Math.cos(b.a),s=Math.sin(b.a);
  const gas=mask===GAS, brake=Boolean(mask&BRAKE);
  let fx=-2.95*b.vx*Math.abs(b.vx)-4*b.vx, fy=-MASS*G, torque=0;
  b.contacts=0; b.impact=0;
  for(const wheel of b.wheels) {
    const rear=wheel.x<0;
    const ay=wheel.r-1-SAG;
    const rx=c*wheel.x-s*ay, ry=s*wheel.x+c*ay;
    const {nx,ny,depth}=contact(b.x+rx,b.y+ry,wheel.r,h);
    const axis=Math.max(.5,ny*c-nx*s);
    wheel.travel=clamp(depth/axis,0,TRAVEL);
    wheel.load=0;
    const motor=gas && rear ? 415*clamp((23-wheel.omega)/7,0,1) : 0;
    const inertia=rear?3.8:2.8;
    wheel.omega+=DT*(motor-.26*wheel.omega)/inertia;
    if(brake) wheel.omega-=clamp(wheel.omega,-480*DT/inertia,480*DT/inertia);
    if(depth>0 && ny*c-nx*s>.25) {
      const closing=-((b.vx-ry*b.w)*nx+(b.vy+rx*b.w)*ny);
      const load=clamp(K*wheel.travel+D*closing,0,6500);
      wheel.load=load;
      const px=rx-wheel.r*nx,py=ry-wheel.r*ny;
      if(load>0) {
        b.contacts++;
        b.impact=Math.max(b.impact,closing);
        const arm=-px*nx-py*ny;
        const slip=wheel.omega*wheel.r-(b.vx*ny-b.vy*nx+b.w*arm);
        const inverseMass=1/MASS+arm*arm/INERTIA+wheel.r**2/inertia;
        const grip=load*1.25;
        const traction=clamp(.87*slip/(DT*inverseMass),-grip,grip);
        wheel.omega-=DT*wheel.r*traction/inertia;
        fx+=load*nx+traction*ny; fy+=load*ny-traction*nx;
        torque+=load*(px*ny-py*nx)+traction*arm;
      }
      if(depth>TRAVEL*axis) impulse(b,rx,ry,nx,ny,depth-TRAVEL*axis);
    }
    wheel.spin+=DT*wheel.omega;
  }
  if(!b.contacts) torque+=INERTIA*((gas?1.7:mask===BRAKE?-4:0)-1.8*b.w);
  b.vx+=fx*DT/MASS; b.vy+=fy*DT/MASS;
  b.w=clamp(b.w+torque*DT/INERTIA,-5,5);
  b.x+=b.vx*DT; b.y+=b.vy*DT; b.a+=b.w*DT;
  if(b.x<0) { b.x=0; b.vx=Math.max(0,b.vx); }
  let inverted=false;
  if(c<.92 || !b.contacts) for(const [x,y,r] of guards){
    const dx=c*x-s*y,dy=s*x+c*y;
    const {nx,ny,depth}=contact(b.x+dx,b.y+dy,r,h);
    if(depth>0) impulse(b,dx,dy,nx,ny,depth);
    if(depth>-.025 && c*ny-s*nx<.16) inverted=true;
  }
  b.guard=inverted?b.guard+DT:0;
  b.crash=b.guard>=.12;
  return b;
}
