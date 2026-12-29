import { up } from './damage.js';
import { surfaceOf, bumpAt } from './surfaces.js';

/* vehicle.js: four-wheel suspension, tyres, drivetrain and driving aids.
   No library imports. It needs a body with translation(), rotation(), linvel(), angvel(),
   applyImpulseAtPoint() and a ground(origin, dir, maxLen) raycast -> {dist, normal, mu} | null.
   Car axes: +z forward, +y up, +x left. Units: metres, kilograms, seconds. */

/* Approximate 911 GT3 RS (992) figures from memory, tuned for play. Not manufacturer data. */
const GT3RS = {
  name: '911 GT3 RS (approximate)', mass: 1450, size: [1.86, 0.62, 4.45],
  inertia: [2100, 2400, 620],                       // pitch, yaw, roll
  comHeight: 0.44, wheelbase: 2.46, frontWeight: 0.39, track: [1.54, 1.54],
  radius: [0.385, 0.385], travel: 0.09,
  freq: [2.7, 2.9], damping: 0.7, antiRoll: [26000, 20000], rollCentre: 0.12,
  torque: [[1000, 260], [2500, 370], [4500, 430], [6300, 465], [8500, 430], [9000, 390]],
  idle: 950, redline: 9000, gears: [3.75, 2.38, 1.72, 1.34, 1.11, 0.96, 0.84], reverse: 3.4, final: 4.19,
  drive: 'RWD', diffLock: 220, brakeTorque: 6200, brakeBias: 0.58,
  grip: [1.0, 1.1], stiffness: 11, steerLock: 0.56, dragK: 0.52, downforceK: [0.55, 0.85]
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => mul(a, 1 / (Math.hypot(...a) || 1));
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
function rotate(q, v) {                      // rotate vector v by quaternion q
  const u = [q.x, q.y, q.z], t = mul(cross(u, v), 2);
  return add(add(v, mul(t, q.w)), cross(u, t));
}
const arr = v => [v.x, v.y, v.z];
const obj = a => ({ x: a[0], y: a[1], z: a[2] });

function curve(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) if (x <= table[i][0]) {
    const [a, b] = table[i - 1], [c, d] = table[i];
    return b + (d - b) * (x - a) / (c - a);
  }
  return table[table.length - 1][1];
}

function createVehicle(spec) {
  const L = spec.wheelbase, lf = L * (1 - spec.frontWeight), lr = L * spec.frontWeight;
  const wheels = [0, 1, 2, 3].map(i => {
    const front = i < 2, left = i % 2 === 0, axle = front ? 0 : 1;
    const corner = spec.mass * (front ? spec.frontWeight : 1 - spec.frontWeight) / 2;
    const k = corner * (2 * Math.PI * spec.freq[axle]) ** 2;
    const staticComp = corner * 9.81 / k, radius = spec.radius[axle];
    const rest = staticComp + spec.travel * 0.6;    // free length below the mount
    /* mount height puts the centre of mass at comHeight when the car sits still */
    const mountY = radius + (rest - staticComp) - spec.comHeight;
    return {
      front, left, axle, corner, k, c: 2 * spec.damping * Math.sqrt(k * corner), radius, rest,
      staticLoad: corner * 9.81,
      mount: [(left ? 1 : -1) * spec.track[axle] / 2, mountY, front ? lf : -lr],
      comp: staticComp, omega: 0, spin: 0, steer: 0, load: 0, slip: 0, slide: 0, contact: null, length: rest - staticComp
    };
  });
  return {
    spec, wheels, gear: 1, rpm: spec.idle, auto: true, shiftTimer: 0, steer: 0,
    aids: { abs: true, tc: true, esc: true }, active: { abs: false, tc: false, esc: false }, speed: 0
  };
}

function shift(car, gear) {
  gear = clamp(gear, -1, car.spec.gears.length);
  if (gear === car.gear) return true;
  if (gear === -1 && car.speed > 2) return false;
  if (gear > 0 && car.speed < -2) return false;
  if (gear > 0 && gear < car.gear) {                // refuse a downshift that would over-rev
    const rpm = Math.abs(car.speed) / car.spec.radius[1] * car.spec.gears[gear - 1] * car.spec.final * 9.549;
    if (rpm > car.spec.redline + 200) return false;
  }
  car.gear = gear; car.shiftTimer = 0.12; return true;
}

