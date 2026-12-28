/* speedo.js: the instrument cluster. Draws only real values handed to it, and only when they change. */
const SIZE = 300, C = SIZE / 2, START = Math.PI * 0.75, SWEEP = Math.PI * 1.5, MAX = 10000;
const FONT = '"Barlow Condensed","Roboto Condensed","Arial Narrow",sans-serif';

export function createSpeedo(canvas, redline) {
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = canvas.height = SIZE * scale;
  const g = canvas.getContext('2d');
  const at = rpm => START + SWEEP * Math.max(0, Math.min(1, rpm / MAX));
  const arc = (r, from, to, width, colour, glow = 0) => {
    g.beginPath(); g.arc(C, C, r, from, to); g.lineWidth = width; g.strokeStyle = colour;
    g.shadowColor = colour; g.shadowBlur = glow; g.stroke(); g.shadowBlur = 0;
  };
  const text = (value, x, y, size, colour, weight = 700, italic = '') => {
    g.fillStyle = colour; g.font = `${italic} ${weight} ${size}px ${FONT}`; g.fillText(value, x, y);
  };

  /* the parts that never change are drawn once */
  const face = document.createElement('canvas'); face.width = face.height = canvas.width;
  const f = face.getContext('2d'); f.scale(scale, scale); f.textAlign = 'center'; f.textBaseline = 'middle';
  f.beginPath(); f.arc(C, C, 140, START, START + SWEEP); f.lineWidth = 2; f.strokeStyle = '#ffffff40'; f.stroke();
  f.beginPath(); f.arc(C, C, 122, START, START + SWEEP); f.lineWidth = 16; f.strokeStyle = '#ffffff1c'; f.stroke();
  f.beginPath(); f.arc(C, C, 135, at(redline), START + SWEEP); f.lineWidth = 6; f.strokeStyle = '#ff2d2d'; f.stroke();
  for (let rpm = 0; rpm <= MAX; rpm += 500) {
    const a = at(rpm), major = rpm % 1000 === 0, c = Math.cos(a), s = Math.sin(a), inner = major ? 101 : 107;
    f.beginPath(); f.moveTo(C + c * 112, C + s * 112); f.lineTo(C + c * inner, C + s * inner);
    f.lineWidth = major ? 3 : 1.5; f.strokeStyle = rpm >= redline ? '#ff5050' : '#ffffffb0'; f.stroke();
    if (major) { f.fillStyle = rpm >= redline ? '#ff6b5a' : '#dbe6f5'; f.font = `600 24px ${FONT}`; f.fillText(rpm / 1000, C + c * 82, C + s * 82); }
  }

  let shown = 0, last = '';
  return {
    update(speed, rpm, gear, dt) {
      shown += (rpm - shown) * (1 - Math.exp(-dt * 22));
      const kmh = Math.round(Math.abs(speed) * 3.6), key = `${kmh} ${Math.round(shown / 40)} ${gear}`;
      if (key === last) return;
      last = key;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(face, 0, 0);
      g.setTransform(scale, 0, 0, scale, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle';
      const hot = shown > redline - 600, colour = gear < 0 ? '#ffb020' : hot ? '#ff3b30' : '#46d4ff';
      const tip = at(shown);
      arc(122, START, tip, 16, colour, 16);
      g.beginPath(); g.moveTo(C + Math.cos(tip) * 96, C + Math.sin(tip) * 96); g.lineTo(C + Math.cos(tip) * 136, C + Math.sin(tip) * 136);
      g.lineWidth = 5; g.strokeStyle = '#ffffff'; g.shadowColor = colour; g.shadowBlur = 14; g.stroke(); g.shadowBlur = 0;
      text(kmh, C, C - 6, 78, '#ffffff', 700, 'italic');
      text('KM/H', C, C + 38, 19, '#a9bad2', 600);
      g.beginPath(); g.roundRect ? g.roundRect(C - 30, C + 60, 60, 60, 14) : g.rect(C - 30, C + 60, 60, 60);
      g.fillStyle = gear < 0 ? '#ffb020' : '#ffffff1f'; g.fill();
      g.lineWidth = 2; g.strokeStyle = colour; g.stroke();
      text(gear < 0 ? 'R' : gear || 'N', C, C + 92, 48, gear < 0 ? '#151008' : '#ffffff');
    }
  };
}
