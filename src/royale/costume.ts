import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Model in bind coordinates so every accessory follows the same skeleton as the guest.
export function outfit(mesh: T.SkinnedMesh, guard = false) {
  const ink = 0x1d292b,
    leather = 0x473b2b,
    gold = 0xb88244,
    trim = 0xffdda0,
    red = guard ? 0xae1d24 : 0x116961;
  const chest = mesh.skeleton.getBoneByName('Chest')!;
  const head = mesh.skeleton.getBoneByName('Head')!;
  const all: T.BufferGeometry[] = [];
  const add = (g: T.BufferGeometry, c: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(x, y, z);
    const colors = new T.BufferAttribute(new Float32Array(3 * g.attributes.position.count), 3);
    const color = new T.Color(c);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, color.r, color.g, color.b);
    g.setAttribute('color', colors);
    all.push(g);
  };
  // One GPU skin for all rigid plates. The original bone transforms drive
  // every attachment, including buckles and knee guards, in the same draw.
  const sections:T.BufferGeometry[]=[];
  const flush=(bone:T.Bone)=>{
    const g=mergeGeometries(all);
    const index=mesh.skeleton.bones.indexOf(bone);
    if(index<0)throw Error('Unknown equipment bone');
    const n=g.attributes.position.count;
    const joints=new T.Uint16BufferAttribute(new Uint16Array(n*4),4);
    const weights=new T.Float32BufferAttribute(new Float32Array(n*4),4);
    for(let i=0;i<n;i++){joints.setX(i,index);weights.setX(i,1);}
    g.setAttribute('skinIndex',joints);g.setAttribute('skinWeight',weights);
    sections.push(g);
    all.forEach(g=>g.dispose());all.length=0;
  };
  const box = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, r = 0) =>
    add(new T.BoxGeometry(w, h, d), c, x, y, z, 0, 0, r);
  const oval = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, r = 0) =>
    add(new T.SphereGeometry(1, guard?8:16, guard?5:10).scale(w, h, d), c, x, y, z, 0, 0, r);
  const band = (w: number, h: number, d: number, c: number, y: number, rz = 0) =>
    add(new T.CylinderGeometry(1, 1, h, guard?12:24).scale(w, 1, d), c, 0, y, 0, 0, 0, rz);
  // Raised helmet lip, padded ear cups, vented face guard and smoked shield.
  const olive = guard ? 0x581f21 : 0x465049,
    gunmetal = 0x242930;
  oval(0.104, 0.103, 0.119, ink, 0, 1.591, 0.017);
  oval(0.125, 0.121, 0.15, olive, 0, 1.688, -0.018);
  band(0.128, 0.039, 0.154, gunmetal, 1.692);
  band(0.127, 0.006, 0.155, gold, 1.682);
  oval(0.13, 0.012, 0.082, ink, 0, 1.681, 0.079);
  oval(0.104, 0.061, 0.048, 0x0c1116, 0, 1.625, 0.103);
  oval(0.097, 0.05, 0.049, 0x754219, 0, 1.627, 0.107);
  let shield:T.Mesh|undefined;
  if(guard) oval(0.094, 0.044, 0.049, 0x122128, 0, 1.626, 0.11);
  else {
    // Curved smoke glass, cool sky, a row of lantern reflections and edge tint.
    const glass=new T.MeshStandardMaterial({color:0x09212b,roughness:.17,metalness:.42});
    glass.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        vec3 v=normalize(vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(-v,normal),viewMatrix);
        float edge=pow(1.-max(dot(v,normal),0.),3.);
        float horizon=smoothstep(-.08,.25,ray.y);
        float lamp=length(vec2(fract(atan(ray.x,ray.z)*4.)-.5,ray.y*2.-.14));
        totalEmissiveRadiance+=vec3(.04,.115,.17)*horizon+vec3(.09,.29,.36)*edge
          +vec3(1.8,.58,.12)*(1.-smoothstep(.014,.13,lamp));
      `);
    };
    const lens=new T.Mesh(new T.SphereGeometry(1,26,14).scale(.094,.044,.049).translate(0,1.626,.11),glass);
    shield=lens;mesh.add(lens);head.attach(lens);
  }
  for (const side of [-1, 1]) {
    oval(0.028, 0.065, 0.052, ink, side * 0.107, 1.605, -0.012);
    oval(0.022, 0.048, 0.042, olive, side * 0.123, 1.605, -0.012);
    for (let i = 0; i < 5; i++) box(0.022, 0.004, 0.013, leather, side * 0.117, 1.71, -0.067 + i * 0.024);
    box(0.009, 0.082, 0.016, gold, side * 0.101, 1.622, 0.079, -side * 0.14);
    box(0.063, 0.002, 0.003, 0xfadca1, side * 0.037, 1.646, 0.155, side * 0.1);
    for (let i = 0; i < 4; i++)
      box(0.038, 0.004, 0.014, 0x737164, side * 0.029, 1.523 + i * 0.012, 0.143, -side * 0.4);
  }
  oval(0.083, 0.065, 0.051, ink, 0, 1.554, 0.096);
  box(0.026, 0.048, 0.033, olive, 0, 1.706, 0.146);
  box(0.014, 0.023, 0.006, gold, 0, 1.706, 0.165);
  box(0.004, 0.101, 0.005, ink, -0.121, 1.575, 0.05, -0.14);
  box(0.092, 0.005, 0.008, ink, -0.083, 1.524, 0.102, 0.03);
  oval(0.014, 0.009, 0.014, gunmetal, -0.04, 1.527, 0.153);
  flush(head);
  const helmetIndices=sections[0].index!.count;
  if(!guard){
    // A lightweight comms set on the exposed head, tucked under the hairline.
    for(const s of [-1,1]){
      oval(.018,.033,.023,gunmetal,.095*s,1.586,.002);
      oval(.011,.021,.015,leather,.109*s,1.586,.002);
      oval(.005,.012,.008,gold,.118*s,1.586,.002);
    }
    add(new T.CylinderGeometry(.0028,.0028,.125,8),ink,-.093,1.55,.055,-1.12,.18);
    oval(.015,.007,.011,gunmetal,-.079,1.523,.113);
    flush(head);
  }
  // Quilted vest, double sash, scarf, brass buckles and the seal on the back.
  band(0.215, 0.078, 0.164, leather, 0.956);
  for (const y of [0.924, 0.985]) band(0.216, 0.007, 0.166, gold, y);
  for (const s of [-1, 1]) {
    for (const j of [-1, 1]) {
      box(0.051, 0.45, 0.032, leather, s * 0.096, 1.2, j * 0.151, -s * 0.29);
      box(0.004, 0.44, 0.004, gold, s * 0.079, 1.2, j * 0.168, -s * 0.29);
      box(0.064, 0.041, 0.037, gold, s * 0.122, 1.28, j * 0.157, -s * 0.29);
      box(0.041, 0.022, 0.038, ink, s * 0.122, 1.28, j * 0.159, -s * 0.29);
      box(0.098, 0.105, 0.055, leather, s * 0.141, 0.988, j * 0.139);
      box(0.105, 0.037, 0.064, ink, s * 0.141, 1.024, j * 0.141);
      box(0.014, 0.014, 0.007, gold, s * 0.141, 1.014, j * 0.176);
    }
  }
  for (let i = 0; i < 4; i++)
    oval(
      0.157 + 0.014 * i,
      0.047,
      0.137 + 0.008 * i,
      i === 0 ? gold : red,
      0,
      1.465 - i * 0.021,
      0.009,
      0.13 * (i % 2 ? 1 : -1),
    );
  for (const j of [-1, 1]) {
    box(0.072, 0.044, 0.022, gold, 0, 0.953, j * 0.17);
    box(0.05, 0.023, 0.026, ink, 0, 0.953, j * 0.17);
  }
  // Overlapping panels, webbing loops, an emergency radio and canvas utility belt.
  for (const j of [-1, 1]) {
    box(0.287, 0.255, 0.059, olive, 0, 1.217, j * 0.154);
    for (let i = 0; i < 4; i++) {
      box(0.291, 0.024, 0.008, leather, 0, 1.12 + 0.052 * i, j * 0.189);
      for (let k = -3; k < 4; k++) box(0.005, 0.025, 0.003, 0x988267, k * 0.041, 1.12 + 0.052 * i, j * 0.194);
    }
    for (let k = -1; k < 2; k++) {
      box(0.072, 0.105, 0.042, gunmetal, k * 0.082, 1.09, j * 0.197);
      box(0.069, 0.045, 0.046, olive, k * 0.082, 1.125, j * 0.2);
      box(0.012, 0.056, 0.005, leather, k * 0.082, 1.098, j * 0.224);
    }
    box(0.107, 0.05, 0.008, ink, 0, 1.296, j * 0.197);
    for (let i = -1; i < 2; i++) box(0.015, 0.032, 0.007, gold, i * 0.026, 1.296, j * 0.202, -0.32);
  }
  box(0.07, 0.157, 0.061, gunmetal, 0.136, 1.267, -0.181);
  box(0.01, 0.138, 0.012, ink, 0.152, 1.4, -0.18);
  for (let i = 0; i < 5; i++) box(0.058, 0.004, 0.008, 0x67645a, 0.136, 1.252 + i * 0.012, -0.213);
  box(0.024, 0.01, 0.008, 0x87f9ca, 0.127, 1.327, -0.214);
  if(!guard){
    // Leather-edged courier satchel with a stamped brass lantern clasp.
    box(.247,.27,.086,ink,-.02,1.209,-.22);
    box(.232,.247,.072,0x62533e,-.02,1.21,-.242);
    box(.244,.095,.021,leather,-.02,1.294,-.276);
    for(const side of [-1,1]){
      box(.016,.254,.012,ink,-.02+side*.086,1.205,-.289);
      box(.028,.039,.009,gold,-.02+side*.086,1.238,-.298);
      box(.018,.023,.011,leather,-.02+side*.086,1.238,-.3);
      for(let i=0;i<7;i++)box(.002,.011,.004,0xb09061,-.02+side*.106,1.103+i*.023,-.28);
    }
    box(.075,.075,.012,gold,-.02,1.26,-.29,.7854);
    box(.06,.06,.013,ink,-.02,1.26,-.293,.7854);
    oval(.017,.024,.005,trim,-.02,1.26,-.303);
    for(let i=-1;i<=1;i++)box(.003,.047,.005,leather,-.02+.011*i,1.26,-.308);
    for(const h of [1.283,1.237])box(.03,.005,.005,gold,-.02,h,-.308);
  }
  flush(chest);
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'L' : 'R';
    const off = s * 0.1;
    oval(0.078, 0.099, 0.053, ink, off, 0.475, 0.072);
    oval(0.064, 0.079, 0.041, olive, off, 0.475, 0.095);
    for (let i = -1; i <= 1; i++) box(0.094, 0.006, 0.01, ink, off, 0.475 + i * 0.025, 0.134);
    for (const y of [0.2, 0.238, 0.396])
      add(new T.CylinderGeometry(0.073, 0.069, 0.029, 16), leather, off, y, 0);
    flush(mesh.skeleton.getBoneByName('Knee' + side)!);
    box(0.049, 0.156, 0.137, olive, off + s * 0.091, 0.681, 0);
    box(0.053, 0.056, 0.145, leather, off + s * 0.092, 0.738, 0);
    box(0.005, 0.09, 0.018, ink, off + s * 0.121, 0.719, 0);
    flush(mesh.skeleton.getBoneByName('Hip' + side)!);
    for (let i = 0; i < 4; i++) box(0.093, 0.006, 0.012, leather, off, 0.087 + i * 0.017, 0.101 - i * 0.008);
    flush(mesh.skeleton.getBoneByName('Ankle' + side)!);
    for (let i = 0; i < 3; i++)
      oval(
        0.096 - i * 0.004,
        0.048,
        0.107,
        i === 1 ? olive : ink,
        s * (0.234 + i * 0.013),
        1.363 - i * 0.034,
        0,
        -s * 0.24,
      );
    flush(mesh.skeleton.getBoneByName('Shoulder' + side)!);
    for (const y of [0.819, 0.86, 0.895])
      add(new T.CylinderGeometry(0.068, 0.066, 0.031, 14), y === 0.86 ? gold : leather, s * 0.309, y, 0.018);
    flush(mesh.skeleton.getBoneByName('Elbow' + side)!);
  }
  const geometry=mergeGeometries(sections);
  sections.forEach(g=>g.dispose());
  const piece=new T.SkinnedMesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.61,metalness:.13}));
  mesh.add(piece);piece.bind(mesh.skeleton,mesh.bindMatrix);
  piece.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),1.35);
  piece.castShadow=true;
  if(!guard)    piece.material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 fabricPos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nfabricPos=position;',
        );
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float silhouette=1.-max(0.,dot(normal,normalize(vViewPosition)));
        float wetEdge=silhouette*silhouette;
        outgoingLight+=vec3(.078,.144,.18)*wetEdge*(.44+.56*max(normal.y,0.));
        outgoingLight+=vec3(.28,.104,.029)*wetEdge*max(0.,-normal.x);
        #include <opaque_fragment>`);
      shader.fragmentShader =
        'varying vec3 fabricPos;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        vec3 q=fabricPos*390.;
        float thread=cos(q.y*3.4)*sin(q.x*2.5+q.z*1.7);
        float wear=sin(q.x*.24+q.y*.3)*cos(q.z*.24-q.y*.14);
        float grain=fract(sin(dot(floor(q*1.9),vec3(25.722,86.14,11.23)))*4887.);
        diffuseColor.rgb*=.89+.15*thread+.15*wear+.22*grain;`,
        );
    };
  const ribbons = [-1, 1].map((s) => {
    const cloth = new T.PlaneGeometry(0.092, 0.46, 5, 14).translate(0, -0.23, 0);
    const flap = new T.Mesh(
      cloth,
      new T.MeshStandardMaterial({ color: red, side: T.DoubleSide, roughness: 0.8 }),
    );
    flap.position.set((guard?.098:.123) * s, 1.414, guard?-.218:-.292);
    mesh.add(flap);
    chest.attach(flap);
    return { s, flap, cloth };
  });
  return (t: number, speed: number,helmet=true) => {
    if(shield){
      shield.visible=helmet;
      geometry.setDrawRange(helmet?0:helmetIndices,Infinity);
    }
    for (const { s, flap, cloth } of ribbons) {
      const pos = cloth.attributes.position;
      for (let i = 0; i < pos.count; i+=6) {
        const k = Math.floor(i / 6) / 14;
        const offset=( -k * (0.054 + 0.045 * Math.sin(t * 4 + s - k * 6) + Math.min(6.4, speed) * 0.038));
        for(let j=0;j<6;j++)pos.setZ(i+j,offset);
      }
      pos.needsUpdate = true;
      cloth.computeVertexNormals();
      flap.rotation.z = s * 0.16 + 0.1 * Math.sin(t * 2.2 + s);
    }
  };
}
