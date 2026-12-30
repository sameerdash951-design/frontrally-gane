import { lapKey } from './maps.js';
import { CARS, carKey, spec, nextCar } from './cars.js';
import * as THREE from 'three';
import { createVehicle, shift, stepVehicle } from './car/vehicle.js';
import { DAMAGE_MODES, createDamage, repair, up, impact } from './car/damage.js';
import { createAudio } from './car/audio.js';
import { dent, undent, createSmoke } from './car/dents.js';
import { createTrack } from './game/track.js';
import { createRace, clockText } from './game/race.js';
import { createRivals } from './game/ai.js';
import { createGarage } from './game/garage.js';
import { createPhysics } from './game/physics.js';
import { createRenderer } from './renderer.js';
import { createCamera } from './camera.js';
import { createControls } from './controls.js';
import { disposeModel, loadCar, cockpit } from './car/vehicleModels.js';
import { $, say } from './ui.js';
import { fetchAsset, createLoadingScreen } from './loader.js';
import { createDrive } from './drive.js';
import { createSpeedo } from './speedo.js';
import { createHud } from './hud.js';
import { createPC } from './pc.js';
import { createEffects } from './effects.js';
import { map as level_ } from './maps.js';

/* main.js: fixed 120 Hz physics, interpolated rendering, HUD and model loading. */

function createRig(spec) {
  const body = new THREE.Group(), line = new THREE.LineBasicMaterial({ color: 0xff5a2c });
  const wire = g => new THREE.LineSegments(new THREE.EdgesGeometry(g), line);
  const shell = wire(new THREE.BoxGeometry(spec.size[0], spec.size[1], spec.size[2]));
  shell.position.set(0, 0.12, 0.2); body.add(shell);
  const wheels = [0, 1, 2, 3].map(i => {
    const r = spec.radius[i < 2 ? 0 : 1], pivot = new THREE.Group(), spinner = new THREE.Group();
    const tyre = wire(new THREE.CylinderGeometry(r, r, 0.3, 12)); tyre.rotation.z = Math.PI / 2;
    spinner.add(tyre); pivot.add(spinner);
    return { pivot, spinner, radius: r };
  });
  return { body, wheels };
}

