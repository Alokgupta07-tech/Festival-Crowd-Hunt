// The same metres and obstruction tests drive navigation, server hits and the map.
export const districts = [
  { name: 'North Market', x: 0, z: -52, color: 0xb94536 },
  { name: 'Promenade', x: 0, z: 0, color: 0xb78438 },
  { name: 'Jade Gardens', x: 0, z: 52, color: 0x267356 },
  { name: 'Clock Court', x: -52, z: 0, color: 0x4361a1 },
  { name: 'Wheel Fair', x: 52, z: 0, color: 0xbb4558 },
  { name: 'Harbour', x: -52, z: 52, color: 0x317282 },
  { name: 'Craft Yard', x: 52, z: 52, color: 0xa44f27 },
  { name: 'Moon Shrine', x: -52, z: -52, color: 0x725a96 },
  { name: 'Silk Quarter', x: 52, z: -52, color: 0xc16178 },
];
export const outskirts = districts.filter((d) => d.x || d.z);
export const houses = outskirts.flatMap((d) =>
  [-15, 15].flatMap((x) => [-16, 0, 16].map((z) => ({ x: d.x + x, z: d.z + z, color: d.color }))),
);
// Painted timber barriers line the service alleys outside the parade routes.
export const hurdles = outskirts.flatMap((d) =>
  [-1, 1].flatMap((side) =>
    [
      [-13, 1],
      [13, 1.9],
    ].map(([z, height]) => ({ x: d.x + side * 23, z: d.z + z, height })),
  ),
);
export function hurdleAt(x: number, z: number, r = 0) {
  const d = district(x, z);
  if (Math.abs(Math.abs(x - d.x) - 23) > 1.75 + r) return;
  return hurdles.find((h) => Math.abs(x - h.x) < 1.75 + r && Math.abs(z - h.z) < 0.34 + r);
}
export const population = 1536;
export const limit = 78;
export function district(x: number, z: number) {
  return districts.find((d) => Math.abs(d.x - x) <= 26 && Math.abs(d.z - z) <= 26) ?? districts[1];
}
export function houseAt(x: number, z: number) {
  const d = district(x, z);
  if (!d.x && !d.z) return;
  const dx = x - d.x,
    dz = z - d.z;
  const a = outskirts.indexOf(d) * 6 + (dx < 0 ? 0 : 3) + Math.max(0, Math.min(2, 1 + Math.round(dz / 16)));
  return houses[a];
}
// Roof height includes the terrace slab. Exterior stairs climb toward the north.
export function floorAt(x: number, z: number, y: number) {
  const hurdle = hurdleAt(x, z);
  if (hurdle && y >= hurdle.height - 0.05) return hurdle.height;
  const h = houseAt(x, z);
  if (!h) return 0;
  const u = x - h.x,
    v = z - h.z;
  if (u >= 4 && u <= 6 && Math.abs(v) <= 5) return Math.min(3.6, (5 - v) * 0.4);
  return Math.abs(u) <= 4 && Math.abs(v) <= 5 && y >= 3.55 ? 3.6 : 0;
}
export function cityFree(x: number, z: number, r = 0.32, y = 0) {
  if (Math.max(Math.abs(x), Math.abs(z)) + r >= limit) return false;
  if (Math.abs(Math.abs(x) - 16) < 2.6 + r && Math.abs(z) > 3 - r && Math.abs(z) < 15 + r) return false;
  if (Math.abs(x + 52) < 2.5 + r && Math.abs(z + 24) < 2.5 + r) return false;
  if (Math.abs(x - 52) < 3 + r && Math.abs(z + 23) < 1 + r) return false;
  if (Math.abs(x + 52) < 1 + r && Math.abs(z - 75) < 1 + r) return false;
  if (Math.abs(x) < 13 + r && Math.abs(z) > 18.65 - r && Math.abs(z) < 22 + r && Math.abs(x) > 6 - r)
    return false;
  if (Math.abs(x) < 5.5 + r && z < -19.5 + r && z > -25 - r) return false;

  const hurdle = hurdleAt(x, z, r);
  if (hurdle && y < hurdle.height - 0.05) return false;
  const h = houseAt(x, z);
  if (!h) return true;
  const u = x - h.x,
    v = z - h.z;
  if (Math.abs(u) > 6 + r || Math.abs(v) > 5 + r) return true;
  if (y >= 3.55) return true;
  if (u >= 4 && u < 6 + r && Math.abs(v) < 5 && floorAt(x, z, y) > y + 0.32) return false;
  if (u > 4 && Math.abs(v) <= 5 && Math.abs(floorAt(x, z, y) - y) < 0.33) return true;
  if (Math.abs(Math.abs(u) - 4) < 0.13 + r && Math.abs(v) < 5 + r) return false;
  if (Math.abs(Math.abs(v) - 5) < 0.13 + r && Math.abs(u) < 4 + r && Math.abs(u) > 1.3 - r) return false;
  if (Math.abs(u + 2.6) < 0.68 + r && Math.abs(v) < 1.5 + r) return false;
  return true;
}
export function inWater(x: number, z: number) {
  return z > 74 && x < -27;
}
