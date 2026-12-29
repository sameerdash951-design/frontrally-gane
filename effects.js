/* effects.js: tyre marks, wheel particles and weather. All buffers are made once and reused,
   so nothing new is created while driving. What to draw comes from surfaces.js, which reads the real wheels. */
import * as THREE from 'three';
import { surfaceOf, wheelEffects } from './surfaces.js';
import { quality } from './quality.js';

const MARKS = 2400, MARK_LIFE = 30, PARTICLES = 1400, WEATHER = 1600;

export const MARK_VERTEX = `
attribute vec4 tint; attribute float born; uniform float time; uniform float life; varying vec4 vTint;
void main(){ vTint = tint; vTint.a *= clamp((life - (time - born)) / (life * 0.4), 0.0, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const MARK_FRAGMENT = `
varying vec4 vTint;
void main(){ if (vTint.a < 0.01) discard; gl_FragColor = vTint;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export const POINT_VERTEX = `
attribute vec4 tint; attribute float size; attribute float hard; uniform float scale; varying vec4 vTint; varying float vHard;
void main(){ vTint = tint; vHard = hard; vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(180.0, size * scale / max(0.3, -mv.z)); vTint.a *= smoothstep(0.3, 2.0, -mv.z);
  gl_Position = projectionMatrix * mv; }`;
export const POINT_FRAGMENT = `
varying vec4 vTint; varying float vHard;
void main(){ float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = vHard > 0.5 ? step(r, 0.8) : smoothstep(1.0, 0.1, r);
  if (a * vTint.a < 0.01) discard; gl_FragColor = vec4(vTint.rgb, vTint.a * a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/* snow, dust motes and mist: moved entirely on the graphics chip, wrapped in a box around the camera */
export const WEATHER_VERTEX = `
attribute vec3 seed; uniform float time; uniform vec3 centre; uniform vec3 box; uniform vec3 wind; uniform float scale; uniform float size; varying float fade;
void main(){ vec3 p = seed * box + wind * time * (0.7 + 0.6 * seed.x);
  p.x += sin(time * 0.9 + seed.z * 40.0) * 0.5;
  p = mod(p - centre + box * 0.5, box) - box * 0.5 + centre;
  vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = -mv.z;
  fade = smoothstep(0.5, 4.0, d) * (1.0 - smoothstep(box.x * 0.3, box.x * 0.5, d));
  gl_PointSize = min(220.0, size * (0.6 + 0.8 * seed.y) * scale / max(0.3, d));
  gl_Position = projectionMatrix * mv; }`;
export const WEATHER_FRAGMENT = `
uniform vec3 colour; uniform float opacity; varying float fade;
void main(){ float a = smoothstep(1.0, 0.0, length(gl_PointCoord - 0.5) * 2.0) * opacity * fade;
  if (a < 0.008) discard; gl_FragColor = vec4(colour, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const WEATHER_LOOKS = {
  snow: { colour: 0xffffff, size: 0.09, opacity: 0.85, wind: [0.5, -1.5, 0.3], box: [46, 18, 46], lift: 0, count: 1 },
  dust: { colour: 0xe0b884, size: 0.05, opacity: 0.5, wind: [2.6, 0.05, 0.9], box: [50, 9, 50], lift: -2, count: 0.5 },
  mist: { colour: 0xcddbd2, size: 7, opacity: 0.05, wind: [0.35, 0, 0.15], box: [90, 2.5, 90], lift: -2.2, count: 0.08 }
};

export function createEffects(scene, renderer, camera, kind) {
  const dynamic = (geometry, name, itemSize, count) => {
    const a = new THREE.BufferAttribute(new Float32Array(count * itemSize), itemSize);
    a.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, a); return a;
  };
  const scale = { value: 800 }, clock = { value: 0 };
  const colourCache = new Map();
  const colour = hex => colourCache.get(hex) || colourCache.set(hex, new THREE.Color(hex)).get(hex);

  /* ---- tyre marks: a ring of quads, the oldest is overwritten ---- */
  const markGeo = new THREE.BufferGeometry();
  const markPos = dynamic(markGeo, 'position', 3, MARKS * 4), markTint = dynamic(markGeo, 'tint', 4, MARKS * 4), markBorn = dynamic(markGeo, 'born', 1, MARKS * 4);
  const index = new Uint16Array(MARKS * 6);
  for (let i = 0; i < MARKS; i++) index.set([0, 2, 1, 1, 2, 3].map(k => i * 4 + k), i * 6);
  markGeo.setIndex(new THREE.BufferAttribute(index, 1));
  const marks = new THREE.Mesh(markGeo, new THREE.ShaderMaterial({ uniforms: { time: clock, life: { value: MARK_LIFE } }, vertexShader: MARK_VERTEX, fragmentShader: MARK_FRAGMENT,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  marks.frustumCulled = false; marks.renderOrder = 1; scene.add(marks);
  let nextMark = 0, marksChanged = false;
  const trails = new WeakMap();                                  // wheel -> where its mark ended
  function mark(wheel, strength, hex) {
    const p = wheel.contact.point;
    let t = trails.get(wheel);
    if (!t) trails.set(wheel, t = { on: false, x: 0, y: 0, z: 0, l: [0, 0, 0], r: [0, 0, 0], a: 0 });
    const dx = p[0] - t.x, dz = p[2] - t.z, gap = Math.hypot(dx, dz);
    if (t.on && gap < 0.22) return;                              // wait until the wheel has moved far enough
    const half = 0.14, nx = gap ? -dz / gap * half : 0, nz = gap ? dx / gap * half : 0, y = p[1] + 0.012;
    const left = [p[0] + nx, y, p[2] + nz], right = [p[0] - nx, y, p[2] - nz], alpha = Math.min(0.8, strength);
    if (t.on && gap < 2.5) {                                     // a longer gap means the car was moved, not driven
      const i = nextMark, c = colour(hex); nextMark = (nextMark + 1) % MARKS;
      const start = t.fresh ? [left, right] : [t.l, t.r];
      markPos.array.set([...start[0], ...start[1], ...left, ...right], i * 12);
      for (let k = 0; k < 4; k++) { markTint.array.set([c.r, c.g, c.b, k < 2 ? t.a : alpha], (i * 4 + k) * 4); markBorn.array[i * 4 + k] = clock.value; }
      marksChanged = true; t.fresh = false;
    } else { t.fresh = true; }
    t.on = true; t.x = p[0]; t.y = y; t.z = p[2]; t.l = left; t.r = right; t.a = t.fresh ? 0 : alpha;
  }
  const lift = wheel => { const t = trails.get(wheel); if (t) t.on = false; };

  /* ---- particles thrown by the wheels ---- */
  const dotGeo = new THREE.BufferGeometry();
  const pos = dynamic(dotGeo, 'position', 3, PARTICLES), tint = dynamic(dotGeo, 'tint', 4, PARTICLES), size = dynamic(dotGeo, 'size', 1, PARTICLES), hard = dynamic(dotGeo, 'hard', 1, PARTICLES);
  const dots = new THREE.Points(dotGeo, new THREE.ShaderMaterial({ uniforms: { scale }, vertexShader: POINT_VERTEX, fragmentShader: POINT_FRAGMENT, transparent: true, depthWrite: false }));
  dots.frustumCulled = false; dots.renderOrder = 2; scene.add(dots);
  const pool = Array.from({ length: PARTICLES }, () => ({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, gravity: 0, drag: 0, size: 0, grow: 0, alpha: 0, floor: 0 }));
  let nextDot = 0, alive = 0;
  function emit(x, y, z, vx, vy, vz, hex, o) {
    const i = nextDot, p = pool[i]; nextDot = (nextDot + 1) % PARTICLES;
    Object.assign(p, o, { life: o.max, vx, vy, vz, floor: y - 0.05 });
    const c = colour(hex), shade = 0.8 + Math.random() * 0.3;
    pos.array.set([x, y, z], i * 3); tint.array.set([c.r * shade, c.g * shade, c.b * shade, o.alpha], i * 4); size.array[i] = o.size; hard.array[i] = o.hard;
  }
  const debt = new WeakMap();                                    // fractions of a particle carried to the next frame
  function spray(wheel, kindOf, rate, car, dt, heading, s) {
    let d = debt.get(wheel); if (!d) debt.set(wheel, d = { smoke: 0, dust: 0, chunk: 0 });
    d[kindOf] = Math.min(4, d[kindOf] + rate * quality.particles * dt);
    const p = wheel.contact.point, back = Math.sign(wheel.omega) || 1, fling = Math.min(9, Math.abs(wheel.omega * wheel.radius - car.speed * 0.6));
    while (d[kindOf] >= 1) {
      d[kindOf] -= 1;
      const r = () => Math.random() - 0.5, out = -back * (0.8 + fling * 0.45);
      const x = p[0] + r() * 0.3 - heading[0] * 0.25 * back, z = p[2] + r() * 0.3 - heading[1] * 0.25 * back;
      if (kindOf === 'chunk') emit(x, p[1] + 0.08, z, heading[0] * out + r() * 2.5, 1 + Math.random() * 2.6, heading[1] * out + r() * 2.5, s.chunkColour,
        { max: 0.7 + Math.random() * 0.5, gravity: 9.8, drag: 0.4, size: 0.035 + Math.random() * 0.05, grow: 0, alpha: 1, hard: 1 });
      else emit(x, p[1] + 0.18, z, heading[0] * out * 0.55 + r() * 1.6, 0.4 + Math.random() * 1.1, heading[1] * out * 0.55 + r() * 1.6, kindOf === 'smoke' ? 0xc8ccd2 : s.colour,
        { max: kindOf === 'smoke' ? 1.6 : 1.1 + Math.random(), gravity: kindOf === 'smoke' ? -0.5 : 0.35, drag: 1.6, size: 0.35, grow: kindOf === 'smoke' ? 1.5 : 1.9, alpha: kindOf === 'smoke' ? 0.22 : 0.32, hard: 0 });
    }
  }

  /* ---- weather ---- */
  let weather = null;
  const look = WEATHER_LOOKS[kind];
  if (look) {
    const g = new THREE.BufferGeometry(), seeds = Float32Array.from({ length: WEATHER * 3 }, () => Math.random());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WEATHER * 3), 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seeds, 3));
    weather = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: WEATHER_VERTEX, fragmentShader: WEATHER_FRAGMENT, transparent: true, depthWrite: false,
      uniforms: { time: clock, scale, size: { value: look.size }, opacity: { value: look.opacity }, colour: { value: new THREE.Color(look.colour) },
        centre: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(...look.box) }, wind: { value: new THREE.Vector3(...look.wind) } } }));
    weather.frustumCulled = false; weather.renderOrder = 3; scene.add(weather);
  }

  const dims = new THREE.Vector2();
  return {
    /* drivers: [{car, heading: [x, z], braking, near}] ; near = false leaves out particles for far-away cars */
    update(dt, drivers) {
      clock.value += dt;
      renderer.getDrawingBufferSize(dims); scale.value = dims.y * 0.5 * camera.projectionMatrix.elements[5];
      for (const { car, heading, braking, near } of drivers) for (const wheel of car.wheels) {
        const e = wheelEffects(wheel, car.speed, braking);
        if (!wheel.contact || e.mark <= 0) lift(wheel); else mark(wheel, e.mark, surfaceOf(wheel.contact.name).mark);
        if (!wheel.contact || !near) continue;
        const s = surfaceOf(wheel.contact.name), c = Math.cos(wheel.steer), n = Math.sin(wheel.steer);
        const h = [heading[0] * c + heading[1] * n, heading[1] * c - heading[0] * n];
        for (const k of ['smoke', 'dust', 'chunk']) if (e[k] > 0) spray(wheel, k, e[k], car, dt, h, s);
      }
      alive = 0;
      for (let i = 0; i < PARTICLES; i++) {
        const p = pool[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) { tint.array[i * 4 + 3] = 0; size.array[i] = 0; continue; }
        alive++;
        const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.gravity * dt;
        pos.array[i * 3] += p.vx * dt; pos.array[i * 3 + 2] += p.vz * dt;
        const y = pos.array[i * 3 + 1] + p.vy * dt;
        if (y < p.floor) { p.vx *= 0.4; p.vz *= 0.4; p.vy = 0; }
        pos.array[i * 3 + 1] = Math.max(p.floor, y);
        size.array[i] += p.grow * dt;
        tint.array[i * 4 + 3] = p.alpha * Math.min(1, p.life / p.max * 1.6);
      }
      for (const a of [pos, tint, size, hard]) a.needsUpdate = true;
      if (marksChanged) { markPos.needsUpdate = markTint.needsUpdate = markBorn.needsUpdate = true; marksChanged = false; }
      if (weather) {
        weather.geometry.setDrawRange(0, Math.min(WEATHER, Math.round(WEATHER * 0.75 * look.count * quality.weather)));
        weather.material.uniforms.centre.value.copy(camera.position).y += look.lift;
      }
    },
    /* wipe everything, for a new race */
    clear() {
      markTint.array.fill(0); markTint.needsUpdate = true;
      for (let i = 0; i < PARTICLES; i++) { pool[i].life = 0; size.array[i] = 0; }
      size.needsUpdate = true;
    },
    get alive() { return alive; }
  };
}
