import { shift } from './car/vehicle.js';

/* drive.js: what the two pedals mean in an automatic. Brake held at a standstill selects reverse,
   gas held at a standstill selects first again. A manual box is left exactly as the driver set it. */
const STOPPED = 0.6;            // m/s
const HOLD = 0.25;              // seconds the pedal must be held at a standstill
const REVERSE_POWER = 0.45;     // share of full throttle available in reverse
const REVERSE_TOP = 9.5;        // m/s, about 34 km/h

export function createDrive() {
  let wait = 0, ramp = 0;
  const out = { steer: 0, throttle: 0, brake: 0, handbrake: false };
  return function drive(car, input, dt) {
    Object.assign(out, input);
    if (!car.auto) { wait = ramp = 0; return out; }
    const gas = input.throttle > 0.05, brake = input.brake > 0.05;
    const wanted = car.gear >= 1 ? (brake && !gas ? -1 : null) : car.gear < 0 ? (gas && !brake ? 1 : null) : gas ? 1 : brake ? -1 : null;
    wait = wanted !== null && !input.handbrake && Math.abs(car.speed) < STOPPED ? wait + dt : 0;
    if (wait >= HOLD) { shift(car, wanted); wait = ramp = 0; }
    if (car.gear < 0) {                                    // the pedals swap jobs while reversing
      ramp = brake && !gas ? Math.min(1, ramp + dt / 0.7) : 0;
      const room = Math.max(0, Math.min(1, (REVERSE_TOP + car.speed) / 2));   // eases off near top speed
      out.throttle = input.brake * REVERSE_POWER * ramp * room;
      out.brake = input.throttle;
      if (gas && brake) out.brake = 1;
    }
    return out;
  };
}
