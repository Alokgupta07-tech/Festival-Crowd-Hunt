/** Presentation pacing is independent of the authoritative 20 Hz simulation. */
export class FrameBudget {
  private deadline=0;
  private over=0;
  private under=0;
  private hold=0;
  scale=1;
  constructor(public fps=60){}
  reset(){
    this.deadline=this.over=this.under=this.hold=0;
    this.scale=1;
  }
  ready(ms:number){
    const period=1000/this.fps;
    if(ms+0.85<this.deadline)return false;
    // Carry fractional refresh phase on 90 / 120 Hz screens. Never chase a backlog.
    this.deadline=this.deadline&&ms-this.deadline<period?this.deadline+period:ms+period;
    return true;
  }
  sample(ms:number,floor:number){
    if(this.hold>0 && ms<80){this.hold--;return false}
    const budget=1000/this.fps;
    this.over=ms>budget*1.29?this.over+1:Math.max(0,this.over-1);
    this.under=ms<=budget*1.07?this.under+1:0;
    const before=this.scale;
    if(this.over>=(ms>80?2:5))this.scale=Math.max(floor,this.scale-(ms>80?.2:.09));
    else if(this.under>=150)this.scale=Math.min(1,this.scale+.05);
    if(this.scale===before)return false;
    this.over=this.under=0;this.hold=8;
    return true;
  }
}

export class FrameStats {
  private samples=new Float32Array(120);
  private count=0;
  reset(){this.count=0}
  record(dt:number){if(dt>0)this.samples[this.count++ % this.samples.length]=dt;}
  p95(){
    const list=this.samples.slice(0,this.count).sort();
    return list.length?Math.round(list[Math.ceil(list.length*.95)-1]):0;
  }
}
export function interpolate<T extends {x:number;y:number;z:number;yaw:number}>(a:T|undefined,b:T,t:number):T{
  if(!a || t>=1 || Math.hypot(b.x-a.x,b.z-a.z)>1.5)return b;
  const yaw=b.yaw-a.yaw;
  return {...b,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,
    yaw:a.yaw+Math.atan2(Math.sin(yaw),Math.cos(yaw))*t};
}
