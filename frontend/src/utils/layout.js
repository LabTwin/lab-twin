const RINGS = [
  { radius: 24, capacity: 8 },
  { radius: 36, capacity: 14 },
  { radius: 45, capacity: 20 }
];

export function layoutNodes(ids) {
  const sorted = [...ids].sort();
  const out = {};
  let index = 0;
  RINGS.forEach((ring, r) => {
    const take = sorted.slice(index, index + ring.capacity);
    take.forEach((id, i) => {
      const angle = (2 * Math.PI * i) / take.length - Math.PI / 2 + (r % 2 ? Math.PI / take.length : 0);
      out[id] = { x: 50 + ring.radius * Math.cos(angle), y: 50 + ring.radius * Math.sin(angle) };
    });
    index += take.length;
  });
  sorted.slice(index).forEach((id, i, rest) => {
    const angle = (2 * Math.PI * i) / rest.length;
    out[id] = { x: 50 + 47 * Math.cos(angle), y: 50 + 47 * Math.sin(angle) };
  });
  return out;
}
