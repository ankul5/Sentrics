// Draws perfboard-top.png and perfboard-bottom.png, and checks the plan against config.h.
//   node perfboard.js <outDir>     (needs @resvg/resvg-js)
const fs = require('fs'), path = require('path');
const ROWS = 'ABCDEFGHIJKLMNOP', COLS = 22, P = 54, MX = 110, MY = 190;
const pins = {}; // hole → net
const put = (hole, net) => { if (pins[hole]) throw Error(`${hole} used twice`); pins[hole] = net; };

// ---- Parts -------------------------------------------------------------------
const left = ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6'], right = ['5V', 'GND', '3V3', 'D10', 'D9', 'D8', 'D7'];
const NET = { D0: 'D0', D1: 'D1', D2: 'D2', D3: 'D3', D4: 'SDA', D5: 'SCL', GND: 'GND', '3V3': '3V3' };
left.forEach((p, i) => put(ROWS[i] + 14, NET[p] || 'x')); right.forEach((p, i) => put(ROWS[i] + 20, NET[p] || 'x'));
const mpu = ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'];
mpu.forEach((p, i) => put('O' + (14 + i), { VCC: '3V3', GND: 'GND', SCL: 'SCL', SDA: 'SDA', AD0: 'GND' }[p] || 'x'));
put('A12', 'D0'); put('A8', 'BAT+'); put('B12', 'D0'); put('B8', 'GND'); put('D12', 'D3'); put('D8', 'BASE');
put('F8', 'BUZ-'); put('F9', 'BASE'); put('F10', 'GND');
put('J11', 'BUZ-'); put('M11', '3V3');
put('B7', 'D2'); put('D2', 'GND'); put('B2', 'x'); put('D7', 'x');
put('J7', 'D1'); put('L2', 'GND'); put('J2', 'x'); put('L7', 'x');
put('H11', 'BAT+'); put('H12', 'BAT+'); put('H8', 'GND'); put('H9', 'GND');

// ---- Wires under the board, in soldering order ----------------------------------
const WIRES = [
  ['B20', 'O20'], ['O20', 'O15', -52], ['O15', 'L2'], ['L2', 'D2'], ['D2', 'B8'], ['B8', 'F10'], ['F10', 'H9'], ['H9', 'H8'], // GND
  ['C20', 'O14'], ['O14', 'M11'],                                          // 3V3
  ['B14', 'J7', 46], ['C14', 'B7'],                                            // buttons
  ['D14', 'D12'], ['D8', 'F9'], ['F8', 'J11'],                             // buzzer
  ['E14', 'O17'], ['F14', 'O16', -44],                                          // MPU6050
  ['A14', 'A12'], ['A12', 'B12'], ['A8', 'H11'], ['H11', 'H12'],           // battery level
];

// ---- Checks ----------------------------------------------------------------------
const group = {}; const find = (h) => (group[h] === undefined || group[h] === h ? h : find(group[h]));
for (const [a, b] of WIRES) {
  if (!pins[a] || pins[a] !== pins[b]) throw Error(`wire ${a}-${b} joins ${pins[a]} and ${pins[b]}`);
  if (find(a) === find(b)) throw Error(`wire ${a}-${b} is not needed`);
  group[find(a)] = find(b);
}
const nets = {}; for (const [h, n] of Object.entries(pins)) if (n !== 'x') (nets[n] ??= new Set()).add(find(h));
for (const [n, g] of Object.entries(nets)) if (g.size !== 1) throw Error(`${n} is in ${g.size} pieces`);
const cfg = fs.readFileSync(path.join(__dirname, '../Sentrics_Helmet/config.h'), 'utf8');
for (const [name, pin] of Object.entries({ BATTERY: 'D0', BTN_SOS: 'D1', BTN_CANCEL: 'D2', BUZZER: 'D3', SDA: 'D4', SCL: 'D5' }))
  if (!new RegExp(`#define PIN_${name}\\s+${pin}\\b`).test(cfg)) throw Error(`config.h: PIN_${name} is not ${pin}`);
const hx = (c) => c - 1, mm = 1 / 2.54; // bodies in hole units: [x0, y0, x1, y1]
const BODY = {
  XIAO: [16 - 8.9 * mm, 3 - 10.5 * mm, 16 + 8.9 * mm, 3 + 10.5 * mm], MPU6050: [16.5 - 10.2 * mm, 14 - 14.3 * mm, 16.5 + 10.2 * mm, 14 + 1.5 * mm],
  CANCEL: [3.5 - 6 * mm, 2 - 6 * mm, 3.5 + 6 * mm, 2 + 6 * mm], SOS: [3.5 - 6 * mm, 10 - 6 * mm, 3.5 + 6 * mm, 10 + 6 * mm],
  BUZZER: [10 - 6 * mm, 10.5 - 6 * mm, 10 + 6 * mm, 10.5 + 6 * mm], R1: [8, -.45, 10, .45], R2: [8, .55, 10, 1.45], R3: [8, 2.55, 10, 3.45], Q1: [6.6, 4.3, 9.4, 5.4],
};
const names = Object.keys(BODY);
names.forEach((a, i) => names.slice(i + 1).forEach((b) => { const p = BODY[a], q = BODY[b]; if (p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3]) throw Error(`${a} touches ${b}`); }));

