import { free } from '../../shared/royale';
export function indoors(x: number, z: number) {
  return Math.abs(Math.abs(x) - 9) < 1.64 && Math.abs(z + 3) < 2;
}
export function walkable(x: number, z: number, r = 0.32) {
  const u = Math.abs(x) - 9,
    v = Math.abs(z + 3);
  if (v > 2 + r || Math.abs(u) > 1.65 + r) return free(x, z, r);
  // Tea houses occupy the former middle stalls. Rear shelving is solid.
  return u < 1.12 - r && v < 1.88 - r && (u > -1.49 + r || v < 0.91 - r);
}

// Clip the displayed searchlights against the same expanded footprints as
// walkable(). Tea houses have two door posts, two side walls and a back shelf.
function beamWalls() {
  const r=.035;
  const walls:{left:number;right:number;front:number;back:number}[]=[];
  for(const s of [-1,1]){
    function add(a:number,b:number,z0:number,z1:number){
      const x0=(9+a)*s,x1=(9+b)*s;
      walls.push({left:Math.min(x0,x1),right:Math.max(x0,x1),front:z0,back:z1});
    }
    const w=1.65+r,d=2+r;
    for(const z of [-15,-9,3,9,15])add(-w,w,z-d,z+d);
    add(1.12-r,w,-3-d,-3+d);
    for(const sign of [-1,1]){
      const z0=-3+sign*d;
      const side=-3+sign*(1.88-r),post=-3+sign*(.91-r);
      add(-w,w,Math.min(z0,side),Math.max(z0,side));
      add(-w,-1.49+r,Math.min(z0,post),Math.max(z0,post));
    }
  }
  return walls;
}
const walls=beamWalls();
export function beamLength(x:number,z:number,dx:number,dz:number,range:number) {
  const u=1/(dx||1e-10),v=1/(dz||1e-10);
  let length=Math.min(range,((dx<0?-12.965:12.965)-x)*u,((dz<0?-18.965:18.965)-z)*v);
  for(const wall of walls){
    const a=(wall.left-x)*u,b=(wall.right-x)*u;
    const nearX=Math.min(a,b),farX=Math.max(a,b);
    if(farX<0||nearX>=length)continue;
    const c=(wall.front-z)*v,d=(wall.back-z)*v;
    const enter=Math.max(nearX,Math.min(c,d),0);
    if(enter<=Math.min(farX,Math.max(c,d)))length=Math.min(length,enter);
  }
  return Math.max(0,length);
}

// Freight chests occupy the gaps between the four pedestrian lanes.
export const chests = [5,-6];
export function onFoot(x:number,z:number,r=.32){
  return walkable(x,z,r) && !chests.some(at=>Math.abs(x)<.91+r && Math.abs(z-at)<.255+r);
}
export function crossing(x:number,z:number,forward:number){
  if(Math.abs(x)>.96 || Math.abs(forward)<.42)return;
  const dir=Math.sign(forward);
  const at=chests.find(a=>(a-z)*dir>.54 && (a-z)*dir<1.25);
  if(at===undefined || !onFoot(x,at+dir*.79))return;
  return {from:z,to:at+dir*.79,dir};
}