async function main() {
  globalThis.frostCar = spec;
  const physics = await createPhysics(spec);
  const track = createTrack(), race = createRace(track);
  const { renderer, scene, camera, follow, lowerQuality, raiseQuality, setQuality } = createRenderer($('gl'), physics, track);
  const car = createVehicle(spec), view = createCamera(camera), controls = createControls();
  const drive = createDrive(), speedo = createSpeedo($('speedo'), spec.redline), hud2 = createHud(track, race);
  const root = new THREE.Group(); scene.add(root);
  const effects = createEffects(scene, renderer, camera, level_.weather);
  const ahead = new THREE.Vector3(), headingOf = q => { ahead.set(0, 0, 1).applyQuaternion(q); const l = Math.hypot(ahead.x, ahead.z) || 1; return [ahead.x / l, ahead.z / l]; };
  let visual = null, buffer = null, flipped = spec.flip, audio = null, muted = false, shake = 0, hitWait = 0, surface = 'Tarmac';
  car.damage = createDamage();
  const smoke = createSmoke(scene);
  let preset = 'High';
  try { preset = localStorage.getItem('frostline.quality') || 'High'; } catch (_) { }
  const useQuality = name => { preset = name; setQuality(name); $('quality').textContent = 'Graphics: ' + name; document.body.classList.toggle('lowgfx', name === 'Low'); try { localStorage.setItem('frostline.quality', name); } catch (_) { } };
  useQuality(preset);
  let autoRes = false;
  try { autoRes = localStorage.getItem('frostline.autores') === 'on'; } catch (_) { }
  const useAutoRes = on => { autoRes = on; $('autores').textContent = 'Auto resolution: ' + (on ? 'On' : 'Off'); if (!on) useQuality(preset); try { localStorage.setItem('frostline.autores', on ? 'on' : 'off'); } catch (_) { } };
  useAutoRes(autoRes);
  $('autores').onclick = () => useAutoRes(!autoRes);
  $('quality').onclick = () => { const q = ['Low', 'Medium', 'High', 'Ultra']; useQuality(q[(q.indexOf(preset) + 1) % 4]); };
  const garage = createGarage($('gl'), () => visual);
  $('gbtn').onclick = () => { if (race.state !== 'free') freeDrive(); openMenu(false); physics.reset(); car.gear = 1; car.wheels.forEach(w => w.omega = 0); garage.open(true); };
  const cabin = createCabin();
  const rivals = createRivals(physics, scene, track, spec), traffic = createRivals(physics, scene, track, spec);
  let trafficOn = false;
  const trafficButton = document.createElement('button'); trafficButton.textContent = 'Traffic: Off';
  trafficButton.onclick = () => { trafficOn = !trafficOn; trafficButton.textContent = 'Traffic: ' + (trafficOn ? 'On' : 'Off'); if (!trafficOn) traffic.clear(); else if (!fieldDone) say('Traffic appears when the other cars finish loading', 4); };
  $('rivals').after(trafficButton);
  const me = { run: 0, lane: 0, v: 0, at: 0 }, goal = 10 + race.laps * track.total;
  let level = 'Medium';
  $('rivals').onclick = () => { const l = ['Off', 'Easy', 'Medium', 'Hard']; level = l[(l.indexOf(level) + 1) % 4]; $('rivals').textContent = 'Rivals: ' + level; if (level === 'Off') rivals.clear(); };
  const standings = () => [{ name: 'You', run: me.run, finish: race.state === 'finished' ? race.time : 0 },
    ...rivals.cars.map((c, i) => ({ name: `${['Blue', 'Yellow', 'Black'][i]} ${c.name}`, run: c.driver.run, finish: c.driver.finish }))]
    .sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || b.run - a.run);
  const place = () => 1 + rivals.cars.filter(c => race.state === 'finished' ? c.driver.finish && c.driver.finish <= race.time : c.driver.run > me.run).length;
  /* browsers only allow sound after a touch or key */
  const wake = () => { try { if (!audio) audio = createAudio(); if (!document.body.classList.contains('paused')) audio.ctx.resume(); } catch (e) { console.warn(e); } };
  addEventListener('pointerdown', wake); addEventListener('keydown', wake);
  document.addEventListener('visibilitychange', () => { if (audio) document.hidden || pc.paused ? audio.ctx.suspend() : audio.ctx.resume(); });
  $('sound').onclick = () => { muted = !muted; if (audio) audio.master.gain.value = muted ? 0 : 1; $('sound').textContent = muted ? 'Sound off' : 'Sound on'; };
  const fix = () => { repair(car.damage); undent(visual.body); say('Car repaired', 2); };
  $('repair').onclick = fix;
  $('dmg').onclick = () => { car.damage.mode = (car.damage.mode + 1) % 3; if (!car.damage.mode) fix(); $('dmg').textContent = 'Damage: ' + DAMAGE_MODES[car.damage.mode]; };

  function show(next) {
    if (visual) {
      root.remove(visual.body);
      visual.wheels?.forEach(w => root.remove(w.pivot));
      disposeModel(visual.body); visual.wheels?.forEach(w => disposeModel(w.pivot));
    }
    visual = next;
    for (const o of [next.body, ...(next.wheels || []).map(w => w.pivot)]) {
      o.traverse(m => { if (m.isMesh) { m.geometry.computeBoundingSphere(); m.updateWorldMatrix(true, false);
        m.castShadow = m.geometry.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis() > 0.25 && ![].concat(m.material).some(x => x.transparent); /* small parts cast no visible shadow */ m.receiveShadow = true; } });
      root.add(o);
    }
    garage.apply();
  }
  show(createRig(spec));

  async function load() {
    say('Loading model…', 0);
    try {
      const next = await loadCar(buffer, spec, flipped);
      show(next); say(next.report, 6); $('flip').hidden = false;
      $('carname').textContent = 'Your model · GT3 RS handling';
    } catch (e) { console.error(e); say('That file could not be loaded: ' + e.message, 8); }
  }
  $('file').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    buffer = await f.arrayBuffer(); flipped = false; e.target.value = ''; await load();
  });
  const openMenu = open => { $('items').hidden = !open; $('menu').textContent = open ? 'Close' : 'Menu'; $('menu').setAttribute('aria-expanded', open); };
  $('menu').onclick = () => openMenu($('items').hidden);
  $('gl').addEventListener('pointerdown', () => openMenu(false));
  $('load').onclick = () => $('file').click();
  const row = document.createElement('div'); row.innerHTML = '<b>Car</b>';
  const list = document.createElement('select'); list.setAttribute('aria-label', 'Choose car'); list.style.cssText = 'pointer-events:auto;font-size:16px;padding:6px;max-width:75%';
  const groups = {};
  for (const [k, c] of Object.entries(CARS).sort((a, b) => a[1].title.localeCompare(b[1].title))) {
    const brand = c.title.startsWith('W Motors') ? 'W Motors' : c.title.split(' ')[0];
    if (!groups[brand]) { groups[brand] = document.createElement('optgroup'); groups[brand].label = brand; }
    groups[brand].append(new Option(`${c.title} · ${Math.round(c.mass)} kg`, k, false, k === carKey));
  }
  list.append(...Object.keys(groups).sort().map(b => groups[b]));
  list.onchange = () => { try { localStorage.setItem('frostline.car', list.value); sessionStorage.setItem('frostline.toGarage', '1'); } catch (_) { } location.reload(); };
  row.append(list);
  document.querySelector('#garage .sheet').prepend(row);
  const pick = document.createElement('button'); pick.textContent = 'Car: ' + spec.title; pick.onclick = nextCar; $('items').prepend(pick);
  (async () => {
    const screen = createLoadingScreen();
    try {
      screen.progress(0, 0);
      buffer = await fetchAsset(new URL(spec.file, document.baseURI).href, screen.progress);
      await load();
      $('carname').textContent = spec.title;
      const head = document.querySelector('#garage .head'); if (head) head.firstChild.textContent = spec.title + ' · drag to rotate, pinch to zoom ';
      document.querySelector('#garage p')?.replaceChildren(`${Math.round(spec.mass)} kg · ${spec.drive} · ${spec.gears.length} gears`);
      screen.done();
      loadField();
    } catch (e) { console.error(e); screen.fail(e.message); }
  })();
  const field = [];                              // the other cars, loaded in the background to race against
  let fieldDone = false, fieldError = '';
  async function loadField() {
    // only three, picked at random: every car is a big download
    for (const other of Object.values(CARS).filter(c => c.file !== spec.file).sort(() => Math.random() - 0.5).slice(0, 3)) {
      try {
        const model = await loadCar(await fetchAsset(new URL(other.file, document.baseURI).href, () => { }), other, other.flip);
        if (model.wheels) { field.push({ spec: other, visual: model }); say(other.title + ' has joined the grid', 2); }
      } catch (e) { console.error(e); fieldError += `${other.title} could not load: ${e.message}. `; }
    }
    fieldDone = true;
  }
  $('flip').onclick = () => { flipped = !flipped; load(); };

  const gear = g => { if (!shift(car, g)) say('Slow down before that gear', 2); };
  const tap = (id, fn) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); fn(); });
  tap('up', () => gear(car.gear + 1));
  tap('down', () => gear(car.gear - 1));
  $('auto').onclick = () => { car.auto = !car.auto; $('auto').textContent = car.auto ? 'Auto' : 'Manual'; };
  $('aids').onclick = () => { const on = !car.aids.abs; car.aids.abs = car.aids.tc = car.aids.esc = on; $('aids').textContent = on ? 'Aids on' : 'Aids off'; };
  $('cam').onclick = () => { say(view.next() + ' camera', 2); document.body.classList.toggle('cockpit', view.cockpit); };
  const reset = () => {
    physics.reset(race.state === 'racing' ? race.respawn() : undefined);
    car.gear = 1; car.wheels.forEach(w => w.omega = 0);
  };
  $('reset').onclick = reset;

  let best = 0;
  try { best = +localStorage.getItem(lapKey) || 0; } catch (_) { }
  const beep = (freq, secs) => {
    if (!audio) return;
    const c = audio.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.value = freq; g.gain.setValueAtTime(0.18, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + secs);
    o.connect(g).connect(audio.master); o.start(); o.stop(c.currentTime + secs);
  };
  const startRace = () => {
    if (level !== 'Off' && !fieldDone) { say('Still loading the other cars. Press Start race again shortly', 4); return; }
    if (fieldError) say(fieldError, 8);
    traffic.clear(); race.begin(); physics.reset(); me.run = 0; me.lane = 0; me.at = track.nearest(0, 0).index; if (level !== 'Off' && visual.wheels) rivals.grid(visual, field); else rivals.clear(); car.gear = 1; car.wheels.forEach(w => w.omega = 0);
    repair(car.damage); if (visual) undent(visual.body);
    effects.clear();
    $('results').hidden = true; $('race').textContent = 'Quit race'; say('3', 0); beep(440, 0.25);
  };
  const freeDrive = () => { rivals.clear(); race.stop(); $('results').hidden = true; $('race').textContent = 'Start race'; say('Free drive', 2); };
  $('race').onclick = () => race.state === 'free' ? startRace() : freeDrive();
  $('again').onclick = startRace;
  $('free').onclick = freeDrive;
  const onRace = event => {
    if (event === 'count') { say(String(race.count), 0); beep(440, 0.25); }
    if (event === 'go') { say('GO!', 1.5); beep(880, 0.6); }
    if (event === 'gate') { say('Checkpoint', 1); beep(660, 0.12); }
    if (event !== 'lap' && event !== 'finish') return;
    const t = race.lapTimes[race.lapTimes.length - 1], record = !best || t < best;
    if (record) { best = t; try { localStorage.setItem(lapKey, t); } catch (_) { } }
    say(`Lap ${clockText(t)}${record ? ' · new best' : ''}`, 2.5); beep(880, 0.3);
    if (event === 'finish') {
      $('total').textContent = 'Total ' + clockText(race.time);
      $('laps').textContent = race.lapTimes.map((x, i) => `Lap ${i + 1}: ${clockText(x)}`).join('  ·  ');
      if (rivals.cars.length) $('total').textContent = `You finished P${place()} of ${rivals.cars.length + 1} · ` + clockText(race.time);
      $('results').hidden = false;
    }
  };

  /* minimap: the road once, then the car on top */
  const map = $('map'), mg = map.getContext('2d'), base = document.createElement('canvas');
  base.width = map.width; base.height = map.height;
  const xs = track.samples.map(p => p.x), zs = track.samples.map(p => p.z);
  const minX = Math.min(...xs) - 90, maxX = Math.max(...xs) + 8, minZ = Math.min(...zs) - 8, maxZ = Math.max(...zs) + 8;
  const k = Math.min(map.width / (maxX - minX), map.height / (maxZ - minZ));
  const at = (x, z) => [(maxX - x) * k, (maxZ - z) * k];                 // +x is the driver's left
  const bg = base.getContext('2d');
  bg.strokeStyle = '#dbe7ff'; bg.lineWidth = 4; bg.beginPath();
  track.samples.forEach((p, i) => bg[i ? 'lineTo' : 'moveTo'](...at(p.x, p.z))); bg.closePath(); bg.stroke();
  const drawMap = () => {
    mg.clearRect(0, 0, map.width, map.height); mg.drawImage(base, 0, 0);
    if (race.state !== 'free') { const g = track.samples[race.gates[race.next]]; mg.fillStyle = '#ffc23c'; mg.beginPath(); mg.arc(...at(g.x, g.z), 6, 0, 7); mg.fill(); }
    traffic.cars.forEach(c => { mg.fillStyle = '#ffd34d'; mg.beginPath(); mg.arc(...at(c.meshes[0].position.x, c.meshes[0].position.z), 4, 0, 7); mg.fill(); });
    rivals.cars.forEach(c => { mg.fillStyle = '#7fd4ff'; mg.beginPath(); mg.arc(...at(c.meshes[0].position.x, c.meshes[0].position.z), 5, 0, 7); mg.fill(); });
    mg.fillStyle = '#ff5a2c'; mg.beginPath(); mg.arc(...at(root.position.x, root.position.z), 7, 0, 7); mg.fill();
  };

  $('full').onclick = async () => {
    try { await document.documentElement.requestFullscreen(); await screen.orientation.lock('landscape'); }
    catch (_) { if (!document.fullscreenElement) say('This viewer does not allow fullscreen.', 4); }
  };
  const pc = createPC({
    camera: () => $('cam').onclick(),
    reset: () => { if (race.state !== 'countdown' && !garage.active) reset(); },
    gear: step => { if (!car.auto) gear(car.gear + step); },          // automatic shifts by itself
    release: () => controls.release(),
    paused: on => { if (audio) on ? audio.ctx.suspend() : audio.ctx.resume(); },
    home: () => { freeDrive(); window.frostlineHome?.(); }
  });
  window.frostlinePC = pc;

  const DT = 1 / 120, prev = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, now = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const read = s => { s.p.copy(physics.body.translation()); s.q.copy(physics.body.rotation()); };
  read(prev); read(now);
  let last = performance.now(), acc = 0, fps = 60, hud = 0, quick = 0;
  const COLUMN = new THREE.Vector3(0, -0.34, 0.94).normalize();
  let slow = 0;
  const spinQ = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), offset = new THREE.Vector3();

  renderer.setAnimationLoop(time => {
    const dt = Math.min(0.1, Math.max(0.001, (time - last) / 1000)); last = time;
    if (pc.paused) { renderer.render(scene, camera); return; }      // nothing moves, no clock runs
    const controlsNow = controls.read(dt);
    if (!controlsNow.steer) controlsNow.steer = pc.mouseSteer();
    /* the car is held on the grid during the countdown */
    const held = race.state === 'countdown' || garage.active;
    const input = held ? { steer: controlsNow.steer, throttle: 0, brake: 1, handbrake: true } : controlsNow;
    let pedals = input;                                  // what the car actually receives
    acc = Math.min(acc + dt, 0.1);
    while (acc >= DT) {
      pedals = held ? input : drive(car, input, DT);
      stepVehicle(car, physics.body, pedals, physics.ground, DT);
      const before = physics.body.linvel();
      const bx = before.x, by = before.y, bz = before.z;
      {
        const p = physics.body.translation(), at = track.nearest(p.x, p.z).index, a = track.samples[at];
        let d = at - me.at; if (d > track.count / 2) d -= track.count; if (d < -track.count / 2) d += track.count;
        me.at = at; me.run += d * track.spacing; me.lane = (p.x - a.x) * a.lx + (p.z - a.z) * a.lz; me.v = Math.max(0, car.speed);
        rivals.drive(DT, me, level, race.time, goal, race.state);
        if (trafficOn && race.state === 'free' && !garage.active && fieldDone && visual?.wheels) {
          if (!traffic.cars.length) { me.run = 0; traffic.cruise(visual, field, at); }
          traffic.drive(DT, me, 'Traffic', 0, Infinity, 'racing');
        } else if (traffic.cars.length) traffic.clear();
      }
      physics.world.step();
      rivals.settle(DT);
      traffic.settle(DT);
      /* anything beyond gravity during the solver step is a collision */
      const after = physics.body.linvel();
      const dv = new THREE.Vector3(after.x - bx, after.y - by + 9.81 * DT, after.z - bz);
      hitWait -= DT;
      if (dv.lengthSq() > 4.8 && hitWait <= 0) {
        hitWait = 0.6;
        dv.applyQuaternion(spinQ.copy(physics.body.rotation()).invert());
        const hit = impact(car.damage, [dv.x, dv.y, dv.z]);
        if (hit) { dent(visual.body, hit, spec); shake = Math.min(1, shake + hit.severity + 0.2); audio?.impact(hit.severity); }
      }
      prev.p.copy(now.p); prev.q.copy(now.q); read(now);
      acc -= DT;
    }
    if (now.p.y < -5) reset();
    root.position.lerpVectors(prev.p, now.p, acc / DT);
    root.quaternion.slerpQuaternions(prev.q, now.q, acc / DT);

    rivals.draw();
    traffic.draw();
    visual.wheels?.forEach((w, i) => {
      const s = car.wheels[i];
      offset.set(s.mount[0], s.mount[1] - s.length, s.mount[2]);   // suspension travel
      const home = w.pivot.userData.home; if (home) { offset.x = home[0]; offset.z = home[1]; }
      w.pivot.position.copy(offset);
      w.pivot.quaternion.setFromAxisAngle(Y, s.steer);
      w.spinner.quaternion.copy(spinQ.setFromAxisAngle(X, s.spin));
    });

    if (visual.steering) visual.steering.quaternion.setFromAxisAngle(COLUMN, car.steer * 2.2);
    if (visual.tacho) visual.tacho.pivot.quaternion.setFromAxisAngle(visual.tacho.axis, (116.6 - Math.min(10000, car.rpm) * 0.02362) * Math.PI / 180);   /* dial reads 0 at 206.6 degrees, 23.62 degrees per 1000 rpm */
    view.update(root, physics.body.linvel(), car.speed, dt, visual.eye);
    cabin(view.cockpit && spec.file === 'countach.glb.gz' && !garage.active, car, spec.title);
    visual.cluster?.update(car.speed, car.rpm, car.gear, spec.redline);
    onRace(race.update(dt, root.position.x, root.position.z));
    shake *= Math.exp(-dt * 6);
    camera.position.x += (Math.random() - 0.5) * shake * 0.3; camera.position.y += (Math.random() - 0.5) * shake * 0.3;
    for (const w of car.wheels) if (w.contact) { const g = physics.ground(w.mountW, [0, -1, 0], 2); if (g) surface = g.name; break; }
    visual?.lights?.forEach(m => m.emissiveIntensity = pedals.brake > 0.05 ? 2.5 : 0.1);
    audio?.update(car, pedals, surface, dt);
    speedo.update(car.speed, car.rpm, car.gear, dt);
    smoke.update(car.damage.engine, root, dt);
    follow(root, spec.comHeight);
    /* tyre marks and spray come from each car's own wheel contacts */
    effects.update(dt, [{ car, heading: headingOf(root.quaternion), braking: pedals.brake, near: true },
      ...rivals.cars.map(c => ({ car: c.car, heading: headingOf(c.meshes[0].quaternion), braking: 0, near: c.meshes[0].position.distanceTo(root.position) < 60 }))]);
    /* graphics stay as chosen. With "Auto resolution" on, it steps down only when the frame rate stays low,
       and steps back up again on an ordinary 60 Hz screen */
    if (autoRes) {
      slow = fps < 40 ? slow + dt : 0;
      quick = fps > 54 ? quick + dt : 0;
      if (slow > 5) { slow = 0; lowerQuality(); }
      if (quick > 12) { quick = 0; raiseQuality(); }
    }
    if (garage.active) garage.view(camera, root.position);
    renderer.render(scene, camera);

    fps += (1 / dt - fps) * 0.05;
    if ((hud -= dt) <= 0) {
      hud = 0.1;
      $('spd').textContent = Math.round(Math.abs(car.speed) * 3.6);
      $('gear').textContent = car.gear < 0 ? 'R' : car.gear || 'N';
      $('rpm').textContent = Math.round(car.rpm / 100) * 100;
      $('bar').style.width = Math.min(100, car.rpm / spec.redline * 100) + '%';
      $('fps').textContent = Math.round(fps);
      drawMap();
      $('board').hidden = race.state === 'free' || !rivals.cars.length;
      $('board').replaceChildren(...standings().map((e, i) => {
        const row = document.createElement('div'), name = document.createElement('span'), gap = document.createElement('span');
        name.textContent = `${i + 1}. ${e.name}`;
        gap.textContent = e.finish ? clockText(e.finish) : e.name === 'You' ? '' : (e.run > me.run ? '+' : '−') + Math.round(Math.abs(e.run - me.run)) + ' m';
        if (e.name === 'You') row.className = 'me';
        row.append(name, gap); return row;
      }));
      $('racebar').hidden = race.state === 'free';
      const clock = document.createElement('b'), about = document.createElement('small');
      clock.textContent = clockText(race.time);
      about.textContent = (rivals.cars.length ? `P${place()}/${rivals.cars.length + 1} · ` : '') + `Lap ${race.lap}/${race.laps}` + (best ? ` · Best ${clockText(best)}` : '') + ' ';
      $('racebar').replaceChildren(about, clock);
      /* the Racing layout's readout: same values as the car */
      hud2.update(root.position.x, root.position.z, physics.body.linvel());
      $('hudspeed').textContent = Math.round(Math.abs(car.speed) * 3.6);
      $('hudgear').textContent = car.gear < 0 ? 'R' : car.gear || 'N';
      $('hudgear').classList.toggle('reverse', car.gear < 0);
      const revs = $('hudrpm').firstElementChild;
      revs.style.width = Math.min(100, car.rpm / spec.redline * 100) + '%';
      revs.classList.toggle('hot', car.rpm > spec.redline - 600);
      for (const k of ['abs', 'tc', 'esc']) $('h' + k).classList.toggle('lit', car.active[k]);
      car.wheels.forEach((w, i) => $('sus' + i).style.height = Math.round(Math.max(0, Math.min(1, w.comp / spec.travel)) * 100) + '%');
      $('dash').classList.toggle('reverse', car.gear < 0);
      for (const k of ['abs', 'tc', 'esc']) $(k).classList.toggle('lit', car.active[k]);
    }
  });
  $('boot').hidden = true;
  window.frostline = { car, physics, race, effects };
}

