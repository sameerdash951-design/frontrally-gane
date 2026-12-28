import { $ } from '../ui.js';

/* raceManager.js: countdown, checkpoints, laps and timing for a time trial. No library imports. */
function createRace(track, laps = 3) {
  const start = track.nearest(0, 10).index;
  const gates = [0.25, 0.5, 0.75, 0].map(f => (start + Math.round(track.count * f)) % track.count);
  const race = { state: 'free', laps, lap: 1, time: 0, lapTime: 0, lapTimes: [], count: 0, next: 0, start, gates };
  race.begin = () => Object.assign(race, { state: 'countdown', lap: 1, time: 0, lapTime: 0, lapTimes: [], count: 3, next: 0, clock: 3 });
  race.stop = () => { race.state = 'free'; };
  /* where to put a car that resets mid-race */
  race.respawn = () => {
    const p = track.samples[race.next ? gates[race.next - 1] : (race.lap > 1 ? start : track.nearest(0, 0).index)];
    return { x: p.x, z: p.z, yaw: p.yaw };
  };
  race.update = (dt, x, z) => {
    if (race.state === 'countdown') {
      race.clock -= dt;
      if (race.clock <= 0) { race.state = 'racing'; return 'go'; }
      const c = Math.ceil(race.clock);
      if (c !== race.count) { race.count = c; return 'count'; }
      return null;
    }
    if (race.state !== 'racing') return null;
    race.time += dt; race.lapTime += dt;
    const p = track.samples[gates[race.next]];
    const along = (x - p.x) * p.tx + (z - p.z) * p.tz, across = (x - p.x) * p.lx + (z - p.z) * p.lz;
    if (along < 0 || along > 12 || Math.abs(across) > 14) return null;
    if (race.next < 3) { race.next++; return 'gate'; }
    race.lapTimes.push(race.lapTime); race.lapTime = 0; race.next = 0;
    if (race.lap === race.laps) { race.state = 'finished'; return 'finish'; }
    race.lap++; return 'lap';
  };
  return race;
}
const clockText = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;


export { createRace, clockText };
