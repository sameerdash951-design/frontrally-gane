import * as THREE from 'three';
import { cockpit } from './car/vehicleModels.js';

/* camera.js: chase, far, cockpit, hood and side views. */

const VIEWS = ['Chase', 'Far chase', 'Cockpit', 'Hood', 'Side (watch the suspension)'];

function createCamera(camera) {
  const flat = new THREE.Vector3(0, 0, 1), aim = new THREE.Vector3(), f = new THREE.Vector3(), v = new THREE.Vector3();
  let view = 0, snap = true, last = 0, pull = 0;
  /* vertical field of view that gives about the wanted horizontal one, within limits */
  const fit = (horizontal, min, max) => THREE.MathUtils.clamp(2 * Math.atan(Math.tan(horizontal * Math.PI / 360) / camera.aspect) * 180 / Math.PI, min, max);
  return {
    get cockpit() { return view === 2; },
    next() { view = (view + 1) % VIEWS.length; snap = true; return VIEWS[view]; },
    update(car, velocity, speed, dt, eye) {
      f.set(0, 0, 1).applyQuaternion(car.quaternion); f.y = 0; f.normalize();
      v.set(velocity.x, 0, velocity.z);
      if (speed > 6 && view < 2) f.lerp(v.normalize(), 0.45).normalize();      // show where a drift is heading
      flat.lerp(f, snap ? 1 : 1 - Math.exp(-dt * 4.5)).normalize();
      pull += (THREE.MathUtils.clamp((speed - last) / dt * 0.035, -0.45, 0.55) - pull) * (1 - Math.exp(-dt * 3)); last = speed;
      const p = car.position, fast = Math.min(1, Math.abs(speed) / 75);
      const near = view === 2 ? 0.05 : 0.2;
      camera.up.set(0, 1, 0);
      let fov;
      if (view === 2) {
        camera.up.applyQuaternion(car.quaternion);
        const e = eye || [0.34, 0.68, -0.2];
        camera.position.set(e[0], e[1], e[2]).applyQuaternion(car.quaternion).add(p);
        aim.set(e[0], e[1] - 2.1, e[2] + 10).applyQuaternion(car.quaternion).add(p);
        fov = fit(90, 40, 56);
      } else if (view === 3) {
        camera.position.set(0, 0.68, 0.75).applyQuaternion(car.quaternion).add(p);
        aim.set(0, 0.45, 12).applyQuaternion(car.quaternion).add(p);
        fov = fit(100, 42, 62) + fast * 8;
      } else if (view === 4) {
        camera.position.set(flat.z * 6, 0.35, -flat.x * 6).add(p);
        aim.copy(p);
        fov = fit(70, 30, 55);
      } else {
        fov = fit(96, 38, 50);
        const far = view === 1;
        const back = (far ? 9.6 : 6.1 - (fov - 38) * 0.1) + pull + fast * 0.5, rise = far ? 2.7 : 1.8;
        const y = p.y + rise;
        camera.position.set(p.x - flat.x * back, snap ? y : THREE.MathUtils.lerp(camera.position.y, y, 1 - Math.exp(-dt * 7)), p.z - flat.z * back);
        camera.position.y = Math.max(0.5, camera.position.y);
        /* pitch so the rear bumper sits just above the speed display */
        const below = Math.atan((rise + 0.44) / (back - 2.03));
        const pitch = below - Math.atan(0.55 * Math.tan(fov * Math.PI / 360));
        aim.copy(camera.position).addScaledVector(flat, 10); aim.y -= 10 * Math.tan(pitch);
        fov += fast * 9;
      }
      if (camera.near !== near) camera.near = near;
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.lookAt(aim);
      snap = false;
    }
  };
}


export { VIEWS, createCamera };
