// Renders the Sentrics icon set from SVG (needs: npm i @resvg/resvg-js in a scratch folder). Usage: node render-icon.js <outDir> [preview]
const { Resvg } = require('@resvg/resvg-js');
const fs = require('fs');
const path = require('path');

const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });

const VOLT = '#D4F53C';
const SHELL = '#F2F3EE';
const BG_A = '#1C1F24';
const BG_B = '#08090B';

// Helmet in profile, facing right. Drawn on a 1024 grid, centred on (512,512).
// scale/offset let the same mark sit in the full icon or in the adaptive safe zone.
let clipN = 0;
function mark({ s = 1, dx = 0, dy = 0, shell = SHELL, visor = VOLT, cut = BG_B, mono = false }) {
  const id = `c${clipN++}`;
  // Centre of the drawn shape is ~(546,503); shift it onto the canvas centre.
  const t = `translate(${512 + dx} ${512 + dy}) scale(${s}) translate(-546 -503)`;
  // Full-face shell: tall dome at the back, chin bar at the front.
  const shellPath =
    'M 250 700 C 228 480 340 268 548 262 C 738 258 846 392 846 560 L 846 640 C 846 700 808 742 750 744 L 300 744 C 270 744 252 728 250 700 Z';
  // Visor band, clipped to the shell so its front edge follows the shell outline.
  const visorPath = 'M 470 474 C 470 448 490 428 516 428 L 900 428 L 900 560 L 516 560 C 490 560 470 540 470 514 Z';
  // Slightly larger band behind the visor: the dark gap that separates the parts at small sizes.
  const gapPath = 'M 446 474 C 446 432 478 406 516 406 L 900 406 L 900 582 L 516 582 C 478 582 446 556 446 514 Z';
  const gapFill = mono ? 'black' : cut;
  return `
  <defs><clipPath id="${id}"><path d="${shellPath}"/></clipPath></defs>
  <g transform="${t}">
    <path d="${shellPath}" fill="${shell}"/>
    <g clip-path="url(#${id})">
      <path d="${gapPath}" fill="${gapFill}"/>
      <path d="${visorPath}" fill="${visor}"/>
      <path d="M 300 676 L 720 676" stroke="${gapFill}" stroke-width="22" stroke-linecap="round"/>
    </g>
  </g>`;
}

const bg = `
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${BG_A}"/>
      <stop offset="1" stop-color="${BG_B}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.72" cy="0.47" r="0.5">
      <stop offset="0" stop-color="${VOLT}" stop-opacity="0.16"/>
      <stop offset="1" stop-color="${VOLT}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#g)"/>
  <rect width="1024" height="1024" fill="url(#glow)"/>`;

function svg(body, { transparent = false } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${transparent ? '' : bg}${body}</svg>`;
}

function png(name, markup, size = 1024) {
  const r = new Resvg(markup, { fitTo: { mode: 'width', value: size }, background: 'rgba(0,0,0,0)' });
  fs.writeFileSync(path.join(out, name), r.render().asPng());
}

// Full-bleed square icon (legacy launchers, Play Store, Expo).
png('icon.png', svg(mark({ s: 1.02 })));

// Adaptive icon: foreground on transparent, mark inside the central 66% safe zone.
// The cut colour matches the adaptive background so the gaps read correctly.
png('adaptive-icon.png', svg(mark({ s: 0.6, cut: '#111316' }), { transparent: true }));

// Android 13+ themed (monochrome) icon: white shape, gaps knocked out.
const monoBody = `
  <defs><mask id="m">
    <rect width="1024" height="1024" fill="black"/>
    ${mark({ s: 0.6, shell: 'white', visor: 'white', mono: true })}
  </mask></defs>
  <rect width="1024" height="1024" fill="white" mask="url(#m)"/>`;
png('adaptive-mono.png', svg(monoBody, { transparent: true }));

// Splash: mark only, on the splash background colour set in app.json.
png('splash-icon.png', svg(mark({ s: 0.9, cut: '#0C0D0F' }), { transparent: true }));

// Small favicon-size check.
if (process.argv[3] === 'preview') {
  png('preview-48.png', svg(mark({ s: 1.02 })), 48);
  png('preview-512.png', svg(mark({ s: 1.02 })), 512);
}
console.log('rendered to', out);
