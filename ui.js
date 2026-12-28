import * as THREE from 'three';

const $ = id => document.getElementById(id);
const say = (text, secs = 4) => { $('msg').textContent = text; clearTimeout(say.t); if (secs) say.t = setTimeout(() => $('msg').textContent = '', secs * 1000); };

/* Before a model is loaded the car is drawn as a wire test rig, so nobody mistakes it for a car. */
function drawCluster(g, kmh, rpm, gear, redline) {
  const START = Math.PI * 0.75, SWEEP = Math.PI * 1.5;
  g.clearRect(0, 0, 1024, 480);
  g.fillStyle = '#05070b'; g.beginPath(); g.roundRect(0, 0, 1024, 480, 120); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const dial = (cx, value, max, step, label, unit, big, red) => {
    const angle = v => START + SWEEP * Math.min(1, Math.max(0, v / max));
    g.lineWidth = 10; g.strokeStyle = '#7d8798';
    g.beginPath(); g.arc(cx, 240, 222, START, START + SWEEP); g.stroke();
    if (red) { g.strokeStyle = '#ff3b1f'; g.lineWidth = 22; g.beginPath(); g.arc(cx, 240, 212, angle(red), START + SWEEP); g.stroke(); }
    g.font = '700 38px "Arial Narrow", Arial, sans-serif';
    for (let v = 0; v <= max; v += step / 2) {
      const a = angle(v), major = v % step === 0, c = Math.cos(a), n = Math.sin(a);
      g.strokeStyle = '#eef3ff'; g.lineWidth = major ? 9 : 4;
      g.beginPath(); g.moveTo(cx + c * 214, 240 + n * 214); g.lineTo(cx + c * (major ? 188 : 200), 240 + n * (major ? 188 : 200)); g.stroke();
      if (major) { g.fillStyle = '#eef3ff'; g.fillText(label(v), cx + c * 154, 240 + n * 154); }
    }
    const a = angle(value);
    g.strokeStyle = '#ff5a2c'; g.lineWidth = 13; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx + Math.cos(a) * 64, 240 + Math.sin(a) * 64); g.lineTo(cx + Math.cos(a) * 196, 240 + Math.sin(a) * 196); g.stroke(); g.lineCap = 'butt';
    g.fillStyle = '#fff'; g.font = '700 92px "Arial Narrow", Arial, sans-serif'; g.fillText(big, cx, 368);
    g.fillStyle = '#8fa3c4'; g.font = '600 32px Arial, sans-serif'; g.fillText(unit, cx, 432);
  };
  dial(252, kmh, 320, 40, v => String(v), 'km/h', String(Math.round(kmh)));
  dial(772, rpm, 10000, 1000, v => String(v / 1000), 'x1000 rpm', gear < 0 ? 'R' : gear === 0 ? 'N' : String(gear), redline);
}

function createCluster() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 480;
  const g = canvas.getContext('2d'), map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.1406),
    new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, fog: false }));
  mesh.rotation.y = Math.PI;                                  // faces the driver
  let shown = '';
  return {
    mesh,
    update(speed, rpm, gear, redline) {
      const kmh = Math.abs(speed) * 3.6, key = `${Math.round(kmh)} ${Math.round(rpm / 50)} ${gear}`;
      if (key === shown) return;
      shown = key; drawCluster(g, kmh, rpm, gear, redline); map.needsUpdate = true;
    }
  };
}


export { $, say, drawCluster, createCluster };
