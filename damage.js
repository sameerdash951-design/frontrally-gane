

/* damageSystem.js: turns impacts into damage. Pure logic, no library imports.
   Zones and wheels use car axes: +z front, +x left. */
const DAMAGE_MODES = ['Off', 'Cosmetic', 'Full'];

function createDamage() {
  return { mode: 2, front: 0, rear: 0, left: 0, right: 0, engine: 0, pull: 0, wheels: [0, 0, 0, 0] };
}
function repair(d) {
  d.front = d.rear = d.left = d.right = d.engine = d.pull = 0; d.wheels.fill(0);
}
const up = (a, b) => Math.min(1, a + b);

/* dv = sudden velocity change of the car in its own axes (m/s).
   Returns null for a light touch, else {severity, side: [x, z]} pointing at where the hit landed. */
function impact(d, dv) {
  const size = Math.hypot(dv[0], dv[2]);
  if (!d.mode || size < 3) return null;
  const x = -dv[0] / size, z = -dv[2] / size;       // the car is pushed away from what it hit
  const severity = Math.min(1, (size - 3) / 22);
  d.front = up(d.front, severity * Math.max(0, z));
  d.rear = up(d.rear, severity * Math.max(0, -z));
  d.left = up(d.left, severity * Math.max(0, x));
  d.right = up(d.right, severity * Math.max(0, -x));
  if (d.mode === 2) {
    d.engine = up(d.engine, severity * (Math.max(0, -z) * 0.8 + Math.max(0, z) * 0.35));  // rear engine
    const corners = [[1, 1], [-1, 1], [1, -1], [-1, -1]];                                  // FL FR RL RR
    corners.forEach(([cx, cz], i) => {
      const facing = (cx * x + cz * z) / Math.SQRT2;
      if (facing > 0.3) d.wheels[i] = up(d.wheels[i], severity * facing);
    });
    d.pull = Math.max(-1, Math.min(1, d.wheels[0] - d.wheels[1]));
  }
  return { severity, side: [x, z] };
}


export { DAMAGE_MODES, createDamage, repair, up, impact };
