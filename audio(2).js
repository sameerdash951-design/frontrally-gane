import { impact } from './damage.js';
import { seed, noise } from '../renderer.js';

/* vehicleAudio.js: flat-six sound built in code (no recordings). Four engine loops at different
   revs are crossfaded and pitched, so the tone changes across the range. */
/* one voice per engine: pitch of the exhaust pulses, how uneven the firing is, filtering and extras */
const VOICES = {
  flat6: { cyl: 6, redline: 9000, body: 115, mid: [380, 260], top: [1150, 900, 0.25], hiss: 0.18, decay: 1,
    uneven: [1, 0.82, 0.93, 0.78, 0.97, 0.86], tone: [900, 0.35, 4200], vol: 1, pops: 6, shift: 0.6, turbo: 0 },
  v12: { cyl: 12, redline: 8700, body: 170, mid: [620, 420], top: [1900, 1500, 0.45], hiss: 0.08, decay: 1.25,
    uneven: [1, 0.96, 0.98, 0.95, 0.99, 0.97], tone: [1400, 0.55, 5500], vol: 1.05, pops: 9, shift: 1.1, turbo: 0 },
  tt6: { cyl: 6, redline: 6000, body: 68, mid: [190, 120], top: [620, 300, 0.12], hiss: 0.22, decay: 0.6,
    uneven: [1, 0.7, 0.9, 0.66, 0.95, 0.74], tone: [420, 0.22, 2200], vol: 1.15, pops: 0, shift: 0.25, turbo: 1 }
};
const voice = () => VOICES[globalThis.frostCar?.voice || { 'Aventador SVJ': 'v12', 'F-150 Raptor': 'tt6' }[globalThis.frostCar?.name] || 'flat6'];
const loopRevs = v => [0.17, 0.39, 0.64, 0.91].map(f => Math.round(f * v.redline));

function engineLoop(rpm, rate, v = voice()) {
  const firing = rpm * v.cyl / 120;
  const cycles = Math.max(6, Math.round(firing * 0.6 / 6) * 6);
  const n = Math.round(cycles / firing * rate), data = new Float32Array(n);
  const uneven = v.uneven;                                  // cylinder to cylinder difference
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 * 2 - 1;
  const high = rpm / v.redline;
  for (let c = 0; c < cycles; c++) {
    const start = Math.round(c * n / cycles), a = uneven[c % 6], len = Math.round(rate * 0.028);
    for (let i = 0; i < len; i++) {
      const t = i / rate;
      data[(start + i) % n] += a * (Math.sin(2 * Math.PI * v.body * t) * Math.exp(-t * 150 * v.decay)
        + 0.55 * Math.sin(2 * Math.PI * (v.mid[0] + v.mid[1] * high) * t) * Math.exp(-t * 230 * v.decay)
        + (v.top[2] + 0.3 * high) * Math.sin(2 * Math.PI * (v.top[0] + v.top[1] * high) * t) * Math.exp(-t * 420 * v.decay)
        + v.hiss * rnd() * Math.exp(-t * 300));
    }
  }
  let mean = 0, peak = 0; for (const v of data) mean += v / n;
  for (let i = 0; i < n; i++) { data[i] -= mean; peak = Math.max(peak, Math.abs(data[i])); }
  for (let i = 0; i < n; i++) data[i] *= 0.8 / peak;
  return data;
}

function createAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
  const master = ctx.createGain(); master.connect(out);
  const gain = (to, v = 0) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.connect(master);
  const loop = (data, to) => {
    const b = ctx.createBuffer(1, data.length, ctx.sampleRate); b.getChannelData(0).set(data);
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; const g = gain(to); s.connect(g); s.start();
    return { s, g: g.gain };
  };
  const v = voice(), LOOP_RPM = loopRevs(v);
  const layers = LOOP_RPM.map(r => loop(engineLoop(r, ctx.sampleRate, v), tone));
  const whistle = ctx.createOscillator(), whistleGain = gain(master); whistle.connect(whistleGain); whistle.start();
  let boost = 0;
  const noise = new Float32Array(ctx.sampleRate * 2).map(() => Math.random() * 2 - 1);
  const filtered = (type, f, q) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.connect(master); const l = loop(noise, x); return { g: l.g, f: x.frequency }; };
  const squeal = filtered('bandpass', 1150, 11), wind = filtered('lowpass', 500, 0.3), snow = filtered('bandpass', 1600, 0.7);
  function burst(type, f, dur, vol, delay = 0) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), x = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = ctx.createBuffer(1, noise.length, ctx.sampleRate); s.buffer.getChannelData(0).set(noise);
    x.type = type; x.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(x).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur);
  }
  let lastGear = 1, lastThrottle = 0, load = 0;
  const to = (p, v, t = 0.04) => p.setTargetAtTime(v, ctx.currentTime, t);
  return {
    ctx, master,
    impact(severity) { burst('lowpass', 260, 0.45, 0.4 + severity); burst('bandpass', 1700, 0.2, severity * 0.8); burst('highpass', 3800, 0.35, severity * 0.35, 0.04); },
    update(car, input, surface, dt) {
      const rpm = Math.max(car.spec.idle, car.rpm);
      load += ((car.shiftTimer ? 0 : input.throttle) - load) * Math.min(1, dt * 12);
      layers.forEach((l, i) => {
        const lo = LOOP_RPM[i - 1], mid = LOOP_RPM[i], hi = LOOP_RPM[i + 1];
        let w = 1;
        if (rpm < mid && lo) w = Math.max(0, (rpm - lo) / (mid - lo));
        if (rpm > mid && hi) w = Math.max(0, (hi - rpm) / (hi - mid));
        to(l.g, Math.sqrt(w) * (0.16 + 0.3 * load) * v.vol);
        to(l.s.playbackRate, rpm / mid, 0.025);
      });
      to(tone.frequency, v.tone[0] + rpm * v.tone[1] + load * v.tone[2]);
      if (v.turbo) {                                        // turbos spool slowly and hiss when you lift off
        boost += (load * Math.min(1, rpm / 3000) - boost) * Math.min(1, dt * 2.5);
        to(whistle.frequency, 1500 + boost * 4200); to(whistleGain.gain, boost * boost * 0.05);
        if (boost > 0.45 && input.throttle < 0.1) { burst('highpass', 2600, 0.4, boost * 0.45); boost = 0; }
      }
      if (car.gear !== lastGear) { burst('lowpass', 420, 0.1, v.shift); lastGear = car.gear; }
      if (lastThrottle > 0.5 && input.throttle < 0.1 && rpm > v.redline * 0.55)          // overrun crackle
        for (let i = 0; i < v.pops; i++) burst('bandpass', 500 + Math.random() * 900, 0.05, 0.5, 0.06 + i * 0.07 + Math.random() * 0.04);
      lastThrottle = input.throttle;
      const speed = Math.abs(car.speed), slide = Math.max(0, ...car.wheels.map(w => w.contact ? w.slide : 0)) * Math.min(1, speed / 6);
      to(squeal.g, surface === 'Tarmac' ? slide * 0.5 : 0); to(squeal.f, 950 + speed * 6);
      to(snow.g, surface !== 'Tarmac' ? Math.min(0.35, speed / 60 + slide * 0.2) : 0);
      to(wind.g, Math.min(0.6, (speed / 75) ** 2)); to(wind.f, 300 + speed * 20);
    }
  };
}


export { VOICES, engineLoop, createAudio };