main().catch(e => { console.error(e); window.showError(e.message || String(e)); });


export { createRig, main };

/* drawn cockpit for models with no interior of their own: driver's-eye view with dials, mirrors and hands on the wheel */
function createCabin() {
  const el = document.createElement('div'); el.hidden = true;
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:1';
  const vent = (x, y) => `<circle cx="${x}" cy="${y}" r="21" fill="#08090c" stroke="#8b929c" stroke-width="3"/><path d="M${x - 16} ${y - 7}h32M${x - 19} ${y}h38M${x - 16} ${y + 7}h32" stroke="#3b414b" stroke-width="3"/>`;
  const dial = (x, id) => `<circle cx="${x}" cy="262" r="36" fill="#04060a" stroke="#aab2bd" stroke-width="2"/><g class="t${id}" fill="#e8edf4" font-size="8" text-anchor="middle"></g><path class="${id}" d="M${x - 2} 262L${x} 232L${x + 2} 262Z" fill="#ff3b24"/><circle cx="${x}" cy="262" r="5" fill="#c9ced6"/>`;
  el.innerHTML = `<svg viewBox="0 0 800 360" preserveAspectRatio="xMidYMax slice" width="100%" height="100%">
    <path d="M0 0H800V22Q420 4 0 40Z" fill="#111319"/><path d="M118 0H168L232 190L204 204Z" fill="#14171d"/>
    <path d="M0 40L118 0L204 204L0 262Z" fill="none" stroke="#14171d" stroke-width="10"/>
    <rect x="600" y="28" width="150" height="46" rx="14" fill="#14171d"/><rect x="607" y="34" width="136" height="34" rx="9" fill="#8fa3b5"/><path d="M607 58L660 46H690L743 60V68H607Z" fill="#4c5560"/>
    <path d="M0 250Q120 196 230 188Q420 168 800 190V360H0Z" fill="#1b1f27"/><path d="M0 250Q120 196 230 188Q420 168 800 190" fill="none" stroke="#454c59" stroke-width="3"/>
    <path d="M0 262L150 226L200 360H0Z" fill="#11141a"/><rect x="62" y="286" width="64" height="12" rx="6" fill="#8b929c"/>
    <path d="M26 190Q96 170 128 188L132 238Q80 258 34 244Z" fill="#14171d"/><path d="M36 196Q90 180 118 193L122 232Q80 246 42 236Z" fill="#9db0c2"/><path d="M42 226L122 214V232Q80 246 42 236Z" fill="#59636f"/>
    <path d="M258 236Q360 190 462 236V300H258Z" fill="#0b0d12"/>${dial(318, 's')}${dial(402, 'r')}<text class="g" x="360" y="300" fill="#ff5a2c" font-size="20" font-weight="700" text-anchor="middle"></text>
    <rect x="540" y="232" width="170" height="92" rx="8" fill="#05070a" stroke="#59616e" stroke-width="3"/><text class="n" x="625" y="258" fill="#e8edf4" font-size="12" text-anchor="middle"></text><text class="v" x="625" y="297" fill="#fff" font-size="32" font-weight="700" text-anchor="middle"></text><text x="625" y="314" fill="#8a94a6" font-size="10" text-anchor="middle">km/h</text>
    ${vent(222, 232)}${vent(505, 232)}${vent(738, 232)}
    <g class="w"><circle cx="360" cy="332" r="122" fill="none" stroke="#07080b" stroke-width="26"/><circle cx="360" cy="332" r="134" fill="none" stroke="#333945" stroke-width="2"/>
      <path d="M244 330L316 318M404 318L476 330M360 372V448" stroke="#252a33" stroke-width="30" stroke-linecap="round"/><rect x="306" y="306" width="108" height="68" rx="26" fill="#20242c" stroke="#59616e" stroke-width="2"/>
      <rect x="355" y="198" width="10" height="24" fill="#e0342a"/>
      <g fill="#c79172" stroke="#8d5f46" stroke-width="2"><path d="M208 420Q214 340 224 316Q232 290 252 292Q272 298 262 322L250 340Q244 390 250 420Z"/><path d="M512 420Q506 340 496 316Q488 290 468 292Q448 298 458 322L470 340Q476 390 470 420Z"/></g></g></svg>`;
  document.body.appendChild(el);
  const q = c => el.querySelector('.' + c);
  const turn = (id, x, f) => q(id).setAttribute('transform', `rotate(${-135 + 270 * Math.max(0, Math.min(1, f))} ${x} 262)`);
  const marks = (id, x, top, step) => { let out = ''; for (let v = 0; v <= top; v += step) { const a = (-135 + 270 * v / top - 90) * Math.PI / 180; out += `<text x="${x + 27 * Math.cos(a)}" y="${265 + 27 * Math.sin(a)}">${v}</text>`; } q(id).innerHTML = out; };
  let dials = '', maxSpeed = 400, maxRev = 9;
  return (on, car, title) => {
    el.hidden = !on; if (!on) return;
    if (dials !== title) {                            // each car gets dials to suit its own top speed and redline
      dials = title; q('n').textContent = title;
      maxSpeed = Math.ceil((car.spec.vmax || 320) / 100) * 100; maxRev = Math.ceil(car.spec.redline / 1000);
      marks('ts', 318, maxSpeed, 100); marks('tr', 402, maxRev, maxRev > 10 ? 4 : 2);
    }
    const kmh = Math.abs(car.speed) * 3.6;
    turn('s', 318, kmh / maxSpeed); turn('r', 402, car.rpm / (maxRev * 1000));
    q('v').textContent = Math.round(kmh);
    q('g').textContent = car.gear < 0 ? 'R' : car.gear || 'N';
    q('w').setAttribute('transform', `rotate(${car.steer * 110} 360 332)`);
  };
}
