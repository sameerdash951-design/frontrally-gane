/* cars.js: real-world based figures; suspension, grip and aero are game tuning. */
import { GT3RS } from './vehicle.js';
/* shared tuning and part names for the imported cars */
const base = { ...GT3RS, rimSize: 0.68, paint: /^(?!.*(tyre|tire|wheel|black|calip|glass)).*(paint|body|exterior)/i,
  wheelPick: (chain, material, c) => /FW[0-3]_/.test(chain) ? (c.z > 0 ? 0 : 2) + (c.x > 0 ? 0 : 1) : null,
  colours: { paint: /carpaint/i, rim: /^rim /, caliper: /calip/i, glass: /glass|window/i, interior: /leather|interior|seat|alcantara/i, trim: /carbon|chrome|grill/i } };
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
    drive: 'AWD', diffLock: 180, brakeTorque: 8200, brakeBias: 0.62, grip: [0.82, 0.86], stiffness: 8, steerLock: 0.6, dragK: 1.05, downforceK: [0, 0] },
  laferrari: { ...base, title: 'Ferrari LaFerrari', name: 'Ferrari LaFerrari', file: 'laferrari.glb.gz', flip: false, voice: 'v12', cyl: 12, loose: 0.88,
    mass: 1585, size: [2.11, 0.6, 4.7], inertia: [2631, 3012, 761], comHeight: 0.43, wheelbase: 2.64, frontWeight: 0.41,
    track: [1.66, 1.64], radius: [0.328, 0.346], travel: 0.085, antiRoll: [28983, 23549],
    freq: [2.6, 2.8], torque: [[1000, 540], [2775, 810], [5088, 900], [8510, 795], [9250, 716]], idle: 900, redline: 9250, gears: [3.283, 2.677, 2.183, 1.781, 1.452, 1.184, 0.966], reverse: 3.2, final: 3.5,
    drive: 'RWD', diffLock: 300, brakeTorque: 7132, brakeBias: 0.6, grip: [1.1, 1.17], steerLock: 0.56, dragK: 0.617, downforceK: [0.6, 0.9], vmax: 350 },
  f40: { ...base, title: 'Ferrari F40 LB-Works', name: 'Ferrari F40 LB-Works', file: 'f40.glb.gz', flip: false, voice: 'tt6', cyl: 8, loose: 0.88,
    mass: 1250, size: [2.05, 0.6, 4.36], inertia: [2075, 2375, 600], comHeight: 0.43, wheelbase: 2.38, frontWeight: 0.42,
    track: [1.47, 1.68], radius: [0.304, 0.313], travel: 0.085, antiRoll: [22857, 18571],
    freq: [2.6, 2.8], torque: [[1000, 346], [2325, 519], [4262, 577], [7130, 477], [7750, 429]], idle: 900, redline: 7750, gears: [2.688, 1.98, 1.458, 1.074, 0.791], reverse: 3.2, final: 3.5,
    drive: 'RWD', diffLock: 300, brakeTorque: 5625, brakeBias: 0.6, grip: [1.1, 1.17], steerLock: 0.56, dragK: 0.391, downforceK: [0.6, 0.9], vmax: 324 },
  amggt3: { ...base, title: 'Mercedes-AMG GT3', name: 'Mercedes-AMG GT3', file: 'amggt3.glb.gz', flip: false, voice: 'tt6', cyl: 8, loose: 0.82,
    mass: 1285, size: [2.04, 0.6, 4.75], inertia: [2133, 2442, 617], comHeight: 0.38, wheelbase: 2.6, frontWeight: 0.48,
    track: [1.64, 1.63], radius: [0.336, 0.352], travel: 0.06, antiRoll: [23497, 19091],
    freq: [3.2, 3.4], torque: [[1000, 390], [2220, 585], [4070, 650], [6808, 575], [7400, 518]], idle: 900, redline: 7400, gears: [2.953, 2.337, 1.85, 1.464, 1.159, 0.917], reverse: 3.2, final: 3.5,
    drive: 'RWD', diffLock: 300, brakeTorque: 5782, brakeBias: 0.6, grip: [1.3, 1.37], steerLock: 0.56, dragK: 0.567, downforceK: [1.6, 2.2], vmax: 300 },
  huayra: { ...base, title: 'Pagani Huayra', name: 'Pagani Huayra', file: 'huayra.glb.gz', flip: false, voice: 'v12', cyl: 12, loose: 0.88,
    mass: 1350, size: [2.26, 0.6, 4.61], inertia: [2241, 2565, 648], comHeight: 0.43, wheelbase: 2.75, frontWeight: 0.44,
    track: [1.62, 1.68], radius: [0.346, 0.356], travel: 0.085, antiRoll: [24686, 20057],
    freq: [2.6, 2.8], torque: [[1000, 600], [1950, 900], [3575, 1000], [5980, 869], [6500, 782]], idle: 900, redline: 6500, gears: [2.169, 1.769, 1.443, 1.176, 0.959, 0.782, 0.638], reverse: 3.2, final: 3.5,
    drive: 'RWD', diffLock: 300, brakeTorque: 6075, brakeBias: 0.6, grip: [1.1, 1.17], steerLock: 0.56, dragK: 0.362, downforceK: [0.6, 0.9], vmax: 383 },
  utopia: { ...base, title: 'Pagani Utopia', name: 'Pagani Utopia', file: 'utopia.glb.gz', flip: false, voice: 'v12', cyl: 12, loose: 0.88,
    mass: 1280, size: [2.32, 0.6, 4.6], inertia: [2125, 2432, 614], comHeight: 0.43, wheelbase: 2.77, frontWeight: 0.44,
    track: [1.70, 1.70], radius: [0.358, 0.376], travel: 0.085, antiRoll: [23406, 19017],
    freq: [2.6, 2.8], torque: [[1000, 660], [2010, 990], [3685, 1100], [6164, 998], [6700, 898]], idle: 900, redline: 6700, gears: [2.584, 2.107, 1.719, 1.402, 1.143, 0.932, 0.76], reverse: 3.2, final: 3.5,
    drive: 'RWD', diffLock: 300, brakeTorque: 5760, brakeBias: 0.6, grip: [1.1, 1.17], steerLock: 0.56, dragK: 0.561, downforceK: [0.6, 0.9], vmax: 350 },
  lykan: { ...base, title: 'W Motors Lykan HyperSport', name: 'W Motors Lykan HyperSport', file: 'lykan.glb.gz', flip: false, voice: 'flat6', cyl: 6, loose: 0.88,
    mass: 1380, size: [2.03, 0.6, 4.48], inertia: [2291, 2622, 662], comHeight: 0.43, wheelbase: 2.6, frontWeight: 0.44,
    track: [1.23, 1.25], radius: [0.31, 0.329], travel: 0.085, antiRoll: [25234, 20503],
    freq: [2.6, 2.8], torque: [[1000, 576], [2130, 864], [3905, 960], [6532, 850], [7100, 765]], idle: 900, redline: 7100, gears: [2.123, 1.731, 1.412, 1.151, 0.939, 0.766, 0.624], reverse: 3.2, final: 3.5,
    drive: 'RWD', diffLock: 300, brakeTorque: 6210, brakeBias: 0.6, grip: [1.1, 1.17], steerLock: 0.56, dragK: 0.352, downforceK: [0.6, 0.9], vmax: 395 },
  tourbillon: { ...base, title: 'Bugatti Tourbillon', name: 'Bugatti Tourbillon', file: 'tourbillon.glb.gz', flip: false, voice: 'v12', cyl: 16, loose: 0.88,
    mass: 1995, size: [2.18, 0.6, 4.67], inertia: [3312, 3790, 958], comHeight: 0.43, wheelbase: 2.74, frontWeight: 0.44,
    track: [1.80, 1.80], radius: [0.334, 0.349], travel: 0.085, antiRoll: [36480, 29640],
    freq: [2.6, 2.8], torque: [[1000, 1350], [2700, 2025], [4950, 2250], [8280, 1548], [9000, 1393]], idle: 900, redline: 9000, gears: [2.534, 2.128, 1.786, 1.5, 1.259, 1.057, 0.888, 0.745], reverse: 3.2, final: 3.5,
    drive: 'AWD', diffLock: 300, brakeTorque: 8978, brakeBias: 0.6, grip: [1.02, 1.09], steerLock: 0.56, dragK: 0.569, downforceK: [0.6, 0.9], vmax: 445 },
  veyron: { ...base, title: 'Bugatti Veyron', name: 'Bugatti Veyron', file: 'veyron.glb.gz', flip: false, voice: 'v12', cyl: 16, loose: 0.88,
    mass: 1990, size: [2.11, 0.6, 4.46], inertia: [3303, 3781, 955], comHeight: 0.43, wheelbase: 2.71, frontWeight: 0.45,
    track: [1.47, 1.25], radius: [0.329, 0.341], travel: 0.085, antiRoll: [36389, 29566],
    freq: [2.6, 2.8], torque: [[1000, 900], [1950, 1350], [3575, 1500], [5980, 1429], [6500, 1286]], idle: 900, redline: 6500, gears: [1.941, 1.583, 1.291, 1.053, 0.858, 0.7, 0.571], reverse: 3.2, final: 3.5,
    drive: 'AWD', diffLock: 300, brakeTorque: 8955, brakeBias: 0.6, grip: [1.02, 1.09], steerLock: 0.56, dragK: 0.485, downforceK: [0.6, 0.9], vmax: 410 },
  divo: { ...base, title: 'Bugatti Divo', name: 'Bugatti Divo', file: 'divo.glb.gz', flip: false, voice: 'v12', cyl: 16, loose: 0.88,
    mass: 1960, size: [2.19, 0.6, 4.64], inertia: [3254, 3724, 941], comHeight: 0.43, wheelbase: 2.72, frontWeight: 0.43,
    track: [1.80, 1.80], radius: [0.325, 0.339], travel: 0.085, antiRoll: [35840, 29120],
    freq: [2.6, 2.8], torque: [[1000, 960], [2010, 1440], [3685, 1600], [6164, 1600], [6700, 1440]], idle: 900, redline: 6700, gears: [2.146, 1.75, 1.427, 1.164, 0.949, 0.774, 0.631], reverse: 3.2, final: 3.5,
    drive: 'AWD', diffLock: 300, brakeTorque: 8820, brakeBias: 0.6, grip: [1.02, 1.09], steerLock: 0.56, dragK: 0.761, downforceK: [0.6, 0.9], vmax: 380 },
  bolide: { ...base, title: 'Bugatti Bolide', name: 'Bugatti Bolide', file: 'bolide.glb.gz', flip: false, voice: 'v12', cyl: 16, loose: 0.82,
    mass: 1450, size: [2.13, 0.6, 4.76], inertia: [2407, 2755, 696], comHeight: 0.38, wheelbase: 2.8, frontWeight: 0.44,
    track: [1.68, 1.68], radius: [0.347, 0.359], travel: 0.06, antiRoll: [26514, 21543],
    freq: [3.2, 3.4], torque: [[1000, 960], [2100, 1440], [3850, 1600], [6440, 1600], [7000, 1440]], idle: 900, redline: 7000, gears: [2.051, 1.672, 1.364, 1.112, 0.907, 0.74, 0.603], reverse: 3.2, final: 3.5,
    drive: 'AWD', diffLock: 300, brakeTorque: 6525, brakeBias: 0.6, grip: [1.3, 1.37], steerLock: 0.56, dragK: 0.523, downforceK: [1.6, 2.2], vmax: 440 },
  taycan: { ...base, title: 'Porsche Taycan Turbo GT', name: 'Porsche Taycan Turbo GT', file: 'taycan.glb.gz', flip: false, voice: 'flat6', cyl: 4, loose: 0.88,
    mass: 2220, size: [2.15, 0.6, 4.97], inertia: [3685, 4218, 1066], comHeight: 0.43, wheelbase: 2.9, frontWeight: 0.49,
    track: [1.69, 1.65], radius: [0.362, 0.361], travel: 0.085, antiRoll: [40594, 32983],
    freq: [2.6, 2.8], torque: [[1000, 804], [4800, 1206], [8800, 1340], [14720, 528], [16000, 475]], idle: 0, redline: 16000, gears: [3.888, 2.0], reverse: 3.2, final: 3.5,
    drive: 'AWD', diffLock: 300, brakeTorque: 9990, brakeBias: 0.6, grip: [1.02, 1.09], steerLock: 0.56, dragK: 1.071, downforceK: [0.6, 0.9], vmax: 305 },
  cayenne: { ...base, title: 'Porsche Cayenne Turbo GT', name: 'Porsche Cayenne Turbo GT', file: 'cayenne.glb.gz', flip: false, voice: 'tt6', cyl: 8, loose: 1.2,
    mass: 2220, size: [2.19, 0.6, 4.94], inertia: [3685, 4218, 1066], comHeight: 0.66, wheelbase: 2.89, frontWeight: 0.54,
    track: [1.80, 1.80], radius: [0.356, 0.357], travel: 0.14, antiRoll: [40594, 32983],
    freq: [2.0, 2.2], torque: [[1000, 510], [2040, 765], [3740, 850], [6256, 728], [6800, 655]], idle: 900, redline: 6800, gears: [2.752, 2.329, 1.97, 1.667, 1.411, 1.194, 1.01, 0.855], reverse: 3.2, final: 3.5,
    drive: 'AWD', diffLock: 300, brakeTorque: 9990, brakeBias: 0.6, grip: [0.95, 1.02], steerLock: 0.56, dragK: 0.66, downforceK: [0.6, 0.9], vmax: 300 },
  gt3r: { ...base, title: 'Porsche 911 GT3 R', name: 'Porsche 911 GT3 R', file: 'gt3r.glb.gz', flip: false, voice: 'flat6', cyl: 6, loose: 0.82,
    mass: 1250, size: [1.99, 0.6, 4.62], inertia: [2075, 2375, 600], comHeight: 0.38, wheelbase: 2.44, frontWeight: 0.4,
    track: [1.63, 1.60], radius: [0.33, 0.341], travel: 0.06, antiRoll: [22857, 18571],
    freq: [3.2, 3.4], torque: [[1000, 300], [2775, 450], [5088, 500], [8510, 473], [9250, 426]], idle: 900, redline: 9250, gears: [3.576, 2.83, 2.24, 1.773, 1.403, 1.11], reverse: 3.2, final: 3.5,
    drive: 'RWD', diffLock: 300, brakeTorque: 5625, brakeBias: 0.6, grip: [1.3, 1.37], steerLock: 0.56, dragK: 0.582, downforceK: [1.6, 2.2], vmax: 300 },
  countach: { ...base, title: 'Lamborghini Countach LPI 800-4', name: 'Lamborghini Countach LPI 800-4', file: 'countach.glb.gz', flip: true, voice: 'v12', cyl: 12, loose: 0.88,
    mass: 1595, size: [2.43, 0.6, 4.87], inertia: [2648, 3030, 766], comHeight: 0.43, wheelbase: 2.81, frontWeight: 0.43,
    track: [1.78, 1.80], radius: [0.368, 0.284], travel: 0.085, antiRoll: [29166, 23697],
    freq: [2.6, 2.8], torque: [[1000, 432], [2550, 648], [4675, 720], [7820, 720], [8500, 648]], idle: 900, redline: 8500, gears: [2.441, 1.991, 1.624, 1.324, 1.08, 0.881, 0.718], reverse: 3.2, final: 3.5,
    drive: 'AWD', diffLock: 300, brakeTorque: 7178, brakeBias: 0.6, grip: [1.1, 1.17], steerLock: 0.56, dragK: 0.5, downforceK: [0.6, 0.9], vmax: 355 },
  aventador: { ...base, title: 'Lamborghini Aventador', name: 'Lamborghini Aventador', file: 'aventador.glb.gz', flip: false, voice: 'v12', cyl: 12, loose: 0.88,
    mass: 1690, size: [2.2, 0.6, 4.78], inertia: [2805, 3211, 811], comHeight: 0.43, wheelbase: 2.61, frontWeight: 0.43,
    track: [1.80, 1.80], radius: [0.305, 0.326], travel: 0.085, antiRoll: [30903, 25109],
    freq: [2.6, 2.8], torque: [[1000, 414], [2505, 621], [4592, 690], [7682, 649], [8350, 584]], idle: 900, redline: 8350, gears: [2.792, 2.277, 1.857, 1.514, 1.235, 1.007, 0.821], reverse: 3.2, final: 3.5,
    drive: 'AWD', diffLock: 300, brakeTorque: 7605, brakeBias: 0.6, grip: [1.1, 1.17], steerLock: 0.56, dragK: 0.454, downforceK: [0.6, 0.9], vmax: 350 },
  revuelto: { ...base, title: 'Lamborghini Revuelto', name: 'Lamborghini Revuelto', file: 'revuelto.glb.gz', flip: false, voice: 'v12', cyl: 12, loose: 0.88,
    mass: 1772, size: [2.28, 0.6, 4.95], inertia: [2942, 3367, 851], comHeight: 0.43, wheelbase: 2.9, frontWeight: 0.44,
    track: [1.80, 1.80], radius: [0.357, 0.384], travel: 0.085, antiRoll: [32402, 26327],
    freq: [2.6, 2.8], torque: [[1000, 637], [2850, 956], [5225, 1062], [8740, 816], [9500, 734]], idle: 900, redline: 9500, gears: [3.742, 3.142, 2.638, 2.215, 1.86, 1.561, 1.311, 1.101], reverse: 3.2, final: 3.5,
    drive: 'AWD', diffLock: 300, brakeTorque: 7974, brakeBias: 0.6, grip: [1.02, 1.09], steerLock: 0.56, dragK: 0.65, downforceK: [0.6, 0.9], vmax: 350 }
};
/* tyres by type: [front, rear grip], response (stiffness), how well they cope off tarmac */
const TYRES = {
  slick: [[1.42, 1.5], 13, 0.7], track: [[1.18, 1.26], 12, 0.8], road: [[1.08, 1.16], 11, 0.88],
  classic: [[0.98, 1.06], 9, 0.88], suv: [[1.0, 1.06], 9.5, 1.15], allTerrain: [[0.82, 0.86], 8, 1.3]
};
const FITTED = { slick: 'gt3r amggt3 bolide', track: 'gt3rs svj aventador laferrari huayra utopia', road: 'revuelto tourbillon divo veyron lykan taycan countach', classic: 'f40', suv: 'cayenne', allTerrain: 'raptor' };
for (const [type, ids] of Object.entries(FITTED)) for (const id of ids.split(' ')) {
  const [grip, stiffness, loose] = TYRES[type];
  if (CARS[id]) Object.assign(CARS[id], { grip, stiffness, loose, tyres: type });
}
/* steering wheel inside each model, measured: x from middle, y below roof, z from middle, radius (all as parts of car length) */
CARS.countach88 = { ...base, title: 'Lamborghini Countach 1988', name: 'Lamborghini Countach 1988', file: 'countach88.glb.gz', flip: false, voice: 'v12', cyl: 12, loose: 0.88,
  mass: 1488, size: [2.08, 0.6, 4.14], inertia: [2470, 2830, 715], comHeight: 0.43, wheelbase: 2.46, frontWeight: 0.42, track: [1.54, 1.53], radius: [0.288, 0.306],
  travel: 0.09, antiRoll: [27000, 22000], freq: [2.3, 2.5], torque: [[1000, 320], [2250, 450], [5200, 500], [6900, 455], [7500, 410]], idle: 900, redline: 7500,
  gears: [2.602, 1.951, 1.462, 1.096, 0.822], reverse: 3.2, final: 3.5, drive: 'RWD', diffLock: 250, brakeTorque: 6500, brakeBias: 0.6, grip: [0.98, 1.06], stiffness: 9, steerLock: 0.56, dragK: 0.493, downforceK: [0.3, 0.5], vmax: 295 };
