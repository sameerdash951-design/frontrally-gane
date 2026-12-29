/* keys.js: keyboard bindings. The first key of each action can be remapped and is saved in this browser. */
export const ACTIONS = [
  ['throttle', 'Accelerate'], ['brake', 'Brake / reverse'], ['left', 'Steer left'], ['right', 'Steer right'],
  ['handbrake', 'Handbrake'], ['camera', 'Change camera'], ['reset', 'Reset / recover car'],
  ['pause', 'Pause'], ['gearUp', 'Gear up (manual)'], ['gearDown', 'Gear down (manual)']
];
const DEFAULTS = {
  throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'], camera: ['KeyC', 'KeyV'], reset: ['KeyR', 'Backspace'], pause: ['Escape', 'KeyP'],
  gearUp: ['KeyE'], gearDown: ['KeyQ']
};
const STORE = 'frostline.keys';
const copy = () => Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, [...v]]));
let map = copy();
try {
  const saved = JSON.parse(localStorage.getItem(STORE)) || {};
  for (const k in map) if (Array.isArray(saved[k])) map[k] = saved[k].filter(c => typeof c === 'string');
} catch (_) { }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(map)); } catch (_) { } };
const down = new Set();

export const actionOf = code => Object.keys(map).find(a => map[a].includes(code)) || null;
export const held = action => map[action].some(c => down.has(c));
export const press = code => down.add(code);
export const lift = code => down.delete(code);
export const releaseAll = () => down.clear();
export const name = code => ({ Space: 'Space', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift' })[code] || code.replace(/^(Key|Digit)/, '');
export const label = action => map[action].map(name).join(' / ') || 'not set';
/* the new key becomes the main key; it is taken away from whatever used it before */
export function bind(action, code) {
  const old = map[action][0], other = actionOf(code);
  if (other && other !== action) {
    map[other] = map[other].filter(c => c !== code);
    if (!map[other].length && old) { map[other] = [old]; map[action] = map[action].filter(c => c !== old); }
  }
  map[action] = [code, ...map[action].filter(c => c !== code && c !== old)];
  save(); down.clear();
}
export function restore() { map = copy(); save(); down.clear(); }
