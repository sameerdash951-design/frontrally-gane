/* cars.js: real-world based figures; suspension, grip and aero are game tuning. */
import { GT3RS } from './vehicle.js';
export const CARS = {
  gt3rs: { ...GT3RS, title: 'Porsche 911 GT3 RS', file: 'porsche-911-gt3rs.glb', flip: false, cyl: 6, loose: 1,
    colours: { paint: /carpaint/i, rim: /wheels_chrome|GT3RS_black/i, caliper: /caliper/i, glass: /_glass|blackGlass/i, interior: /leather|carpet|fabric|Interior/i, trim: /carbon|rubbertrim/i } },
  svj: { ...GT3RS, title: 'Lamborghini Aventador SVJ', name: 'Aventador SVJ', file: 'aventador-svj.glb', flip: false, cyl: 12, paint: /Base_Material|RED_PAINT/, loose: 0.88, rimSize: 0.72,
    colours: { paint: /carpaint/i, rim: /^rim /, caliper: /Calliper/i, glass: /Window/i, interior: /InteriorA|SeatBelt/i, trim: /Carbon1|PAINT_BLACK|PLASTIC|Grille/i },
    wheelPick: (chain, material) => { const m = /3DWheel[ _](Front|Rear)[ _](L|R)/.exec(chain); return m ? (m[1] === 'Front' ? 0 : 2) + (m[2] === 'L' ? 0 : 1) : null; },
    mass: 1750, size: [2.1, 0.6, 4.94], inertia: [2900, 3300, 850], comHeight: 0.43, wheelbase: 2.7, frontWeight: 0.43, track: [1.72, 1.68],
    radius: [0.333, 0.357], travel: 0.08, freq: [2.8, 3.0], antiRoll: [32000, 26000],
    torque: [[1000, 400], [2500, 560], [4500, 660], [6750, 720], [8500, 630], [8700, 600]],
    idle: 900, redline: 8700, gears: [3.91, 2.44, 1.81, 1.46, 1.19, 0.97, 0.84], reverse: 2.9, final: 2.74,
    drive: 'AWD', diffLock: 300, brakeTorque: 7800, brakeBias: 0.58, grip: [1.05, 1.12], steerLock: 0.54, dragK: 0.55, downforceK: [0.7, 1.0] },
  raptor: { ...GT3RS, title: 'Ford F-150 Raptor', name: 'F-150 Raptor', file: 'f150-raptor.glb.gz', flip: true, cyl: 6, paint: /PAINT_1_/, loose: 1.3, rimSize: 0.58,
    colours: { paint: /carpaint/i, rim: /^rim /, caliper: /discbrake|PAINT_2/i, glass: /glass/i, interior: /leather|carpet|console/i, trim: /crome|chrome|carbon|grill|Matte_Black|dinghy/i }, vmax: 172,
    wheelPick: (chain, material, c) => /tyrewall|discbrake/i.test(material) && Math.abs(c.x) > 0.55 ? (c.z > 0 ? 0 : 2) + (c.x > 0 ? 0 : 1) : null,
    mass: 2600, size: [2.19, 0.9, 5.89], inertia: [8500, 9200, 1900], comHeight: 0.8, wheelbase: 3.69, frontWeight: 0.56, track: [1.87, 1.87],
    radius: [0.46, 0.46], travel: 0.22, freq: [1.4, 1.6], damping: 0.65, antiRoll: [14000, 8000], rollCentre: 0.3,
    torque: [[1000, 420], [2000, 640], [3500, 691], [5000, 640], [6000, 530]],
    idle: 700, redline: 6000, gears: [4.7, 2.99, 2.15, 1.77, 1.52, 1.28, 1.0, 0.85, 0.69, 0.64], reverse: 4.87, final: 4.1,
    drive: 'AWD', diffLock: 180, brakeTorque: 8200, brakeBias: 0.62, grip: [0.82, 0.86], stiffness: 8, steerLock: 0.6, dragK: 1.05, downforceK: [0, 0] }
};
let key = 'gt3rs';
try { if (CARS[localStorage.getItem('frostline.car')]) key = localStorage.getItem('frostline.car'); } catch (_) { }
export const carKey = key;
export const spec = CARS[key];
export function nextCar() {
  const keys = Object.keys(CARS);
  try { localStorage.setItem('frostline.car', keys[(keys.indexOf(key) + 1) % keys.length]); location.reload(); } catch (_) { }
}
