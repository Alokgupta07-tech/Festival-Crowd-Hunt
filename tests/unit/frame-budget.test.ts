import {it,expect} from 'vitest';
import {FrameBudget,FrameStats,interpolate} from '../../src/royale/frame-budget';
for(const hz of [30,60,90,120,144]){
  it('paces presentation without losing refresh phase at '+hz+' Hz',()=>{
    const p=new FrameBudget();
    const n=Array.from({length:hz*10},(_,i)=>p.ready(i*1000/hz)).filter(Boolean).length;
    expect(Math.abs(n-10*Math.min(60,hz))).toBeLessThanOrEqual(1);
  });
}
it('drops resolution under sustained load, recovers slowly and resets',()=>{
  const p=new FrameBudget();
  p.sample(50,.64);expect(p.scale).toBe(1);
  for(let i=0;i<160;i++)p.sample(33,.64);
  expect(p.scale).toBe(.64);
  for(let i=0;i<180;i++)p.sample(16.7,.64);
  expect(p.scale).toBeCloseTo(.69);
  p.reset();expect(p.scale).toBe(1);
});
it('reports a rolling 95th percentile and discards old spikes',()=>{
  const s=new FrameStats();
  for(let i=0;i<120;i++)s.record(i<7?42:16);
  expect(s.p95()).toBe(42);
  s.record(16);expect(s.p95()).toBe(16);
  s.reset();expect(s.p95()).toBe(0);
});
it('interpolates across the angle seam without interpolating teleports',()=>{
  const a={x:0,y:0,z:0,yaw:Math.PI-.2},b={...a,x:1,yaw:-Math.PI+.2};
  const mid=interpolate(a,b,.5);
  expect(mid.x).toBe(.5);expect(mid.yaw).toBeCloseTo(Math.PI);
  expect(interpolate(a,{...b,x:4},.5).x).toBe(4);
  expect(a.x).toBe(0);
});

import { beamLength,walkable } from '../../src/lantern/market';
it('clips beams to counters, shelves, side walls, outer bounds and clear aisles',()=>{
  expect(beamLength(0,3,1,0,15)).toBeCloseTo(7.315);
  expect(beamLength(0,-3,-1,0,15)).toBeCloseTo(10.085);
  expect(beamLength(9,-3,0,1,15)).toBeCloseTo(1.845);
  expect(beamLength(0,16,0,1,15)).toBeCloseTo(2.965);
  expect(beamLength(0,0,0,1,8)).toBe(8);
  for(const x of [-6.7,0,6.7]){
    for(let i=0;i<180;i++){
      const dx=Math.cos(i*.035),dz=Math.sin(i*.035);
      const d=beamLength(x,-4,dx,dz,22);
      expect(walkable(x+dx*(d-.001),-4+dz*(d-.001),.035)).toBe(true);
      if(d<22)expect(walkable(x+dx*(d+.001),-4+dz*(d+.001),.035)).toBe(false);
    }
  }
});
