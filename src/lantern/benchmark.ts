import {hz,idle} from '../../shared/royale';
import {LanternRun} from './run';

// A separate unscored run follows a fixed loop. No stored player state or
// difficulty is changed. Frame intervals come from submitted frames, not ticks.
export class Course {
  readonly game=new LanternRun(true,731);
  private frames:number[]=[];
  private start=-1;
  private baseline=-1;
  private previous=-1;
  elapsed=0;
  complete=false;
  constructor(public warmup=4000,public duration=60000){}
  sample(now:number){
    if(this.complete)return;
    if(this.start<0)this.start=now;
    this.elapsed=now-this.start;
    if(this.elapsed<this.warmup)return;
    if(this.baseline<0){this.previous=this.baseline=now;return}
    if(now<=this.previous)return;
    this.frames.push(now-this.previous);
    this.previous=now;
    this.complete=now-this.baseline>=this.duration;
  }
  result(){
    const sorted=this.frames.slice().sort((a,b)=>a-b);
    const at=(fraction:number)=>sorted[Math.ceil(sorted.length*fraction)-1]??0;
    const fps=sorted.length*1000/Math.max(1,this.previous-this.baseline);
    return {fps,p95:at(.95),p99:at(.99),worst:at(1),count:sorted.length,
      misses:sorted.filter(n=>n>25).length,
      stable:this.complete&&fps>=59&&at(.95)<=18&&at(.99)<=21&&at(1)<50};
  }
  advance(){
    const r=this.game;
    r.suspicion=0;
    r.advance(idle);
    const t=r.tick/hz,angle=t*Math.PI/9;
    const vx=4.4*Math.cos(angle)*Math.PI/9,vz=-14*Math.sin(angle)*Math.PI/9;
    const yaw=Math.atan2(vx,vz);
    const phase=t%9;
    r.aiming=phase>4&&phase<5.4;
    Object.assign(r.hero,{x:4.4*Math.sin(angle),z:14*Math.cos(angle),speed:Math.hypot(vx,vz),
      moveYaw:yaw,yaw,stance:phase<1?'crouch':'stand',lean:r.aiming?1:0});
    return yaw;
  }
}
