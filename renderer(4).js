import { map } from './maps.js';
import { addScenery } from './scenery.js';
import { say } from './ui.js';
import * as THREE from 'three';
import { dot, clamp } from './car/vehicle.js';
import { up } from './car/damage.js';
import { ROAD_HALF, PAD } from './game/track.js';
import { main } from './main.js';
import { PRESETS, quality } from './quality.js';
import { SURFACES } from './surfaces.js';

/* renderer.js: sky, lighting, road, snow and scenery. Solid scenery has a matching collider. */

const SUN = new THREE.Vector3(-0.5, 0.52, 0.42).normalize();
let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* tiling value noise, several octaves, in 0..1 */
function noise(size, cells) {
  const out = new Float32Array(size * size);
  let amp = 0.55;
  for (const c of cells) {
    const g = Array.from({ length: c * c }, rand);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / size * c, fy = y / size * c, ix = fx | 0, iy = fy | 0;
      let u = fx - ix, v = fy - iy; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v);
      const at = (i, j) => g[(j % c) * c + (i % c)];
      out[y * size + x] += amp * ((at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v);
    }
    amp *= 0.55;
  }
  return out;
}
function texture(size, pixel, colour) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) img.data.set([...pixel(x, y, y * size + x), 255], (y * size + x) * 4);
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function normalMap(size, height, strength) {
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  return texture(size, (x, y) => {
    const nx = (at(x - 1, y) - at(x + 1, y)) * strength, ny = (at(x, y - 1) - at(x, y + 1)) * strength, l = Math.hypot(nx, ny, 1);
    return [128 + 127 * nx / l, 128 + 127 * ny / l, 128 + 127 / l];
  });
}

/* one tile covers the road's width and 12 m of its length */
function roadMaterial(snowy) {
  const S = 512, grain = noise(S, [8, 32, 128]), patch = noise(S, [3, 6]);
  const track = u => Math.max(0, 1 - Math.min(...[0.18, 0.36, 0.64, 0.82].map(c => Math.abs(u - c))) / 0.055);
  const map = texture(S, (x, y, i) => {
    const u = x / S, speck = (rand() - 0.5) * (snowy ? 14 : 30);
    if (snowy) {
      const dirty = track(u) * (0.55 + patch[i] * 0.45), v = 226 - dirty * 92 + (grain[i] - 0.5) * 30 + speck;
      return [v - 4, v, v + 8];
    }
    const edge = Math.abs(u - 0.5) > 0.445 && Math.abs(u - 0.5) < 0.462, dash = Math.abs(u - 0.5) < 0.007 && y < S / 2;
    if ((edge || dash) && grain[i] > 0.34) return dash ? [214, 172, 66] : [196, 198, 196];
    const frost = Math.max(0, Math.abs(u - 0.5) - 0.4) * 9 * patch[i] * 190;
    const v = 52 + (grain[i] - 0.5) * 34 - track(u) * 9 + (patch[i] - 0.5) * 14 + speck + frost;
    return [v, v + 1, v + 4];
  }, true);
  const rough = texture(S, (x, y, i) => {
    const v = snowy ? 205 - track(x / S) * 90 : 225 - track(x / S) * 55 - Math.max(0, patch[i] - 0.55) * 260;
    return [v, v, v];
  });
  return new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, normalMap: normalMap(S, grain, snowy ? 2.5 : 5), envMapIntensity: 0.6,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
}