// ---- Drawing ------------------------------------------------------------------------
const COLOR = { GND: '#111417', '3V3': '#e5342a', D0: '#f08a00', 'BAT+': '#f08a00', D1: '#c2185b', D2: '#6d4c41', D3: '#7e3ff2', BASE: '#7e3ff2', 'BUZ-': '#7e3ff2', SDA: '#1668dc', SCL: '#0a9fb5' };
const W = MX * 2 + P * (COLS - 1), H = MY + P * 15 + 150;
function draw(bottom) {
  let s = ''; const X = (c) => MX + P * (bottom ? COLS - 1 - c : c), Y = (r) => MY + P * r;
  const at = (h) => [X(+h.slice(1) - 1), Y(ROWS.indexOf(h[0]))];
  const t = (x, y, v, size = 20, fill = '#1b1f24', w = 600, a = 'middle') => (s += `<text x="${x}" y="${y}" font-family="Segoe UI, Arial" font-size="${size}" font-weight="${w}" fill="${fill}" text-anchor="${a}">${v}</text>`);
  const body = (k, fill, op = 1) => { const b = BODY[k], x0 = Math.min(X(b[0]), X(b[2])); s += `<rect x="${x0}" y="${Y(b[1])}" width="${(b[2] - b[0]) * P}" height="${(b[3] - b[1]) * P}" rx="10" fill="${fill}" opacity="${op}"/>`; };
  s += `<rect x="${MX - 42}" y="${MY - 42}" width="${P * 21 + 84}" height="${P * 15 + 84}" rx="12" fill="#e9dcc0" stroke="#b9a679" stroke-width="3"/>`;
  for (let c = 0; c < COLS; c++) { t(X(c), MY - 54, c + 1, 18, '#5b6068'); for (let r = 0; r < 16; r++) s += `<circle cx="${X(c)}" cy="${Y(r)}" r="8" fill="#fff" stroke="#c98f3c" stroke-width="4"/>`; }
  for (let r = 0; r < 16; r++) { t(MX - 66, Y(r) + 7, ROWS[r], 20, '#5b6068'); t(MX + P * 21 + 66, Y(r) + 7, ROWS[r], 20, '#5b6068'); }
  t(MX - 42, 50, bottom ? 'UNDERSIDE: the wires' : 'TOP: where the parts go', 34, '#1b1f24', 700, 'start');
  t(MX - 42, 84, bottom ? 'You flipped the board left to right, so column 1 is now on the RIGHT. Use covered wire: crossing wires must not touch.' : 'USB-C points up, over the edge. Look at the hole letters and numbers.', 20, '#5b6068', 400, 'start');
  if (!bottom) {
    const u = X(16); s += `<rect x="${u - 4.5 * mm * P}" y="${Y(3 - 12 * mm)}" width="${9 * mm * P}" height="${7.3 * mm * P}" rx="8" fill="#9aa4b0"/>`;
    body('XIAO', '#22384f', .93); s += `<rect x="${u - 4.5 * mm * P}" y="${Y(3 - 12 * mm)}" width="${9 * mm * P}" height="${7.3 * mm * P}" rx="8" fill="#9aa4b0"/>`; t(u, Y(3 - 12 * mm) + 70, 'USB-C', 20);
    t(u, Y(4), 'XIAO', 30, '#fff', 700); t(u, Y(4) + 30, 'ESP32S3', 22, '#fff');
    body('MPU6050', '#1f4fa3', .93); t(X(16.5), Y(10.6), 'MPU6050', 28, '#fff', 700); t(X(16.5), Y(11.3), 'chip side up', 18, '#fff', 400);
    for (const [k, c, l] of [['CANCEL', '#15181b', 'CANCEL'], ['SOS', '#c62828', 'SOS']]) { body(k, c, .93); const b = BODY[k]; s += `<circle cx="${X(3.5)}" cy="${Y((b[1] + b[3]) / 2)}" r="${3.5 * mm * P}" fill="#fff" opacity=".16"/>`; t(X(3.5), Y((b[1] + b[3]) / 2) + 9, l, 26, '#fff', 700); }
    s += `<circle cx="${X(10)}" cy="${Y(10.5)}" r="${6 * mm * P}" fill="#2b2f34" opacity=".95"/>`; t(X(10) - 36, Y(10.5) + 8, 'BUZZER', 21, '#fff', 700);
    for (const [k, l] of [['R1', '100 kΩ'], ['R2', '100 kΩ'], ['R3', '1 kΩ']]) { const b = BODY[k], y = Y((b[1] + b[3]) / 2); s += `<line x1="${X(7)}" y1="${y}" x2="${X(11)}" y2="${y}" stroke="#888" stroke-width="5"/><rect x="${X(b[0])}" y="${y - 17}" width="${2 * P}" height="34" rx="15" fill="#4f9fb8"/>`; t(X(9), y + 7, l, 20, '#fff', 700); }
    s += `<path d="M${X(6.55)} ${Y(4.72)} H${X(9.45)} V${Y(5.1)} Q${X(9.3)} ${Y(5.75)} ${X(8)} ${Y(5.75)} Q${X(6.7)} ${Y(5.75)} ${X(6.55)} ${Y(5.1)} Z" fill="#2b2f34" opacity=".95"/>`; t(X(8), Y(4.72) - 8, 'flat side', 16, '#1b1f24');
    const dot = (h, l, dx, dy, fill = '#fff', a = 'middle', size = 17) => { const [x, y] = at(h); s += `<circle cx="${x}" cy="${y}" r="9" fill="${pins[h] === 'x' ? '#b8bec6' : COLOR[pins[h]]}" stroke="#fff" stroke-width="2.5"/>`; if (l) t(x + dx, y + dy, l, size, fill, 700, a); };
    left.forEach((p, i) => dot(ROWS[i] + 14, p, 18, 6, '#fff', 'start')); right.forEach((p, i) => dot(ROWS[i] + 20, p, -18, 6, '#fff', 'end'));
    mpu.forEach((p, i) => dot('O' + (14 + i), p, 0, -20, '#fff', 'middle', 15));
    [['F8', 'C'], ['F9', 'B'], ['F10', 'E']].forEach(([h, l]) => dot(h, l, 0, 36, '#fff')); dot('J11', '−', 24, 8, '#fff', 'middle', 26); dot('M11', '+', 24, 8, '#fff', 'middle', 26);
    ['A8', 'A12', 'B8', 'B12', 'D8', 'D12', 'B7', 'D2', 'J7', 'L2', 'B2', 'D7', 'J2', 'L7'].forEach((h) => dot(h));
    dot('H11'); dot('H12'); dot('H8'); dot('H9'); t(X(10.5), Y(7) + 34, 'BATTERY +', 16, '#a85f00', 700); t(X(7.5), Y(7) + 34, 'BATTERY −', 16, '#1b1f24', 700);
    t(MX - 42, H - 50, 'Coloured dot = gets a wire underneath. Grey dot = nothing to connect.', 20, '#5b6068', 400, 'start');
  } else {
    WIRES.forEach(([a, b, bend], i) => { const [x1, y1] = at(a), [x2, y2] = at(b), d = Math.hypot(x2 - x1, y2 - y1) || 1, k = bend ? bend : d > 300 ? 34 * (i % 2 ? 1 : -1) : 0, cx = (x1 + x2) / 2 - (y2 - y1) / d * k * 2, cy = (y1 + y2) / 2 + (x2 - x1) / d * k * 2;
      const c = COLOR[pins[a]]; s += `<path d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/><path d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/>`; });
    for (const [h, n] of Object.entries(pins)) { const [x, y] = at(h); s += `<circle cx="${x}" cy="${y}" r="10" fill="${n === 'x' ? '#b8bec6' : COLOR[n]}" stroke="#fff" stroke-width="3"/>`; }
    WIRES.forEach(([a, b, bend], i) => { const [x1, y1] = at(a), [x2, y2] = at(b), d = Math.hypot(x2 - x1, y2 - y1), k = bend ? bend : d > 300 ? 34 * (i % 2 ? 1 : -1) : 0, x = (x1 + x2) / 2 - (y2 - y1) / d * k, y = (y1 + y2) / 2 + (x2 - x1) / d * k;
      s += `<circle cx="${x}" cy="${y}" r="15" fill="#fff" stroke="${COLOR[pins[a]]}" stroke-width="3"/>`; t(x, y + 6, i + 1, 17, '#1b1f24', 700); });
    let x = MX - 42; for (const [n, c] of [['GND', COLOR.GND], ['3V3', COLOR['3V3']], ['SOS', COLOR.D1], ['Cancel', COLOR.D2], ['Buzzer', COLOR.D3], ['SDA', COLOR.SDA], ['SCL', COLOR.SCL], ['Battery', COLOR.D0]]) { s += `<rect x="${x}" y="${H - 66}" width="26" height="12" rx="6" fill="${c}"/>`; t(x + 36, H - 53, n, 20, '#1b1f24', 600, 'start'); x += 62 + n.length * 12 + 18; }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#fff"/>${s}</svg>`;
}
const { Resvg } = require('@resvg/resvg-js'); const out = process.argv[2] || '.';
for (const [n, b] of [['perfboard-top', false], ['perfboard-bottom', true]]) fs.writeFileSync(path.join(out, n + '.png'), new Resvg(draw(b), { font: { loadSystemFonts: true, defaultFontFamily: 'Segoe UI' } }).render().asPng());
console.log('plan OK:', Object.keys(nets).map((n) => `${n}(${Object.values(pins).filter((x) => x === n).length})`).join(' ')); WIRES.forEach(([a, b], i) => console.log(i + 1, a, b, pins[a]));
