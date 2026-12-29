import RAPIER from '@dimforge/rapier3d-compat';

/* physics.js: Rapier world, test ground colliders and the wheel raycast. */

async function createPhysics(spec) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 120;
  const surfaces = new Map();                       // collider handle -> {mu, name}

  function fixed(x, y, z, hx, hy, hz, quat, mu, name) {
    const d = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.6);
    if (quat) d.setRotation(quat);
    const c = world.createCollider(d);
    surfaces.set(c.handle, { mu, name });
    return c;
  }

  const [w, h, l] = spec.size;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(0, spec.comHeight + 0.05, 0).setCanSleep(false).setCcdEnabled(true));
  /* mass properties come from the spec, so the collider itself is weightless */
  body.setAdditionalMassProperties(spec.mass, { x: 0, y: 0, z: 0 },
    { x: spec.inertia[0], y: spec.inertia[1], z: spec.inertia[2] }, { x: 0, y: 0, z: 0, w: 1 }, true);
  world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2).setTranslation(0, 0.12, 0.2)
    .setDensity(0).setFriction(0.3).setRestitution(0.15), body);

  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  function ground(o, d, max, self = body) {
    ray.origin = { x: o[0], y: o[1], z: o[2] };
    ray.dir = { x: d[0], y: d[1], z: d[2] };
    const hit = world.castRayAndGetNormal(ray, max, true, undefined, undefined, undefined, self);
    if (!hit) return null;
    const s = surfaces.get(hit.collider.handle) || { mu: 1, name: 'Object' };
    return { dist: hit.timeOfImpact ?? hit.toi, normal: [hit.normal.x, hit.normal.y, hit.normal.z], mu: s.mu, name: s.name };
  }

  function reset(pose = { x: 0, z: 0, yaw: 0 }, b = body) {
    b.setTranslation({ x: pose.x, y: spec.comHeight + 0.05, z: pose.z }, true);
    b.setRotation({ x: 0, y: Math.sin(pose.yaw / 2), z: 0, w: Math.cos(pose.yaw / 2) }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  /* another car with the same mass, shape and ground sensing as the player's */
  function addCar(other = spec) {
    const [w, h, l] = other.size;
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true));
    b.setAdditionalMassProperties(other.mass, { x: 0, y: 0, z: 0 }, { x: other.inertia[0], y: other.inertia[1], z: other.inertia[2] }, { x: 0, y: 0, z: 0, w: 1 }, true);
    world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2).setTranslation(0, 0.12, 0.2).setDensity(0).setFriction(0.3).setRestitution(0.15), b);
    return {
      body: b,
      ground: (o, d, max) => ground(o, d, max, b),
      reset: pose => { reset(pose, b); b.setTranslation({ x: pose.x, y: other.comHeight + 0.05, z: pose.z }, true); }
    };
  }

  return { RAPIER, world, body, fixed, ground, reset, addCar };
}


export { createPhysics };
