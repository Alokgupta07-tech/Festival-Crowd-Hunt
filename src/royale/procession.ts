import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { playerMotion } from './motion';
import { visitor, visitors } from '../../shared/royale';
import lod from './lod.json';

// Bake the actual rig once. Fetch adjacent poses in the vertex shader, so a
// procession doesn't need a skeleton upload and several draws per person.
export function procession(scene:T.Scene, rig:T.Group, shadow:T.Material, colors:Record<string,number>,capacity=Number(visitors)){
  const source=clone(rig);
  const actor=source.getObjectByName('FestivalGuest') as T.SkinnedMesh;
  actor.skeleton.pose(); source.updateMatrixWorld(true);
  const pose=playerMotion(actor,true);
  const head=actor.skeleton.getBoneByName('Head')!;
  const indices=[...new Set(lod.far)];
  const remap=new Map(indices.map((v,i)=>[v,i]));
  const hair=new T.SphereGeometry(.1,8,5).scale(1.05,1.04,1.32).translate(0,.206,-.026);
  const n=indices.length+hair.attributes.position.count;
  const frames=24;
  const pixels=new Float32Array(4*n*frames);
  const geo=new T.BufferGeometry();
  const position=new T.Float32BufferAttribute(new Float32Array(3*n),3);
  const parts=new T.Float32BufferAttribute(new Float32Array(n),1);
  geo.setAttribute('position',position);
  geo.setAttribute('part',parts);
  geo.setIndex([...lod.far.map(i=>remap.get(i)!),...Array.from(hair.index!.array,i=>i+indices.length)]);
  indices.forEach((id,i)=>parts.setX(i,actor.geometry.attributes.uv.getX(id)));
  const point=new T.Vector3();
  const speed=1.56;
  const dt=(1.55+.49*T.MathUtils.smoothstep(speed,1.25,2.55))/speed/frames;
  for(let k=-frames;k<frames;k++){
    const dy=pose(speed,0,dt,k*dt);
    if(k<0)continue;
    source.updateMatrixWorld(true);
    for(let i=0;i<n;i++){
      if(i<indices.length)actor.getVertexPosition(indices[i],point).applyMatrix4(actor.matrixWorld);
      else point.fromBufferAttribute(hair.attributes.position,i-indices.length).applyMatrix4(head.matrixWorld);
      position.setXYZ(i,point.x,point.y+dy,point.z);
    }
    geo.computeVertexNormals();
    const normal=geo.attributes.normal;
    for(let i=0;i<n;i++){
      const encode=(a:number)=>Math.round((a+1)*127.5);
      const code=encode(normal.getX(i))*65536+encode(normal.getY(i))*256+encode(normal.getZ(i));
      const at=(k*n+i)*4;
      pixels[at]=position.getX(i);pixels[at+1]=position.getY(i);pixels[at+2]=position.getZ(i);pixels[at+3]=code;
    }
  }
  const atlas=new T.DataTexture(pixels,n,frames,T.RGBAFormat,T.FloatType);
  atlas.needsUpdate=true;
  const material=new T.ShaderMaterial({
    uniforms:{atlas:{value:atlas},haze:{value:.024},brightness:{value:1}},
    vertexShader:`
    uniform highp sampler2D atlas;uniform float haze,brightness;
    attribute float part;
    attribute vec3 jacket, trousers, skin, locks;
    attribute vec2 gait;
    varying vec3 lit;
    vec3 unpackDirection(float code){
      return mod(floor(code / vec3(65536.,256.,1.)),256.)/127.5-1.;
    }
    void main(){
      float frame=fract(gait.x)*24.;
      int i=int(frame);
      vec4 a=texelFetch(atlas,ivec2(gl_VertexID,i),0);
      vec4 b=texelFetch(atlas,ivec2(gl_VertexID,(i+1)%24),0);
      vec3 p=mix(a.xyz,b.xyz,fract(frame));p.x*=gait.y;
      vec3 N=normalize(mat3(instanceMatrix)*mix(unpackDirection(a.w),unpackDirection(b.w),fract(frame)));
      vec3 cloth=part<.5?locks:part<1.5?jacket:part<2.5?trousers:part<3.5?skin:part<4.5?vec3(.018):part<5.5?jacket:vec3(.08);
      vec3 key=vec3(.83,.55,.29)*max(0.,dot(N,normalize(vec3(-12.,11.,-16.))));
      vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.);
      lit=cloth*(brightness*key+vec3(.31,.32,.38)+N.y*.12);
      lit=mix(lit,vec3(.036,.054,.117),1.-exp(-haze*haze*mv.z*mv.z));
      gl_Position=projectionMatrix*mv;
    }`,
    fragmentShader:`varying vec3 lit;
    void main(){
      gl_FragColor=vec4(lit,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  });
  const group=new T.InstancedMesh(geo,material,capacity);
  const shade=new T.InstancedMesh(new T.PlaneGeometry(1.6,1.1).rotateX(-Math.PI/2),shadow,capacity);
  group.frustumCulled=shade.frustumCulled=false;
  const attr=(name:string,size=3)=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(capacity*size),size);
    geo.setAttribute(name,a);return a;
  };
  const jacket=attr('jacket'),trousers=attr('trousers'),skin=attr('skin'),locks=attr('locks'),gait=attr('gait',2);
  const palette=Array.from({length:capacity},(_,i)=>{
    const v=visitor(i,0,0);
    return [colors[v.shirt],colors[v.pants],[0xf7c6a5,0xd39468,0xa66346,0x673925][v.features.tone],
      [0x211619,0x643120,0x16141b,0xc28b56][v.features.hair]].map(c=>new T.Color(c));
  });
  const attrs=[jacket,trousers,skin,locks,gait];
  const phase=Array.from({length:capacity},(_,i)=>i*.381966);
  const transform=new T.Matrix4();
  scene.add(group,shade);
  return {
    start(rain:number){
      group.count=shade.count=0;
      material.uniforms.haze.value=(scene.fog as T.FogExp2).density;
      material.uniforms.brightness.value=.95-.36*rain;
    },
    add(id:number,p:ReturnType<typeof visitor>,speed:number,dt:number){
      const slot=group.count++;
      transform.makeRotationY(p.yaw).setPosition(p.x,0,p.z);
      group.setMatrixAt(slot,transform);
      transform.elements[13]=.013;
      shade.setMatrixAt(shade.count++,transform);
      for(let j=0;j<4;j++){
        const c=palette[id][j];attrs[j].setXYZ(slot,c.r,c.g,c.b);
      }
      phase[id]=(phase[id]+dt*speed/1.62)%1;
      gait.setXY(slot,phase[id],[1,.91,1.12,1.1][p.features.build]);
    },
    finish(){
      if(!group.count)return;
      for(const a of [...attrs,group.instanceMatrix,shade.instanceMatrix]){
        a.clearUpdateRanges();
        a.addUpdateRange(0,group.count*a.itemSize);
        a.needsUpdate=true;
      }
    }
  };
}
