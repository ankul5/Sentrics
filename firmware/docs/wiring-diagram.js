// Draws firmware/docs/wiring.png (and .svg). Needs @resvg/resvg-js:
//   node wiring-diagram.js <outDir>
const fs = require('fs');
const path = require('path');

const W = 1600, H = 1080;
const C = {
  bg: '#0f1114', card: '#191c21', line: '#2c3138', text: '#eef0ec', dim: '#9aa1aa',
  red: '#ff4438', black: '#5b6068', yellow: '#f4c430', blue: '#3b82f6', green: '#34c759',
  orange: '#ff9f0a', purple: '#b07cff', white: '#e8e8e8', cyan: '#2ec4d6', volt: '#d4f53c',
};

let svg = '';
const t = (x, y, s, { size = 20, fill = C.text, anchor = 'start', weight = 400, family = 'Segoe UI, Arial' } = {}) =>
  (svg += `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${s}</text>`);
const rect = (x, y, w, h, { fill = C.card, stroke = C.line, r = 14, sw = 2 } = {}) =>
  (svg += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
const wire = (pts, color, sw = 5) =>
  (svg += `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`);
const dot = (x, y, color) => (svg += `<circle cx="${x}" cy="${y}" r="7" fill="${color}" stroke="${C.bg}" stroke-width="2"/>`);

// ---- XIAO ESP32S3 (USB-C at the top, parts facing you) --------------------
const bx = 640, by = 250, bw = 320, bh = 560;
rect(bx, by, bw, bh, { fill: '#1d2a3a', stroke: '#4a6a90', r: 22, sw: 3 });
rect(bx + 110, by - 34, 100, 50, { fill: '#9aa4b0', stroke: '#6b7480', r: 10 });
t(bx + 160, by - 4, 'USB-C', { size: 16, anchor: 'middle', fill: '#1b1f24', weight: 700 });
t(bx + bw / 2, by + 505, 'XIAO ESP32S3', { size: 30, anchor: 'middle', weight: 700 });
t(bx + bw / 2, by + 535, 'plain, not Sense · parts facing you', { size: 15, anchor: 'middle', fill: C.dim });
t(bx + bw / 2, by + bh + 34, 'BAT+ / BAT− solder pads are on the back', { size: 16, anchor: 'middle', fill: C.orange });

const leftPins = ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6'];
const rightPins = ['5V', 'GND', '3V3', 'D10', 'D9', 'D8', 'D7'];
const pinY = (i) => by + 55 + i * 66;
const L = {}, R = {};
leftPins.forEach((p, i) => {
  const y = pinY(i);
  svg += `<circle cx="${bx}" cy="${y}" r="11" fill="#c9a227" stroke="#7a5f10" stroke-width="2"/>`;
  t(bx + 22, y + 7, p, { size: 21, weight: 700 });
  L[p] = [bx, y];
});
rightPins.forEach((p, i) => {
  const y = pinY(i);
  svg += `<circle cx="${bx + bw}" cy="${y}" r="11" fill="#c9a227" stroke="#7a5f10" stroke-width="2"/>`;
  t(bx + bw - 22, y + 7, p, { size: 21, weight: 700, anchor: 'end' });
  R[p] = [bx + bw, y];
});
const gpio = { D0: 'GPIO1', D1: 'GPIO2', D2: 'GPIO3', D3: 'GPIO4', D4: 'GPIO5 SDA', D5: 'GPIO6 SCL', D6: 'GPIO43', D7: 'GPIO44', D8: 'GPIO7', D9: 'GPIO8', D10: 'GPIO9' };
leftPins.forEach((p) => t(bx + 70, L[p][1] + 6, gpio[p], { size: 13, fill: C.dim }));
['D10', 'D9', 'D8', 'D7'].forEach((p) => t(bx + bw - 70, R[p][1] + 6, gpio[p], { size: 13, fill: C.dim, anchor: 'end' }));

// ---- Power rails (right side) ----------------------------------------------
wire([R['GND'], [1000, R['GND'][1]]], C.black);
t(1010, R['GND'][1] + 6, 'GND rail', { size: 16, fill: C.dim, weight: 600 });
wire([R['3V3'], [1000, R['3V3'][1]]], C.red);
t(1010, R['3V3'][1] + 6, '3V3 rail', { size: 16, fill: C.red, weight: 600 });
t(bx + bw - 22, R['5V'][1] + 30, 'leave 5V empty', { size: 13, fill: C.dim, anchor: 'end' });

// ---- Left side parts --------------------------------------------------------
function part(x, y, w, h, title, lines, accent) {
  rect(x, y, w, h, { stroke: accent });
  t(x + 18, y + 32, title, { size: 21, weight: 700, fill: accent });
  lines.forEach((l, i) => t(x + 18, y + 60 + i * 24, l, { size: 15, fill: C.dim }));
}

// Battery divider → D0
part(60, 70, 420, 150, 'Battery sense', ['BAT+ → 100 kΩ → middle → 100 kΩ → GND', 'middle point → D0', 'BAT+ = after the slide switch'], C.orange);
wire([[480, 160], [610, 160], [610, L.D0[1]], L.D0], C.orange);

// Buttons
part(60, 250, 420, 120, 'SOS button (red)', ['one leg → D1, diagonal leg → GND', 'hold 1.5 s = SOS'], C.red);
wire([[480, 300], [560, 300], [560, L.D1[1]], L.D1], C.red);
part(60, 385, 420, 120, 'Cancel button (black)', ['one leg → D2, diagonal leg → GND', 'press = cancel · double = Sentrics'], C.white);
wire([[480, L.D2[1]], L.D2], C.white);

// Buzzer
part(60, 540, 420, 150, 'Buzzer (active) + NPN', ['D3 → 1 kΩ → B (base)', 'buzzer + → 3V3 · buzzer − → C', 'E (emitter) → GND'], C.purple);
wire([[480, 600], [545, 600], [545, L.D3[1]], L.D3], C.purple);

// MPU6050
part(60, 715, 420, 160, 'MPU6050 (GY-521)', ['VCC → 3V3 · GND → GND', 'SDA → D4 · SCL → D5', 'AD0 → GND · INT → D7 (optional)'], C.blue);
wire([[480, 780], [565, 780], [565, L.D4[1]], L.D4], C.blue);
wire([[480, 805], [585, 805], [585, L.D5[1]], L.D5], C.cyan);

// DS18B20
part(60, 900, 420, 150, 'DS18B20 temperature', ['VDD → 3V3 · GND → GND', 'DQ → D6', '4.7 kΩ between DQ and 3V3'], C.yellow);
wire([[480, 960], [610, 960], [610, L.D6[1]], L.D6], C.yellow);

// ---- Right side parts -------------------------------------------------------
part(1120, 70, 420, 170, 'LiPo 3.7 V 500 mAh', ['with protection board', 'red → slide switch → BAT+ pad', 'black → BAT− pad', 'charges from USB-C when switch is ON'], C.orange);
part(1120, 470, 420, 200, 'INMP441 microphone', ['SD → D10', 'WS → D9', 'SCK → D8', 'VDD → 3V3 · GND → GND', 'L/R → GND (left channel)'], C.green);
wire([R.D10, [1060, R.D10[1]], [1060, 525], [1120, 525]], '#1f9d55');
wire([R.D9, [1120, R.D9[1]]], '#7fe0a0');
wire([R.D8, [1060, R.D8[1]], [1060, 610], [1120, 610]], C.green);
part(1120, 700, 420, 110, 'D7 (optional)', ['MPU6050 INT for wake-on-motion', 'not needed for v1'], C.dim);
wire([R.D7, [1090, R.D7[1]], [1090, 755], [1120, 755]], C.dim, 3);
part(1120, 840, 420, 200, 'Shared rails', ['Every 3V3 above → 3V3 rail (red)', 'Every GND above → GND rail', 'Do NOT use 5V: it is USB-only', 'and is off on battery'], C.volt);

// Title
t(60, 46, 'SENTRICS HELMET — wiring', { size: 30, weight: 700 });
t(W - 60, 46, 'firmware v1.0 · pins match config.h', { size: 17, fill: C.dim, anchor: 'end' });

const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="${C.bg}"/>${svg}</svg>`;
const out = process.argv[2] || '.';
fs.writeFileSync(path.join(out, 'wiring.svg'), doc);
const { Resvg } = require('@resvg/resvg-js');
fs.writeFileSync(path.join(out, 'wiring.png'), new Resvg(doc, { font: { loadSystemFonts: true, defaultFontFamily: 'Segoe UI' } }).render().asPng());
console.log('wrote wiring.svg and wiring.png');
