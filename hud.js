/* hud.js: the "Racing" layout's live extras (turn arrow, checkpoint distance, progress) and the layout switch.
   Every number shown comes from the track, the race or the car. */
const read = () => { try { return localStorage.getItem('frostline.layout') || 'Racing'; } catch (_) { return 'Racing'; } };

export function createHud(track, race) {
  const $ = id => document.getElementById(id), S = track.samples, n = track.count;
  const button = $('layout');
  const use = name => {
    document.body.classList.toggle('hud2', name === 'Racing');
    button.textContent = 'Layout: ' + name;
    try { localStorage.setItem('frostline.layout', name); } catch (_) { }
  };
  button.onclick = () => use(button.textContent.endsWith('Racing') ? 'Classic' : 'Racing');
  use(read());
  const ahead = (from, to) => ((to - from + n) % n) * track.spacing;

  return {
    update(x, z, velocity) {
      const near = track.nearest(x, z), i = near.index, here = S[i];
      /* next bend, only while driving along the road */
      let turn = null;
      if (near.dist < 14 && velocity.x * here.tx + velocity.z * here.tz > 3)
        for (let k = 3; k < 45; k++) {
          const p = S[(i + k) % n];
          if (Math.abs(p.curve) > 0.022) { turn = { left: p.curve > 0, metres: Math.round(k * track.spacing) }; break; }
        }
      $('turnsign').hidden = !turn;
      if (turn) {
        $('turnsign').classList.toggle('left', turn.left);
        $('turnsign').lastElementChild.textContent = turn.metres + ' m';
      }
      const racing = race.state === 'racing';
      $('next').hidden = !racing;
      $('progress').hidden = !racing;
      if (racing) {
        $('next').textContent = (race.next === 3 ? (race.lap === race.laps ? 'Finish' : 'Lap line') : 'Checkpoint') + ' in ' + Math.round(ahead(i, race.gates[race.next])) + ' m';
        /* just behind the start line counts as the start of a lap, not the end */
        let part = ((i - race.start + n) % n) / n;
        if (race.next === 0 && part > 0.6) part = 0;
        $('progress').textContent = Math.round(Math.min(1, (race.lap - 1 + part) / race.laps) * 100) + '%';
      }
    }
  };
}
