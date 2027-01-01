import {it,expect} from 'vitest';
import {LanternRun} from '../../src/lantern/run';
import {Course} from '../../src/lantern/benchmark';
import {onFoot} from '../../src/lantern/market';
import {idle} from '../../shared/royale';

it('prone slows the courier, blocks leaning and shortens sight range',()=>{
 const r=new LanternRun(false,5);
 const range=r.range;
 for(let i=0;i<12;i++)r.advance({...idle,x:1,stance:'prone',lean:1,run:true});
 expect(r.hero.stance).toBe('prone');
 expect(r.hero.speed).toBeCloseTo(.8);
 expect(r.hero.lean).toBe(0);
 expect(r.range).toBeLessThan(range*.5);
 r.advance(idle);
 expect(r.range).toBe(range);
});
it('aiming allows lateral travel while facing forward and reduces sprint speed',()=>{
 const r=new LanternRun(false,5);
 for(let i=0;i<10;i++)r.advance({...idle,x:1,run:true,lean:1},{aim:true,yaw:Math.PI});
 expect(r.hero.moveYaw).toBeCloseTo(Math.PI/2);
 expect(r.hero.yaw).toBeCloseTo(Math.PI);
 expect(r.hero.speed).toBeLessThan(3);
 expect(r.shoulder(Math.PI).x).toBeGreaterThan(r.hero.x);
});
it('rejects a peek into a solid stall',()=>{
 const r=new LanternRun(false,5);
 Object.assign(r.hero,{x:7,z:3});
 r.advance({...idle,lean:1},{yaw:Math.PI});
 expect(r.hero.lean).toBe(0);
});
for(const dir of [-1,1])it('vaults a trunk and lands clear in direction '+dir,()=>{
 const r=new LanternRun(false,31);
 Object.assign(r.hero,{x:0,z:5-dir*.85,yaw:dir===1?0:Math.PI});
 expect(r.vaultReady).toBe(true);
 r.advance({...idle,z:dir,jump:true});
 expect(r.hero.motion).toBe('vault');
 for(let i=0;i<4;i++)r.advance(idle);
 expect(r.hero.y).toBeGreaterThan(.93);
 for(let i=0;i<6;i++)r.advance(idle);
 expect(r.hero.vault).toBe(0);
 expect(r.hero.y).toBe(0);
 expect((r.hero.z-5)*dir).toBeGreaterThan(.6);
 expect(onFoot(r.hero.x,r.hero.z)).toBe(true);
});
it('solid trunks block ordinary running',()=>{
 const r=new LanternRun(false,5);
 Object.assign(r.hero,{x:0,z:6});
 for(let i=0;i<10;i++)r.advance({...idle,z:-1,run:true});
 expect(r.hero.z).toBeGreaterThan(5.57);
});
it('finishes the automatic course without capture, collision or scoring',()=>{
 const c=new Course();
 for(let i=0;i<1400;i++){
   c.advance();
   if(!onFoot(c.game.hero.x,c.game.hero.z))throw Error('Route entered an obstacle');
 }
 expect(c.game.outcome).toBe('playing');
 expect(c.game.score).toBe(0);
});
it('discards warmup and recognizes smooth frame submissions',()=>{
 const c=new Course();
 for(let i=0;i<3900;i++)c.sample(i*1000/60);
 expect(c.complete).toBe(true);
 expect(c.result().count).toBe(3600);
 expect(c.result().stable).toBe(true);
 expect(c.result().fps).toBeCloseTo(60);
});
it('reports stalls even if the arithmetic mean is close to 60',()=>{
 const c=new Course(0,10000);
 c.sample(0);
 for(let i=1;i<610;i++)c.sample(i*16.67+(i>=300?60:0));
 expect(c.result().stable).toBe(false);
 expect(c.result().misses).toBe(1);
 expect(c.result().worst).toBeCloseTo(76.67);
});
