/* surfaces.js: what each kind of ground does to a tyre, and what the tyre throws off it.
   Pure data and maths (no library imports). mu = grip, roll = rolling resistance (share of wheel load),
   bump = height of the small unevenness the suspension rides over (m), track = faint mark left just by rolling. */
export const SURFACES = {
  'Tarmac':    { mu: 1.35, roll: 0,     bump: 0,     track: 0,    dust: 0,    chunk: 0,    colour: 0xb9bcc2, chunkColour: 0x333333, mark: 0x07070a },
  'Gravel':    { mu: 0.76, roll: 0.025, bump: 0.005, track: 0.18, dust: 0.7,  chunk: 1,    colour: 0xa39a8c, chunkColour: 0x6f675c, mark: 0x3b352d },
  'Sand':      { mu: 0.58, roll: 0.075, bump: 0.008, track: 0.4,  dust: 1.4,  chunk: 0.5,  colour: 0xd2a873, chunkColour: 0xb98a55, mark: 0x6e4a2a },
  'Grass':     { mu: 0.62, roll: 0.04,  bump: 0.011, track: 0.16, dust: 0.45, chunk: 0.9,  colour: 0x8a7355, chunkColour: 0x4f6b2a, mark: 0x2c2a16 },
  'Snow':      { mu: 0.45, roll: 0.045, bump: 0.007, track: 0.5,  dust: 1.2,  chunk: 0.7,  colour: 0xeef4ff, chunkColour: 0xffffff, mark: 0x6d7f9c },
  'Snow road': { mu: 0.6,  roll: 0.015, bump: 0.003, track: 0.28, dust: 0.7,  chunk: 0.35, colour: 0xe6eefb, chunkColour: 0xffffff, mark: 0x647388 }
};
/* anything else (ramps, concrete, rock tops) behaves like dry hard ground with nothing to throw up */
export const surfaceOf = name => SURFACES[name] || SURFACES.Tarmac;

/* the same spot always has the same height, so bumps are part of the ground and not random shaking */
export const bumpAt = (x, z, height) => height * (Math.sin(x * 2.1 + Math.sin(z * 0.9)) * Math.sin(z * 2.4) + 0.5 * Math.sin((x + z) * 1.3));

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

/* wheel = one wheel of the vehicle after stepVehicle. Returns how strong a mark it leaves and how many
   particles a second it throws. Nothing at all for a wheel that is in the air or standing still. */
export function wheelEffects(wheel, speed, braking) {
  const out = { mark: 0, smoke: 0, dust: 0, chunk: 0, slipSpeed: 0 };
  if (!wheel.contact) return out;
  const s = surfaceOf(wheel.contact.name), v = Math.abs(speed), ref = Math.max(v, 3);
  const kappa = Math.abs(wheel.slip), alpha = Math.abs(wheel.alpha || 0);
  const spin = Math.abs(wheel.omega * wheel.radius);
  /* a tyre at rest has no real slip, whatever the solver's leftovers say */
  if (v < 1.5 && spin < 2) return out;
  const slip = out.slipSpeed = ref * Math.hypot(Math.min(kappa, 2), Math.min(alpha, 1.2));
  let slide = clamp01(Math.max((kappa - 0.1) * 4, (alpha - 0.11) * 5));
  if (braking > 0.5 && v > 6 && kappa > 0.07) slide = Math.max(slide, 0.35);
  if (s.track) {
    out.mark = clamp01(s.track + slide * 0.55);
    out.dust = Math.min(45, s.dust * (Math.max(0, v - 3) * 0.55 + Math.max(0, slip - 1) * 3.5));
    out.chunk = Math.min(30, s.chunk * (Math.max(0, v - 4) * 0.12 + Math.max(0, slip - 1.5) * 4));
  } else {
    out.mark = slide > 0.08 ? slide * 0.85 : 0;
    out.smoke = slip > 3.5 ? Math.min(30, (slip - 3.5) * 5) : 0;
  }
  return out;
}
