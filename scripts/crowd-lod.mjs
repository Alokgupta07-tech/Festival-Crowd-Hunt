import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptSimplifier as engine} from 'three/addons/libs/meshopt_simplifier.module.js'
import {readFileSync,writeFileSync} from 'node:fs'
await engine.ready;
const bytes=new Uint8Array(readFileSync('src/royale/guest.glb'));
const group=await new GLTFLoader().parseAsync(bytes.buffer,'');
const geo=group.scene.getObjectByName('FestivalGuest').geometry;
const simplify=(triangles,error)=>{
 const [data,slip]=engine.simplify(geo.index.array,geo.attributes.position.array,3,triangles*3,error);
 console.log('Mesh',data.length/3,'triangles, relative deviation',slip);
 return Array.from(data);
}
writeFileSync('src/royale/lod.json',JSON.stringify({near:simplify(2900,.007),far:simplify(930,.036)}));
