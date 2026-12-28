

/* track.js: the circuit as plain data (no library imports, so it can be tested). */
const POINTS = [[0, -40], [0, 60], [0, 150], [40, 218], [120, 232], [190, 190], [180, 112], [112, 72], [128, 4], [192, -55], [160, -128], [65, -142], [12, -105]];
const ROAD_HALF = 6;
const PAD = { x: -60, z: 20, half: 32 };                 // proving ground west of the start

function createTrack(spacing = 4) {
  const n = POINTS.length, fine = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map(k => POINTS[(i + k + n) % n]);
    for (let s = 0; s < 40; s++) {
      const t = s / 40;
      fine.push([0, 1].map(a => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t ** 3)));
    }
  }
  const len = [0];
  for (let i = 1; i <= fine.length; i++) { const a = fine[i - 1], b = fine[i % fine.length]; len.push(len[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = len[fine.length], count = Math.round(total / spacing), samples = [];
  for (let k = 0, i = 0; k < count; k++) {
    const d = k * total / count;
    while (len[i + 1] < d) i++;
    const a = fine[i], b = fine[(i + 1) % fine.length], f = (d - len[i]) / (len[i + 1] - len[i] || 1);
    samples.push({ x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, d });
  }
  samples.forEach((p, k) => {
    const a = samples[(k + count - 1) % count], b = samples[(k + 1) % count], l = Math.hypot(b.x - a.x, b.z - a.z);
    p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l;
    p.lx = p.tz; p.lz = -p.tx;                                  // unit vector to the left
    p.yaw = Math.atan2(p.tx, p.tz);
  });
  samples.forEach((p, k) => {                                   // signed curvature, + bends left
    const a = samples[(k + count - 2) % count], b = samples[(k + 2) % count];
    p.curve = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) / (4 * total / count);
    p.snow = k / count > 0.52 && k / count < 0.74;              // one snow-covered section
  });
  function nearest(x, z) {
    let best = 0, dist = Infinity;
    for (let i = 0; i < count; i++) { const d = (samples[i].x - x) ** 2 + (samples[i].z - z) ** 2; if (d < dist) { dist = d; best = i; } }
    return { index: best, dist: Math.sqrt(dist) };
  }
  return { samples, total, count, spacing: total / count, nearest };
}


export { POINTS, ROAD_HALF, PAD, createTrack };
