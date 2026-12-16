// Genererar iPhones startbilder (apple-touch-startup-image) med samma motiv som startskärmen.
// Kör: npm run splash
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = new URL('../public/splash/', import.meta.url);
mkdirSync(out, { recursive: true });

// [CSS-bredd, CSS-höjd, pixeltäthet] i stående läge.
export const DEVICES = [
  [440, 956, 3], // iPhone 16 Pro Max
  [402, 874, 3], // iPhone 16 Pro
  [430, 932, 3], // iPhone 15/14 Pro Max, 15/16 Plus
  [393, 852, 3], // iPhone 15/16, 15/14 Pro
  [428, 926, 3], // iPhone 14 Plus, 13/12 Pro Max
  [390, 844, 3], // iPhone 14, 13, 12
  [375, 812, 3], // iPhone 13 mini, 12 mini, 11 Pro, XS, X
  [414, 896, 3], // iPhone 11 Pro Max, XS Max
  [414, 896, 2], // iPhone 11, XR
  [414, 736, 3], // iPhone 8 Plus
  [375, 667, 2], // iPhone SE (2:a/3:e gen), 8
  [320, 568, 2], // iPhone SE (1:a gen)
];

const icon = readFileSync(new URL('../public/icons/icon.svg', import.meta.url), 'utf8')
  .replace(/^<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '');

function splashSvg(w, h) {
  const cx = w / 2;
  const cy = h * 0.44;
  const mark = 96;
  const titleSize = Math.min(40, Math.max(30, w * 0.09));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <radialGradient id="sbg" cx="50%" cy="38%" r="80%" fx="50%" fy="38%">
      <stop offset="0" stop-color="#2b3034"/>
      <stop offset="0.55" stop-color="#1a1d1f"/>
      <stop offset="1" stop-color="#121416"/>
    </radialGradient>
    <clipPath id="clip"><rect x="0" y="0" width="512" height="512" rx="112"/></clipPath>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#sbg)"/>
  <g transform="translate(${cx - mark / 2} ${cy - 172}) scale(${mark / 512})" clip-path="url(#clip)">${icon}</g>
  <text x="${cx}" y="${cy - 14}" text-anchor="middle" font-family="Inter, 'SF Pro Display', sans-serif" font-weight="700" font-size="${titleSize}" letter-spacing="-0.8" fill="#efe8dc">Purra &amp; Jojjes</text>
  <rect x="${cx - 22}" y="${cy + 6}" width="44" height="3" rx="1.5" fill="#6fbf8c"/>
  <text x="${cx + 2.4}" y="${cy + 42}" text-anchor="middle" font-family="Inter, sans-serif" font-weight="600" font-size="15" letter-spacing="4.8" fill="#efe8dc" fill-opacity="0.66">TIDSRAPPORTER</text>
</svg>`;
}

const links = [];
for (const [w, h, dpr] of DEVICES) {
  const name = `splash-${w * dpr}x${h * dpr}.png`;
  await sharp(Buffer.from(splashSvg(w, h)), { density: 72 * dpr })
    .resize(w * dpr, h * dpr)
    .png({ compressionLevel: 9 })
    .toFile(new URL(name, out).pathname);
  links.push(
    `<link rel="apple-touch-startup-image" href="splash/${name}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)" />`,
  );
}
console.log(links.join('\n'));
console.log(`${DEVICES.length} startbilder genererade i public/splash/. Länkarna ovan ska finnas i index.html.`);