const WHEELS = {"laferrari": [0.0694, -0.0918, 0.0758, 0.0362], "f40": [0.0727, -0.1099, 0.0725, 0.0382], "huayra": [0.0699, -0.1053, 0.1044, 0.0376], "utopia": [0.0711, -0.0946, 0.0919, 0.0349], "bolide": [0.088, -0.0993, 0.0693, 0.0328], "cayenne": [0.0808, -0.1139, 0.0642, 0.0368], "aventador": [0.0755, -0.0813, 0.0726, 0.0373], "svj": [0.0783, -0.0907, 0.0789, 0.0399], "veyron": [0.0933, -0.1155, 0.1736, 0.0489], "divo": [0.0909, -0.1151, 0.1643, 0.0465], "tourbillon": [0.0953, -0.1037, 0.1007, 0.0337], "revuelto": [0.0897, -0.098, 0.1027, 0.035], "gt3r": [0.0429, -0.1245, 0.0698, 0.0366], "amggt3": [0.0839, -0.198, -0.0078, 0.037], "countach88": [0.0818, -0.0975, 0.1058, 0.0401]};
for (const [id, sw] of Object.entries(WHEELS)) if (CARS[id]) CARS[id].sw = sw;
globalThis.frostCars = CARS;
/* AMG and GT3 R name their own steering parts; on the other three the others are measured below */
CARS.amggt3.namedWheel = CARS.gt3r.namedWheel = true;
/* steering wheels located from each model's own geometry: [side, height, forward, radius] as shares of car length */
CARS.veyron.sw = [0.0873, -0.0992, 0.1204, 0.0403];
CARS.divo.sw = [0.0843, -0.093, 0.1139, 0.0392];
CARS.tourbillon.sw = [0.0782, -0.0949, 0.1021, 0.0395];
CARS.tourbillon.fixedHub = true;                 // its centre instruments stay still
CARS.taycan.sw = [0.0735, -0.103, 0.0831, 0.0363];
let key = 'gt3rs';
try { if (CARS[localStorage.getItem('frostline.car')]) key = localStorage.getItem('frostline.car'); } catch (_) { }
export const carKey = key;
export const spec = CARS[key];
export function nextCar() {
  const keys = Object.keys(CARS);
  try { localStorage.setItem('frostline.car', keys[(keys.indexOf(key) + 1) % keys.length]); location.reload(); } catch (_) { }
}
