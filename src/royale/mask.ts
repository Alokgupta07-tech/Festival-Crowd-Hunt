import * as T from 'three';

// Curved brass eye rims, bridge and swept outer corners in head bind coordinates.
function makeMask() {
  const vertices: number[] = [],
    indices: number[] = [];
  for (const sign of [-1, 1]) {
    const offset = vertices.length / 3;
    for (let i = 0; i <= 32; i++) {
      const theta = (i * Math.PI) / 16;
      const x = Math.cos(theta),
        y = Math.sin(theta);
      for (const outer of [false, true]) {
        const wing = outer ? Math.max(0, x) ** 5 : 0;
        const side = 0.033 + (outer ? 0.035 : 0.021) * x + 0.009 * wing;
        vertices.push(
          sign * side,
          1.618 + (outer ? 0.026 : 0.011) * y + 0.019 * wing + 0.004 * x,
          0.134 - 7.5 * side * side,
        );
      }
      const a = offset + 2 * i;
      if (i < 32) indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
const mask = makeMask();
const brass = new T.MeshStandardMaterial({
  color: 0xffbc56,
  metalness: 0.48,
  roughness: 0.32,
  side: T.DoubleSide,
});
export function fitMask(mesh: T.SkinnedMesh) {
  const piece = new T.Mesh(mask, brass);
  mesh.add(piece);
  mesh.skeleton.getBoneByName('Head')!.attach(piece);
  return piece;
}