const SKY_FRAGMENT = `
uniform vec3 sunDir; varying vec3 dir;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
void main(){
  vec3 d = normalize(dir);
  vec3 col = mix(vec3(0.62, 0.72, 0.84), vec3(0.07, 0.19, 0.46), pow(clamp(d.y, 0.0, 1.0), 0.5));
  float s = max(dot(d, sunDir), 0.0);
  col += vec3(1.0, 0.62, 0.32) * pow(s, 6.0) * 0.35 + vec3(1.0, 0.9, 0.75) * (pow(s, 900.0) * 9.0 + pow(s, 60.0) * 0.4);
  vec2 p = d.xz / (d.y + 0.18) * 1.6;
  float c = n(p) * 0.55 + n(p * 2.7) * 0.3 + n(p * 7.1) * 0.15;
  col = mix(col, vec3(0.95, 0.94, 0.95), smoothstep(0.52, 0.85, c) * smoothstep(0.02, 0.2, d.y) * 0.8);
  col = mix(col, vec3(0.34, 0.38, 0.45), smoothstep(0.0, -0.3, d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function skyMesh(radius) {
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: SUN } }, side: THREE.BackSide, depthWrite: false, fragmentShader: SKY_FRAGMENT,
    vertexShader: 'varying vec3 dir; void main(){ dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
  }));
}

function mountains(cx, cz) {
  const N = 160, pos = [], col = [], idx = [];
  const rock = new THREE.Color(0x51627c), snow = new THREE.Color(0xdde6f2), foot = new THREE.Color(0x9db2cc);
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2, k = i % N;
    const h = 60 + 45 * Math.abs(Math.sin(k * Math.PI * 7 / N)) + 30 * Math.abs(Math.sin(k * Math.PI * 17 / N + 1)) + 12 * Math.sin(k * 2.9);
    for (const [r, y, c] of [[560, -4, foot], [600, h * 0.55, rock], [640, h, snow]]) {
      pos.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r); col.push(c.r, c.g, c.b);
    }
    if (i < N) for (let j = 0; j < 2; j++) { const b = i * 3 + j; idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
}

function createRenderer(canvas, physics, track) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio, 1.5), top = ratio;
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x9eb2cb, ...map.mist);
  const sky = skyMesh(900); sky.renderOrder = -1; scene.add(sky);
  const pmrem = new THREE.PMREMGenerator(renderer), skyScene = new THREE.Scene();
  skyScene.add(skyMesh(50));
  scene.environment = pmrem.fromScene(skyScene, 0.02).texture;   // reflections come from the same sky
  const camera = new THREE.PerspectiveCamera(50, 1, 0.2, 1600);

  const sun = new THREE.DirectionalLight(map.sun, map.sunPower);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 140 });
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target, new THREE.HemisphereLight(...map.hemi));

  const mat = o => new THREE.MeshStandardMaterial(o);
  function block(x, y, z, w, h, d, material, mu, name, rx = 0, ry = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    if (name === 'Barrier' || name === 'Barrier post') queueMicrotask(() => old.push(m));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true; m.castShadow = y + h / 2 > 0.1;
    scene.add(m);
    physics.fixed(x, y, z, w / 2, h / 2, d / 2, m.quaternion, mu, name);
  }

  /* snowfield, 2 cm below the road */
  const drift = noise(256, [4, 16, 64]);
  const snowMap = texture(256, (x, y, i) => { const v = 214 + drift[i] * 34; if (map.ground) return map.ground.map(c => c * (0.82 + drift[i] * 0.36)); return [v - 5, v, v + 9]; }, true);
  const snowNormal = normalMap(256, drift, 7);
  snowMap.repeat.set(90, 90); snowNormal.repeat.set(90, 90);
  /* broad patches of lighter and darker ground, so the repeating texture does not read as one flat sheet */
  const land = new THREE.PlaneGeometry(1400, 1400, 140, 140), at = land.attributes.position, shades = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i);
    const v = 0.9 + 0.09 * Math.sin(x * 0.047 + Math.sin(y * 0.021) * 3) * Math.sin(y * 0.039) + 0.06 * Math.sin((x - y) * 0.13) * Math.sin(y * 0.11);
    const warm = map.surface === 'Grass' ? 0.07 * Math.sin(x * 0.083) * Math.sin(y * 0.067) : 0;
    shades.set([v + warm, v, v - warm], i * 3);
  }
  land.setAttribute('color', new THREE.BufferAttribute(shades, 3));
  const ground = new THREE.Mesh(land, mat({ map: snowMap, normalMap: snowNormal, roughness: map.surface ? 0.95 : 0.78, envMapIntensity: 0.5, vertexColors: true }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(80, -0.02, 40); ground.receiveShadow = true; scene.add(ground);
  physics.fixed(80, -1.02, 40, 700, 1, 700, null, SURFACES[map.surface || 'Snow'].mu, map.surface || 'Snow');
  if (map.fog) scene.fog.color.set(map.fog);

  /* circuit: one ribbon per surface, with short colliders along it */
  const S = track.samples;
  for (const snowy of [false, true]) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i < S.length; i++) {
      if (S[i].snow !== snowy) continue;
      const b = pos.length / 3;
      for (const p of [S[i], S[(i + 1) % S.length]]) for (const side of [1, -1]) {
        pos.push(p.x + p.lx * ROAD_HALF * side, 0.001, p.z + p.lz * ROAD_HALF * side);
        uv.push(side > 0 ? 0 : 1, (p === S[0] && i ? track.total : p.d) / 12);
      }
      idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const road = new THREE.Mesh(g, roadMaterial(snowy)); road.receiveShadow = true; scene.add(road);
  }
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const p of S)
    physics.fixed(p.x, -0.25, p.z, ROAD_HALF, 0.25, track.spacing * 0.65, q.setFromAxisAngle(up, p.yaw), SURFACES[p.snow ? 'Snow road' : 'Tarmac'].mu, p.snow ? 'Snow road' : 'Tarmac');

  /* gravel verge along both edges: its own surface, so tyres that stray onto it slide and throw stones */
  const stones = noise(256, [32, 96]);
  const gravelMap = texture(256, (x, y, i) => { const k = 0.55 + stones[i] * 0.8 + (rand() - 0.5) * 0.45; return map.verge.map(c => clamp(c * k, 0, 255)); }, true);
  const gravelMat = mat({ map: gravelMap, normalMap: normalMap(256, stones, 9), roughness: 1, envMapIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5 });
  const VERGE = 1.8;
  for (const side of [1, -1]) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= S.length; i++) {
      const p = S[i % S.length], d = i === S.length ? track.total : p.d;
      for (const off of side > 0 ? [ROAD_HALF + VERGE, ROAD_HALF] : [-ROAD_HALF, -ROAD_HALF - VERGE]) { pos.push(p.x + p.lx * off, -0.006, p.z + p.lz * off); uv.push(Math.abs(off) / VERGE, d / VERGE); }
      if (i < S.length) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const verge = new THREE.Mesh(g, gravelMat); verge.receiveShadow = true; scene.add(verge);
    for (const p of S) {
      const x = p.x + p.lx * (ROAD_HALF + VERGE / 2) * side, z = p.z + p.lz * (ROAD_HALF + VERGE / 2) * side;
      /* top sits just under the road's, so the road wins wherever the two overlap */
      physics.fixed(x, -0.256, z, VERGE / 2, 0.25, track.spacing * 0.65, q.setFromAxisAngle(up, p.yaw), SURFACES.Gravel.mu, 'Gravel');
    }
  }

  /* start line */
  const line = S[track.nearest(0, 10).index];
  const check = texture(64, (x, y) => ((x >> 3) + (y >> 3)) % 2 ? [20, 20, 22] : [235, 235, 232], true);
  check.repeat.set(6, 1);
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 1.6), mat({ map: check, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
  stripe.rotation.set(-Math.PI / 2, 0, line.yaw); stripe.position.set(line.x, 0.006, line.z); stripe.receiveShadow = true; scene.add(stripe);
  const steel = mat({ color: 0x2a3348, roughness: 0.5, metalness: 0.6 });
  for (const side of [1, -1]) block(line.x + line.lx * 8 * side, 2.6, line.z + line.lz * 8 * side, 0.4, 5.2, 0.4, steel, 1, 'Gantry', 0, line.yaw);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.9, 0.2), mat({ color: 0xd6451f, roughness: 0.55 }));
  banner.position.set(line.x, 5, line.z); banner.rotation.y = line.yaw; banner.castShadow = true; scene.add(banner);

  /* barriers outside the bends, marker posts elsewhere */
  const rail = mat({ color: 0xaab3c0, roughness: 0.35, metalness: 0.85 });
  const red = mat({ color: 0xd63b1f, roughness: 0.5 }), white = mat({ color: 0xe8edf2, roughness: 0.5 });
  S.forEach((p, i) => {
    if (Math.abs(p.curve) > 0.016) {
      const side = p.curve > 0 ? -1 : 1, x = p.x + p.lx * 9 * side, z = p.z + p.lz * 9 * side;
      if (track.nearest(x, z).dist > 8) block(x, 0.55, z, 0.18, 0.34, track.spacing * 1.25, rail, 1, 'Barrier', 0, p.yaw);
      if (i % 2 === 0 && track.nearest(x, z).dist > 8) block(x + p.lx * 0.2 * side, 0.35, z + p.lz * 0.2 * side, 0.12, 0.7, 0.12, steel, 1, 'Barrier post', 0, p.yaw);
    } else if (i % 5 === 0) for (const side of [1, -1]) {
      const x = p.x + p.lx * 7.6 * side, z = p.z + p.lz * 7.6 * side;
      if (x > -20 && x < 12 && Math.abs(z - PAD.z) < 9) continue;      // gap for the proving ground
      block(x, 0.45, z, 0.16, 0.9, 0.16, i % 10 ? white : red, 1, 'Post', 0, p.yaw);
    }
  });

  /* proving ground: skid pad, link road, bumps and ramp */
  const asphalt = noise(256, [16, 64]);
  const padMap = texture(256, (x, y, i) => { const v = 40 + asphalt[i] * 40; return [v, v + 1, v + 4]; }, true);
  padMap.repeat.set(10, 10);
  const padMat = mat({ map: padMap, roughness: 0.9 });
  block(PAD.x, -0.25, PAD.z, PAD.half * 2, 0.5, PAD.half * 2, padMat, 1.35, 'Tarmac');
  block(-17, -0.251, PAD.z, 22, 0.5, 9, padMat, 1.35, 'Tarmac');
  const concrete = mat({ color: 0x8b8f96, roughness: 0.85 });
  for (let i = 0; i < 8; i++) block(-40, -0.11, 26 + i * 3.2, 7, 0.34, 0.6, concrete, 1.1, 'Bumps');
  block(-72, 0.34, 30, 7, 0.3, 14, concrete, 1.2, 'Ramp', -0.09);
  const ring = new THREE.Mesh(new THREE.RingGeometry(17.6, 18, 96), new THREE.MeshBasicMaterial({ color: 0xf2c230 }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(-60, 0.012, 2); scene.add(ring);

  /* pine forest: instanced, with trunk colliders for the trees near the road */
  const spots = [];
  for (let tries = 0; spots.length < map.trees && tries < 9000; tries++) {
    const x = -200 + rand() * 500, z = -250 + rand() * 580, d = track.nearest(x, z).dist;
    if (d < 13 || (x > -104 && x < -4 && z > -24 && z < 66) || (d > 70 && rand() < 0.5)) continue;
    spots.push({ x, z, d, s: 0.7 + rand() * 0.9 });
  }
  const parts = [
    [new THREE.CylinderGeometry(0.18, 0.3, 1.6, 6), mat({ color: 0x4a3426, roughness: 1 }), 0.8],
    [new THREE.ConeGeometry(2.1, 3.4, 9), mat({ color: 0x1f4034, roughness: 0.95 }), 2.6],
    [new THREE.ConeGeometry(1.6, 2.8, 9), mat({ color: 0x35584a, roughness: 0.95 }), 4.1],
    [new THREE.ConeGeometry(1.05, 2.2, 9), mat({ color: 0xc9d6e2, roughness: 0.85 }), 5.45]
  ];
  const old = [];                                  // primitive scenery, hidden once the models load
  const dummy = new THREE.Object3D();
  for (const [geo, material, y] of parts) {
    const m = new THREE.InstancedMesh(geo, material, spots.length);
    spots.forEach((t, i) => { dummy.position.set(t.x, y * t.s, t.z); dummy.scale.setScalar(t.s); dummy.rotation.y = i * 2.4; dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.castShadow = m.receiveShadow = true; scene.add(m); old.push(m);
  }
  const peaks = mountains(80, 40); scene.add(peaks); old.push(peaks);

  /* soft contact shadow that grounds the car */
  const blob = texture(128, () => [0, 0, 0]);
  const bg = blob.image.getContext('2d');
  bg.clearRect(0, 0, 128, 128);
  const grad = bg.createRadialGradient(64, 64, 20, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.6)'); grad.addColorStop(0.7, 'rgba(0,0,0,0.3)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  bg.fillStyle = grad; bg.fillRect(0, 0, 128, 128);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.4), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  contact.rotation.order = 'YXZ'; scene.add(contact);

  addScenery({ scene, physics, track, spots, ground, hide: old }).catch(e => {
    console.error(e); say('Scenery did not load: ' + e.message, 8);
    for (const t of spots) if (t.d < 24) physics.fixed(t.x, 1, t.z, 0.25 * t.s, 1, 0.25 * t.s, null, 1, 'Tree');   // the simple trees stay solid
  });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const texel = 44 / 2048, fwd = new THREE.Vector3();
  function follow(car, height) {
    const p = car.position;
    sky.position.copy(camera.position);
    sun.target.position.set(Math.round(p.x / texel) * texel, 0, Math.round(p.z / texel) * texel);
    sun.position.copy(sun.target.position).addScaledVector(SUN, 60);
    fwd.set(0, 0, 1).applyQuaternion(car.quaternion);
    contact.position.set(p.x, p.y - height + 0.02, p.z);
    contact.rotation.set(-Math.PI / 2, Math.atan2(fwd.x, fwd.z), 0);
    contact.visible = p.y < height + 0.5;
  }
  function lowerQuality() {                  // only used by the optional "Auto resolution" switch
    const floor = Math.min(1, top);
    if (ratio <= floor) return false;
    ratio = Math.max(floor, ratio - 0.1); renderer.setPixelRatio(ratio); resize(); return true;
  }
  function raiseQuality() {
    if (ratio >= top) return;
    ratio = Math.min(top, ratio + 0.1); renderer.setPixelRatio(ratio); resize();
  }
  function setQuality(name) {
    Object.assign(quality, PRESETS[name] || PRESETS.High);
    const shadow = Math.min(quality.shadow, renderer.capabilities.maxTextureSize || quality.shadow);
    ratio = top = Math.min(devicePixelRatio, quality.ratio); renderer.setPixelRatio(ratio);
    Object.assign(sun.shadow.camera, { left: -quality.reach, right: quality.reach, top: quality.reach, bottom: -quality.reach });
    sun.shadow.camera.updateProjectionMatrix?.();
    sun.castShadow = !!shadow;
    if (shadow) { sun.shadow.mapSize.set(shadow, shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    scene.traverse(o => { for (const m of [].concat(o.material || [])) for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) { t.anisotropy = quality.aniso; t.needsUpdate = true; } });
    resize();
  }
  return { renderer, scene, camera, follow, lowerQuality, raiseQuality, setQuality };
}


export { SUN, seed, rand, noise, texture, normalMap, roadMaterial, SKY_FRAGMENT, skyMesh, mountains, createRenderer };
