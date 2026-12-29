/* maps.js: each map is its own road layout plus a look. All layouts share the start straight. */
const START = [[0, -40], [0, 60], [0, 150]];
export const MAPS = {
  frost: { title: 'Frostline Mountains', weather: 'snow', sun: 0xe4ecff, sunPower: 2.8, hemi: [0xc4dcff, 0x6d7484, 0.7], mist: [110, 700], verge: [132, 136, 146], snow: [0.52, 0.74], trees: 650, houses: 14, rocks: 150, ice: 60,
    points: [...START, [40, 218], [120, 232], [190, 190], [180, 112], [112, 72], [128, 4], [192, -55], [160, -128], [65, -142], [12, -105]] },
  desert: { title: 'Desert Canyon', surface: 'Sand', pack: 'desert.bin', sky: 'desert-sky.exr', weather: 'dust', sun: 0xffdca8, sunPower: 3.5, hemi: [0xffe6c4, 0x8a5a36, 0.5], mist: [180, 950], verge: [150, 112, 76], ground: [196, 140, 88], fog: 0xd9b48f, tint: 0xc98a58, snow: null, trees: 0, houses: 0, rocks: 0, ice: 0,
    points: [...START, [30, 260], [110, 300], [230, 290], [300, 220], [310, 100], [280, 0], [300, -100], [250, -190], [140, -220], [50, -180], [8, -110]] },
  forest: { title: 'Green Forest', surface: 'Grass', pack: 'forest.bin', weather: 'mist', sun: 0xfff0c8, sunPower: 2.6, hemi: [0xbfdcc0, 0x3d4a2a, 0.75], mist: [45, 520], verge: [118, 100, 74], ground: [74, 108, 56], fog: 0xa9c0ad, tint: 0x6f8f66, snow: null, trees: 0, houses: 0, rocks: 0, ice: 0,
    points: [...START, [50, 200], [40, 260], [110, 290], [160, 230], [130, 160], [190, 120], [260, 170], [300, 90], [230, 40], [150, 60], [90, 10], [130, -60], [220, -50], [270, -110], [210, -180], [130, -140], [60, -200], [10, -130]] }
};
let key = 'frost';
try { if (MAPS[localStorage.getItem('frostline.map')]) key = localStorage.getItem('frostline.map'); } catch (_) { }
export const map = MAPS[key];
export const lapKey = 'frostline.bestLap' + (key === 'frost' ? '' : '.' + key);
