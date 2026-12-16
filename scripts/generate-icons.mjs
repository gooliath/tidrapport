// Genererar appikoner (PNG) från SVG-källan. Kör: npm run icons
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';

const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });

/** Motivet: urtavla med visare och en grön bock – arbetad tid, avklarad. */
function iconSvg({ rounded, scale = 1 }) {
  const s = scale;
  const c = 256;
  const t = (x) => c + (x - c) * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="200" y2="512">
      <stop offset="0" stop-color="#2d3236"/>
      <stop offset="1" stop-color="#171a1c"/>
    </linearGradient>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#79c795"/>
      <stop offset="1" stop-color="#4d9a6b"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="url(#bg)"/>
  <circle cx="${t(236)}" cy="${t(236)}" r="${134 * s}" fill="none" stroke="#efe8dc" stroke-width="${30 * s}"/>
  <path d="M${t(236)} ${t(160)}V${t(236)}l${52 * s} ${34 * s}" fill="none" stroke="#efe8dc" stroke-width="${28 * s}" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="${t(358)}" cy="${t(358)}" r="${92 * s}" fill="url(#bg)"/>
  <circle cx="${t(358)}" cy="${t(358)}" r="${74 * s}" fill="url(#g)"/>
  <path d="M${t(322)} ${t(360)}l${26 * s} ${26 * s}l${48 * s} ${-54 * s}" fill="none" stroke="#ffffff" stroke-width="${22 * s}" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}

const any = iconSvg({ rounded: false });
const maskable = iconSvg({ rounded: false, scale: 0.78 });
const favicon = iconSvg({ rounded: true });

const targets = [
  ['icon-192.png', any, 192],
  ['icon-512.png', any, 512],
  ['icon-maskable-512.png', maskable, 512],
  ['apple-touch-icon.png', any, 180],
  ['favicon-32.png', favicon, 32],
];
for (const [name, svg, size] of targets) {
  await sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toFile(new URL(name, out).pathname);
}
writeFileSync(new URL('favicon.svg', out), favicon);
writeFileSync(new URL('icon.svg', out), iconSvg({ rounded: true }));
console.log('Ikoner genererade i public/icons/');