/* input: {steer: -1..1 (+ is right), throttle: 0..1, brake: 0..1, handbrake: bool} */
function stepVehicle(car, body, input, ground, dt) {
  if (car.spec.vmax && car.speed * 3.6 > car.spec.vmax) input = { ...input, throttle: 0 };
  const s = car.spec, q = body.rotation(), pos = arr(body.translation());
  const v = arr(body.linvel()), w = arr(body.angvel());
  const fwd = rotate(q, [0, 0, 1]), up = rotate(q, [0, 1, 0]), side = rotate(q, [1, 0, 0]);
  const speed = dot(v, fwd); car.speed = speed;
  const impulse = (f, at) => body.applyImpulseAtPoint(obj(mul(f, dt)), obj(at), true);
  const velAt = p => add(v, cross(w, sub(p, pos)));

  /* steering: slower and with less lock as speed rises, then Ackermann geometry */
  const lock = s.steerLock / (1 + Math.pow(Math.abs(speed) / 27, 1.5));
  const rate = input.steer ? 3.6 / (1 + Math.abs(speed) * 0.018) : 5;
  car.steer += clamp(input.steer - car.steer, -rate * dt, rate * dt);
  const hurt = car.damage?.mode === 2 ? car.damage : null;
  const delta = -car.steer * lock + (hurt ? hurt.pull * 0.045 : 0);   // + turns left; a bent front corner pulls
  const t = s.track[0] / 2, L = s.wheelbase, lf = L * (1 - s.frontWeight), lr = L * s.frontWeight;
  const ackermann = left => delta === 0 ? 0 : Math.atan(L / (L / Math.tan(delta) - (left ? t : -t)));

  /* gearbox */
  const rear = (car.wheels[2].omega + car.wheels[3].omega) / 2;
  const front = (car.wheels[0].omega + car.wheels[1].omega) / 2;
  const driven = s.drive === 'FWD' ? front : s.drive === 'AWD' ? (front + rear) / 2 : rear;
  const ratio = car.gear === 0 ? 0 : (car.gear < 0 ? -s.reverse : s.gears[car.gear - 1]) * s.final;
  const wheelRpm = Math.abs(driven * ratio) * 9.549;
  const slipClutch = s.idle + input.throttle * 2600;
  const target = car.gear === 0 ? s.idle + input.throttle * (s.redline - s.idle) : Math.max(wheelRpm, slipClutch);
  car.rpm += (Math.min(target, s.redline + 150) - car.rpm) * Math.min(1, dt * 18);
  car.shiftTimer = Math.max(0, car.shiftTimer - dt);
  if (car.auto && car.gear > 0 && !car.shiftTimer) {
    const groundRpm = Math.abs(speed) / s.radius[1] * s.gears[car.gear - 1] * s.final * 9.549;
    /* shift points follow the pedals; the gap between the two stops gear hunting */
    const up = Math.min(s.redline - 400, s.redline * (0.55 + 0.4 * input.throttle));
    const down = input.brake > 0.1 ? s.redline * 0.5 : up * 0.6;
    if (groundRpm > up && input.throttle > 0.05 && input.brake < 0.1 && car.gear < s.gears.length) { shift(car, car.gear + 1); car.shiftTimer = 0.45; }
    else if (car.gear > 1 && groundRpm * s.gears[car.gear - 2] / s.gears[car.gear - 1] < down) { shift(car, car.gear - 1); car.shiftTimer = 0.3; }
  }
  let engine = 0;
  if (car.gear !== 0 && !car.shiftTimer) {
    engine = car.rpm < s.redline ? curve(s.torque, car.rpm) * input.throttle : 0;
    if (input.throttle < 0.05 && wheelRpm > s.idle * 1.3) engine = -0.12 * 465 * wheelRpm / s.redline; // engine braking
  }
  const axleTorque = engine * ratio * 0.9 * (hurt && engine > 0 ? 1 - 0.65 * hurt.engine : 1);

  /* suspension: one ray per wheel */
  for (const wh of car.wheels) {
    const mount = add(pos, rotate(q, wh.mount)), max = wh.rest + wh.radius + 0.02;
    const hit = up[1] > 0.3 ? ground(mount, mul(up, -1), max) : null;
    wh.mountW = mount; wh.contact = null; wh.load = 0;
    const prev = wh.comp;
    if (hit && hit.dist < wh.rest + wh.radius) {
      const point = add(mount, mul(up, -hit.dist)), rough = surfaceOf(hit.name).bump;
      /* loose ground is uneven: the spring feels it, the contact point stays on the visible surface */
      wh.comp = Math.max(0, wh.rest + wh.radius - hit.dist + (rough ? bumpAt(point[0], point[2], rough) : 0));
      wh.contact = { point, normal: hit.normal, mu: hit.mu, name: hit.name };
    } else wh.comp = 0;
    wh.compVel = (wh.comp - prev) / dt;
    wh.length = wh.rest - wh.comp;
  }
  for (const wh of car.wheels) {
    if (!wh.contact) continue;
    const other = car.wheels[wh.axle * 2 + (wh.left ? 1 : 0)];
    const bent = hurt ? hurt.wheels[car.wheels.indexOf(wh)] : 0;
    let N = (wh.k * wh.comp + wh.c * clamp(wh.compVel, -3, 3)) * (1 - 0.3 * bent) + s.antiRoll[wh.axle] * (wh.comp - other.comp);
    if (wh.comp > s.travel) N += wh.k * 5 * (wh.comp - s.travel);  // bump stop
    wh.load = Math.max(0, N);
    impulse(mul(wh.contact.normal, wh.load), wh.mountW);
  }

  /* tyres */
  car.active.abs = car.active.tc = car.active.esc = false;
  const wantYaw = clamp(speed * Math.tan(delta) / L, -9.5 / Math.max(Math.abs(speed), 6), 9.5 / Math.max(Math.abs(speed), 6));
  const yaw = dot(w, up), yawError = yaw - wantYaw;
  car.wheels.forEach((wh, i) => {
    wh.steer = wh.front ? ackermann(wh.left) : 0;
    const isDriven = s.drive === 'AWD' || (s.drive === 'RWD') !== wh.front;
    let drive = 0;
    if (isDriven) {
      const share = s.drive === 'AWD' ? (wh.front ? 0.4 : 0.6) : 1;
      const mate = car.wheels[wh.axle * 2 + (wh.left ? 1 : 0)];
      drive = axleTorque * share / 2 + clamp((mate.omega - wh.omega) * s.diffLock, -900, 900);  // limited-slip diff
    }
    let brake = input.brake * s.brakeTorque * (wh.front ? s.brakeBias : 1 - s.brakeBias) / 2;
    if (input.handbrake && !wh.front) { brake += 3200; drive = 0; }
    if (car.aids.esc && !input.handbrake && Math.abs(speed) > 8 && Math.abs(yawError) > 0.18) {
      const over = Math.abs(yaw) > Math.abs(wantYaw);
      const outerFront = wh.front && wh.left === (yaw < 0), innerRear = !wh.front && wh.left === (wantYaw > 0);
      if (over ? outerFront : innerRear) { brake += Math.min(1100, (Math.abs(yawError) - 0.18) * 2600); car.active.esc = true; }
    }
    const inertia = 1.4 + (isDriven && car.gear ? Math.min(2.5, 0.012 * ratio * ratio) : 0);
    if (!wh.contact) {
      wh.omega += drive / inertia * dt;
      wh.omega -= Math.sign(wh.omega) * Math.min(Math.abs(wh.omega), brake / inertia * dt);
      wh.slip = wh.slide = wh.alpha = 0; wh.spin += wh.omega * dt; return;
    }
    const n = wh.contact.normal, heading = add(mul(fwd, Math.cos(wh.steer)), mul(side, Math.sin(wh.steer)));
    const wf = norm(sub(heading, mul(n, dot(heading, n)))), ws = cross(n, wf);    // ws points left
    const vp = velAt(wh.contact.point), vx = dot(vp, wf), vy = dot(vp, ws);
    const ref = Math.max(Math.abs(vx), 3);
    const sensitivity = clamp(1 - 0.07 * (wh.load / wh.staticLoad - 1), 0.75, 1.1);
    const mu = wh.contact.mu * (wh.contact.mu < 0.8 ? s.loose ?? 1 : 1) * s.grip[wh.axle] * sensitivity * (hurt ? 1 - 0.35 * hurt.wheels[i] : 1), max = mu * wh.load;
    const B = s.stiffness * (mu < 0.8 ? 0.7 : 1);
    let kappa = (wh.omega * wh.radius - vx) / ref;
    if (car.aids.abs && input.brake > 0.1 && !input.handbrake && kappa * Math.sign(vx) < -0.13 && Math.abs(vx) > 3) { brake *= 0.3; car.active.abs = true; }
    if (car.aids.tc && kappa * Math.sign(drive) > 0.11 && input.throttle > 0) { drive *= clamp(1 - (Math.abs(kappa) - 0.11) * 9, 0.15, 1); car.active.tc = true; }
    const shape = x => Math.sin(1.5 * Math.atan(B * x));
    let Fx = max * shape(kappa);
    /* semi-implicit wheel spin update keeps stiff tyres stable */
    const slope = max * B * 1.5 / (1 + (B * kappa) ** 2) * wh.radius / ref;
    wh.omega += (drive - Fx * wh.radius) / inertia * dt / (1 + dt * wh.radius * slope / inertia);
    wh.omega -= Math.sign(wh.omega) * Math.min(Math.abs(wh.omega), brake / inertia * dt);
    kappa = (wh.omega * wh.radius - vx) / ref;
    /* combined slip: a locked or spinning tyre has little grip left for sideways forces */
    const alpha = Math.atan2(vy, ref), sum = Math.hypot(kappa, alpha) || 1e-6, F = max * shape(sum);
    Fx = F * kappa / sum;
    let Fy = -F * alpha / sum;
    if (input.handbrake && !wh.front) Fy = -Math.sign(alpha) * Math.max(Math.abs(Fy), 0.38 * max * shape(Math.abs(alpha)));  // keeps the slide catchable
    const limit = Math.abs(vy) * wh.corner / dt * 0.6;
    Fy = clamp(Fy, -limit, limit);
    const total = Math.hypot(Fx, Fy);
    if (total > max) { Fx *= max / total; Fy *= max / total; }
    wh.alpha = Math.atan2(vy, ref); wh.slip = kappa; wh.slide = Math.min(1, Math.hypot(kappa * 4, Math.abs(Math.atan2(vy, ref)) * 5) - 0.6);
    /* lateral force acts a little above the road (roll centre), which sets how much the body leans */
    impulse(mul(wf, Fx), add(wh.contact.point, mul(up, s.rollCentre * 0.5)));
    impulse(mul(ws, Fy), add(wh.contact.point, mul(up, s.rollCentre)));
    /* sand, snow and grass drag on the tyre; limited so that it can stop the car but never push it backwards */
    const roll = surfaceOf(wh.contact.name).roll;
    if (roll) impulse(mul(wf, -Math.sign(vx) * Math.min(roll * wh.load, Math.abs(vx) * wh.corner / dt * 0.2)), add(wh.contact.point, mul(up, s.rollCentre)));
    wh.spin += wh.omega * dt;
  });

  /* aerodynamics */
  const v2 = dot(v, v);
  if (v2 > 1) impulse(mul(norm(v), -s.dragK * v2), pos);
  impulse(mul(up, -s.downforceK[0] * speed * speed), add(pos, mul(fwd, lf)));
  impulse(mul(up, -s.downforceK[1] * speed * speed), add(pos, mul(fwd, -lr)));
}


export { GT3RS, add, sub, mul, dot, cross, norm, clamp, rotate, arr, obj, curve, createVehicle, shift, stepVehicle };
