import * as THREE from 'three';

/* dents.js: bends the car mesh where it was hit, and smoke from a damaged engine. */

function dent(root, hit, spec) {
  root.updateMatrixWorld(true);
  const [w, , l] = spec.size, [x, z] = hit.side;
  const scale = 1 / Math.max(Math.abs(x) / (w / 2), Math.abs(z) / (l / 2));
  const at = root.localToWorld(new THREE.Vector3(x * scale, 0.05, z * scale));
  const push = root.localToWorld(new THREE.Vector3(0, 0.05, 0)).sub(at).normalize();
  const radius = 0.55 + hit.severity * 0.6, depth = 0.05 + hit.severity * 0.22, v = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh && !o.isLineSegments) return;
    if (!o.userData.original) { o.geometry = o.geometry.clone(); o.userData.original = o.geometry.attributes.position.clone(); o.userData.originalNormal = o.geometry.attributes.normal?.clone(); }
    const p = o.geometry.attributes.position;
    let moved = false;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      const d = v.distanceTo(at);
      if (d >= radius) continue;
      const crumple = 0.7 + 0.3 * Math.sin(v.x * 23 + v.y * 31 + v.z * 19);
      v.addScaledVector(push, depth * (1 - d / radius) * crumple);
      o.worldToLocal(v); p.setXYZ(i, v.x, v.y, v.z); moved = true;
    }
    if (!moved) return;
    p.needsUpdate = true;
    const n = o.geometry.attributes.normal, n0 = o.userData.originalNormal, p0 = o.userData.original;
    if (!o.isMesh || !n) return;
    o.geometry.computeVertexNormals();
    for (let i = 0; i < p.count; i++) if (p.getX(i) === p0.getX(i) && p.getY(i) === p0.getY(i) && p.getZ(i) === p0.getZ(i)) n.setXYZ(i, n0.getX(i), n0.getY(i), n0.getZ(i));
  });
}

function undent(root) {
  root.traverse(o => {
    if (!o.userData.original) return;
    o.geometry.attributes.position.copy(o.userData.original); o.geometry.attributes.position.needsUpdate = true;
    if (o.userData.originalNormal) { o.geometry.attributes.normal.copy(o.userData.originalNormal); o.geometry.attributes.normal.needsUpdate = true; }
  });
}

function createSmoke(scene) {
  const puffs = Array.from({ length: 24 }, () => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0x555a62, transparent: true, depthWrite: false }));
    m.visible = false; scene.add(m); return { m, life: 0 };
  });
  let wait = 0;
  return {
    update(damage, car, dt) {
      wait -= dt;
      if (damage > 0.35 && wait <= 0) {
        const p = puffs.find(q => q.life <= 0);
        if (p) { p.life = 1.4; p.m.position.set(0, 0.45, -1.7).applyQuaternion(car.quaternion).add(car.position); wait = 0.14 - damage * 0.08; }
      }
      for (const p of puffs) {
        p.life -= dt; p.m.visible = p.life > 0;
        if (p.m.visible) { p.m.position.y += dt * 1.1; p.m.scale.setScalar(2.4 - p.life * 1.3); p.m.material.opacity = p.life * 0.35; }
      }
    }
  };
}


export { dent, undent, createSmoke };
