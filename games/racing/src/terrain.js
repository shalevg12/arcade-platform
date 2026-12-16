// One continuous, deterministic track. Each knot has zero slope, including joins.
export const SEED = 173;
export function hash(i) {
  let n = Math.imul(i ^ SEED, 0x45d9f3b);
  n = Math.imul(n ^ n >>> 16, 0x45d9f3b);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}
// A widening dip, a smooth kick at the lip, then a long recovery slope.
// Each triple gives longitudinal metres, elevation and grade.
const profiles = [
  [[0,0,0],[5,.46,0],[11,-.38,0],[16,.48,.19],[18,.73,0],[26,-.6,0],[36,.4,0],[44,-.37,0],[50,.7,0],[60,0,0]],
  [[0,0,0],[8,-.9,0],[14,.36,.24],[16,.66,0],[25,-1.12,0],[36,1.25,0],[47,-1,0],[60,0,0]],
  [[0,0,0],[9,1.45,0],[18,-1.45,0],[25,.72,.4],[27,1.27,0],[37,-1.9,0],[44,-1,0],[52,1.5,0],[60,0,0]],
  [[0,0,0],[8,1.4,0],[19,-1.8,0],[26,.5,.45],[28,1.1,0],[38,-2.35,0],[51,2.1,0],[60,0,0]],
  [[0,0,0],[8,-1.55,0],[15,1,.49],[17,1.57,0],[28,-2.7,0],[40,1.6,0],[51,-1.5,0],[60,0,0]],
  [[0,0,0],[8,1.5,0],[19,-2.4,0],[28,1.4,.58],[30,2.05,0],[42,-2.8,0],[52,1,0],[60,0,0]],
  [[0,0,0],[8,-1.9,0],[16,1.35,.56],[18,2,0],[30,-2.8,0],[41,1.6,0],[51,-1.75,0],[60,0,0]]
];
export function height(x) {
  if (x < 7) return 0;
  const j=Math.floor((x-7)/60), u=x-7-j*60;
  const profile=profiles[j < 6 ? j : 4+Math.floor(hash(j)*3)];
  let i=1;
  while(profile[i][0]<u) i++;
  const [a,low,m]=profile[i-1], [b,high,n]=profile[i];
  const t=(u-a)/(b-a);
  return low + (high-low)*t*t*(3-2*t) + (b-a)*t*(t-1)*((t-1)*m+t*n);
}
export const grade = (x, h=height) => (h(x+.02)-h(x-.02))*25;
