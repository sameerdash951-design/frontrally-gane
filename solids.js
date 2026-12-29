/* solids.js: closed, solid geometry for the props whose packed meshes are broken (rocks, arch, guard rail).
   Pure arrays, no library imports. Colours are per vertex, with darkening near the ground as ambient occlusion. */
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - ix), v = f(y - iy), w = f(z - iz);
  const mix = (a, b, t) => a + (b - a) * t, at = (i, j, k) => hash(ix + i, iy + j, iz + k);
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}
const fbm = (x, y, z) => noise(x, y, z) * 0.6 + noise(x * 2.3, y * 2.3, z * 2.3) * 0.28 + noise(x * 5.1, y * 5.1, z * 5.1) * 0.12;
const mixColour = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/* per vertex: stone colour with mottling, an optional cap (snow or moss) on faces that look up, darker near the base */
function paint(P, I, N, look, height) {
  const C = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2], up = N[i + 1];
    let c = mixColour(look.stone, look.dark, fbm(x * 1.7 + 9, y * 4, z * 1.7));
    if (look.cap) c = mixColour(c, look.cap, Math.max(0, Math.min(1, (up - look.capFrom) * 4 + (fbm(x * 3, y * 3, z * 3) - 0.5))));
    const ao = 0.5 + 0.5 * Math.min(1, Math.max(0, y / (height * 0.45)));
    C[i] = c[0] * ao; C[i + 1] = c[1] * ao; C[i + 2] = c[2] * ao;
  }
  return C;
}
export function normalsOf(P, I) {
  const N = new Float32Array(P.length);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[v + k] += n[k];
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}

/* a subdivided icosahedron, pushed in and out by noise: one closed skin with no holes */
export function rock(seed, [w, h, d], look, level = 3) {
  const t = (1 + Math.sqrt(5)) / 2;
  const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v => v.map(c => c / Math.hypot(1, t)));
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let l = 0; l < level; l++) {
    const mids = new Map(), mid = (a, b) => {
      const key = a < b ? a + ',' + b : b + ',' + a;
      if (!mids.has(key)) { const v = [0, 1, 2].map(k => (V[a][k] + V[b][k]) / 2), n = Math.hypot(...v); mids.set(key, V.push(v.map(c => c / n)) - 1); }
      return mids.get(key);
    };
    F = F.flatMap(([a, b, c]) => { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
  }
  const P = new Float32Array(V.length * 3);
  V.forEach(([x, y, z], i) => {
    /* big lumps plus flat facets, like broken stone */
    let r = 0.62 + 0.75 * fbm(x * 1.4 + seed, y * 1.4, z * 1.4 - seed);
    r = Math.min(r, 0.92 + 0.2 * noise(x * 2.6 - seed, y * 2.6, z * 2.6));
    P[i * 3] = x * r * w / 2; P[i * 3 + 1] = Math.max(0, (y * r + 0.45) * h / 1.45); P[i * 3 + 2] = z * r * d / 2;
  });
  const I = Uint32Array.from(F.flat()), N = normalsOf(P, I);
  return { P, I, C: paint(P, I, N, look, h) };
}

/* a closed tube with end caps, swept along half an ellipse: a natural rock arch the road passes under */
export function arch(seed, inner, rise, thick, depth, look) {
  const S = 40, R = 20, P = [], I = [];
  for (let s = 0; s <= S; s++) {
    const a = s / S * Math.PI, cx = Math.cos(a) * (inner + thick / 2), cy = Math.sin(a) * (rise + thick / 2);
    let ox = Math.cos(a) / (inner + thick / 2), oy = Math.sin(a) / (rise + thick / 2); const l = Math.hypot(ox, oy); ox /= l; oy /= l;
    const foot = 1 + 0.5 * Math.pow(Math.abs(Math.cos(a)), 4);
    for (let r = 0; r < R; r++) {
      const b = r / R * Math.PI * 2, c = Math.cos(b), q = Math.sin(b);
      const k = 0.8 + 0.55 * fbm(s * 0.23 + seed, r * 0.45, seed) ;
      const out = Math.sign(c) * Math.pow(Math.abs(c), 0.6) * thick / 2 * foot * (c > 0 ? k * 1.25 : 0.85 + 0.2 * k);
      P.push(cx + ox * out, Math.max(-1, cy + oy * out), Math.sign(q) * Math.pow(Math.abs(q), 0.6) * depth / 2 * foot * k);
    }
  }
  for (let s = 0; s < S; s++) for (let r = 0; r < R; r++) {
    const a = s * R + r, b = s * R + (r + 1) % R, c = a + R, d = b + R;
    I.push(a, c, b, b, c, d);
  }
  for (const [s, flip] of [[0, false], [S, true]]) {
    const first = s * R, mid = P.length / 3, m = [0, 0, 0];
    for (let r = 0; r < R; r++) for (let k = 0; k < 3; k++) m[k] += P[(first + r) * 3 + k] / R;
    P.push(...m);
    for (let r = 0; r < R; r++) { const a = first + r, b = first + (r + 1) % R; flip ? I.push(mid, b, a) : I.push(mid, a, b); }
  }
  /* wind every triangle so the normals point outwards */
  let volume = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]].map(i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
    volume += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  if (volume < 0) for (let t = 0; t < I.length; t += 3) [I[t + 1], I[t + 2]] = [I[t + 2], I[t + 1]];
  const F = Float32Array.from(P), U = Uint32Array.from(I);
  return { P: F, I: U, C: paint(F, U, normalsOf(F, U), look, rise) };
}

/* a corrugated beam on two posts, 1.2 long, 0.3 high and 0.1 deep like the model it replaces */
export function guardRail() {
  const P = [], I = [], C = [];
  const box = (x0, x1, y0, y1, z0, z1, colour) => {
    const b = P.length / 3;
    for (const z of [z0, z1]) for (const y of [y0, y1]) for (const x of [x0, x1]) { P.push(x, y, z); C.push(...colour.map(c => c * (0.65 + 0.35 * Math.min(1, y / 0.2)))); }
    for (const [a, c, d, e] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) I.push(b + a, b + c, b + d, b + a, b + d, b + e);
  };
  const steel = [0.62, 0.65, 0.7], shade = [0.45, 0.48, 0.53], post = [0.3, 0.31, 0.34];
  for (const x of [-0.42, 0.42]) box(x - 0.022, x + 0.022, 0, 0.284, -0.022, 0.018, post);
  box(-0.6, 0.6, 0.15, 0.19, -0.05, 0.05, steel);
  box(-0.6, 0.6, 0.19, 0.245, -0.028, 0.028, shade);
  box(-0.6, 0.6, 0.245, 0.29, -0.05, 0.05, steel);
  /* flat shaded: every face gets its own corners, so the edges stay crisp */
  const Pf = [], Cf = [];
  for (const i of I) { Pf.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); Cf.push(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]); }
  return { P: Float32Array.from(Pf), I: Uint32Array.from({ length: Pf.length / 3 }, (_, i) => i), C: Float32Array.from(Cf) };
}

export const LOOKS = {
  snowRock: { stone: [0.21, 0.23, 0.27], dark: [0.07, 0.08, 0.1], cap: [0.83, 0.87, 0.94], capFrom: 0.55 },
  mossRock: { stone: [0.19, 0.15, 0.11], dark: [0.06, 0.05, 0.04], cap: [0.07, 0.12, 0.03], capFrom: 0.68 },
  redRock: { stone: [0.45, 0.2, 0.1], dark: [0.2, 0.08, 0.045], cap: [0.55, 0.32, 0.17], capFrom: 0.75 }
};
