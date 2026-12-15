import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const CONFIG_PATH = resolve(__dirname, 'config.json');
const DATA_PATH = resolve(__dirname, 'data', 'github.json');
const CARDS_DIR = resolve(__dirname, 'cards');
const README_PATH = resolve(ROOT_DIR, 'README.md');
const PREVIEW_PATH = resolve(__dirname, 'preview.html');

const FONT_400_PATH = resolve(
  ROOT_DIR,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'
);
const FONT_700_PATH = resolve(
  ROOT_DIR,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2'
);

// 5x7 bitmap pixel font for header name
const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '_': ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000']
};

const ICON_BY_SLUG = new Map();
for (const value of Object.values(simpleIcons)) {
  if (value && typeof value === 'object' && value.slug && value.path) {
    ICON_BY_SLUG.set(value.slug, value);
  }
}

const FALLBACK_LINE_ICONS = {
  sparkles:
    'M12 2l2.2 6.2L20.5 10l-6.3 1.8L12 18l-2.2-6.2L3.5 10l6.3-1.8L12 2zm7 13l1 2.8 2.8 1-2.8 1L19 22l-1-2.2-2.8-1 2.8-1L19 15z',
  mail:
    'M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm0 2v.4l9 5.6 9-5.6V7H3zm18 10V9.7l-8.5 5.3a1 1 0 0 1-1 0L3 9.7V17h18z',
  linkedin:
    'M4 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM2.5 9h3v12h-3V9zm6 0h2.9v1.7h.1c.4-.8 1.5-1.9 3.3-1.9 3.5 0 4.2 2.3 4.2 5.3V21h-3v-6c0-1.4 0-3.2-2-3.2s-2.3 1.5-2.3 3.1V21h-3V9z',
  code:
    'M8.7 16.3L4.4 12l4.3-4.3L7.3 6.3 1.6 12l5.7 5.7 1.4-1.4zm6.6 0l4.3-4.3-4.3-4.3 1.4-1.4 5.7 5.7-5.7 5.7-1.4-1.4z'
};

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function shortHash(text) {
  return createHash('sha1').update(String(text)).digest('hex').slice(0, 7);
}

function seededRand(seed) {
  let x = (seed >>> 0) || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

function hexLuminance(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function getIconSvg(slug, size, color, mode) {
  const si = ICON_BY_SLUG.get(slug);
  if (si) {
    let hex = `#${si.hex}`;
    const lum = hexLuminance(hex);
    if (mode === 'dark' && lum < 0.14) hex = '#FBF3EC';
    if (mode === 'light' && lum > 0.85) hex = '#1E0B0C';
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${hex}"><path d="${si.path}"/></svg>`;
  }
  const fallbackPath = FALLBACK_LINE_ICONS[slug] ?? FALLBACK_LINE_ICONS.code;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${color}"><path d="${fallbackPath}"/></svg>`;
}

function formatNumber(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

function formatShortDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  });
}

function wrapLines(text, maxChars, maxLines = 2) {
  const words = String(text ?? '').trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else if (lines.length < maxLines - 1) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = current.length + 1 <= maxChars ? `${current}…` : `${current.slice(0, maxChars - 1)}…`;
      break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function collectCharsFromSvg(svgContent) {
  const chars = new Set([...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz .,:-_/>()[]+%&@#!?']);
  const stripped = svgContent
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
  for (const ch of stripped) {
    chars.add(ch);
  }
  return [...chars].join('');
}

async function createFontCss(textChars, font400Buf, font700Buf) {
  const [sub400, sub700] = await Promise.all([
    subsetFont(font400Buf, textChars, { targetFormat: 'woff2' }),
    subsetFont(font700Buf, textChars, { targetFormat: 'woff2' })
  ]);
  const b400 = Buffer.from(sub400).toString('base64');
  const b700 = Buffer.from(sub700).toString('base64');
  return `
    @font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 400;
      src: url(data:font/woff2;base64,${b400}) format('woff2');
    }
    @font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 700;
      src: url(data:font/woff2;base64,${b700}) format('woff2');
    }
  `;
}

async function wrapSvg({ width, height, mode, theme, extraCss = '', defs = '', body }, font400Buf, font700Buf) {
  const t = theme[mode];
  const chars = collectCharsFromSvg(body);
  const fontCss = await createFontCss(chars, font400Buf, font700Buf);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
  <defs>
    ${defs}
    <style>
      ${fontCss}
      text {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }
      .card-bg { fill: ${t.card}; stroke: ${t.border}; stroke-width: 1.5; }
      .txt { fill: ${t.text}; }
      .muted { fill: ${t.muted}; }
      .accent { fill: ${t.squares[3]}; }
      .sq-pop {
        opacity: 1;
        transform: scale(1);
        transform-box: fill-box;
        transform-origin: center;
        animation: sqPop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
      }
      @keyframes sqPop {
        0% { opacity: 0; transform: scale(0.25); }
        6% { opacity: 1; transform: scale(1); }
        76% { opacity: 1; transform: scale(1); }
        86% { opacity: 0; transform: scale(0.25); }
        100% { opacity: 0; transform: scale(0.25); }
      }
      .fade-step {
        opacity: 1;
        animation: fadeStep 12s ease-out infinite both;
      }
      @keyframes fadeStep {
        0% { opacity: 0; transform: translateY(6px); }
        6% { opacity: 1; transform: translateY(0); }
        76% { opacity: 1; transform: translateY(0); }
        86% { opacity: 0; transform: translateY(-4px); }
        100% { opacity: 0; transform: translateY(-4px); }
      }
      ${extraCss}
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation: none !important;
          transition: none !important;
        }
        .sq-pop, .fade-step, .line-draw, .drop-block, .streak-hi, .sheen-bar {
          opacity: 1 !important;
          transform: none !important;
          stroke-dashoffset: 0 !important;
        }
        .sheen-bar { opacity: 0 !important; }
      }
    </style>
  </defs>
  <rect class="card-bg" x="1" y="1" width="${width - 2}" height="${height - 2}" rx="16"/>
  ${body}
</svg>`;
}

function cardTitleHeader(title, cmd, t, width, sampleBadge = false) {
  const badge = sampleBadge
    ? `<g transform="translate(${width - 134}, 22)">
        <rect width="102" height="24" rx="6" fill="${t.squares[0]}" stroke="${t.border}" stroke-width="1"/>
        <text x="51" y="16" text-anchor="middle" font-size="11" font-weight="700" class="muted">Sample data</text>
      </g>`
    : '';
  return `
    <rect x="30" y="29" width="10" height="10" rx="2.5" fill="${t.squares[3]}"/>
    <text x="50" y="39" font-size="16" font-weight="700" class="txt">${esc(title)}</text>
    <text x="${50 + title.length * 10 + 18}" y="39" font-size="14" class="muted">${esc(cmd)}</text>
    ${badge}
  `;
}

async function sampleAvatarGrid(config) {
  const avatarPath = resolve(ROOT_DIR, config.header.avatar);
  const image = sharp(avatarPath);
  const meta = await image.metadata();
  const w = meta.width ?? 400;
  const h = meta.height ?? 400;

  const cropCfg = config.header.avatarCrop ?? {};
  const scale = Math.max(0.35, Math.min(1.0, cropCfg.scale ?? 1.0));
  const size = Math.round(Math.min(w, h) * scale);
  const left = Math.max(0, Math.min(w - size, Math.round((w - size) / 2 + (cropCfg.offsetX ?? 0) * w)));
  const top = Math.max(0, Math.min(h - size, Math.round((h - size) / 2 + (cropCfg.offsetY ?? 0) * h)));

  const { data } = await image
    .extract({ left, top, width: size, height: size })
    .resize(40, 40, { fit: 'cover' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const cornerOffsets = [0, 39, 39 * 40, 39 * 40 + 39];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const idx of cornerOffsets) {
    bgR += data[idx * 4];
    bgG += data[idx * 4 + 1];
    bgB += data[idx * 4 + 2];
  }
  bgR /= 4;
  bgG /= 4;
  bgB /= 4;

  const pixels = [];
  let maxDist = 1;
  for (let i = 0; i < 40 * 40; i += 1) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const a = data[i * 4 + 3];
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
    if (a >= 30 && dist > maxDist) maxDist = dist;
    pixels.push({ r, g, b, a, dist });
  }

  return pixels.map((p) => {
    if (p.a < 30 || p.dist < 28) {
      return 0; // empty background square
    }
    const norm = Math.max(0, Math.min(1, (p.dist - 28) / Math.max(1, maxDist - 28)));
    // Boost contrast slightly so midtones map evenly across 1..7
    const level = 1 + Math.min(6, Math.floor(Math.pow(norm, 0.78) * 7));
    return level;
  });
}

async function renderHeaderCard(config, avatarLevels, mode, font400, font700) {
  const t = config.theme[mode];
  const darkPalette7 = ['#450A0E', '#751015', '#9E1319', '#CC141A', '#E82E33', '#FF787A', '#FBF3EC'];
  const lightPalette7 = ['#F7C6BF', '#F29F95', '#EC6D64', '#E1141A', '#BA1016', '#8E0A0E', '#570508'];
  const shades7 = mode === 'dark' ? darkPalette7 : lightPalette7;

  // 40x40 avatar grid on left
  const gx = 34;
  const gy = 31;
  const cell = 7;
  const pitch = 9;
  const avatarSquares = [];
  for (let row = 0; row < 40; row += 1) {
    for (let col = 0; col < 40; col += 1) {
      const level = avatarLevels[row * 40 + col];
      const x = gx + col * pitch;
      const y = gy + row * pitch;
      if (level === 0) {
        avatarSquares.push(
          `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" fill="${t.squares[0]}" opacity="0.55"/>`
        );
      } else {
        const delay = ((col * 0.022 + row * 0.012) % 1.4).toFixed(3);
        avatarSquares.push(
          `<rect class="sq-pop" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" fill="${shades7[level - 1]}"/>`
        );
      }
    }
  }

  // Name matrix on right
  const name = (config.header.name || config.username).toUpperCase().slice(0, 8);
  const cols = Math.max(33, name.length * 6 + 1);
  const rows = 11;
  const nx = 428;
  const ny = 42;
  const nPitch = Math.floor(818 / cols);
  const nCell = Math.max(10, nPitch - 2);
  const matrixW = cols * nPitch - 2;
  const matrixH = rows * nPitch - 2;

  const litSet = new Set();
  const startCol = Math.floor((cols - (name.length * 6 - 1)) / 2);
  for (let i = 0; i < name.length; i += 1) {
    const glyph = PIXEL_FONT[name[i]] ?? PIXEL_FONT[' '];
    const cOffset = startCol + i * 6;
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        if (glyph[r][c] === '1') {
          litSet.add(`${cOffset + c},${r + 2}`);
        }
      }
    }
  }

  const rand = seededRand(42019);
  const bgMatrix = [];
  const litMatrix = [];
  const clipRects = [];

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = nx + c * nPitch;
      const y = ny + r * nPitch;
      const roll = rand();
      const bgColor = roll < 0.65 ? t.squares[0] : roll < 0.88 ? t.squares[1] : t.squares[2];
      const bgOpacity = roll < 0.65 ? '0.65' : '0.45';
      bgMatrix.push(
        `<rect x="${x}" y="${y}" width="${nCell}" height="${nCell}" rx="3" fill="${bgColor}" opacity="${bgOpacity}"/>`
      );
      if (litSet.has(`${c},${r}`)) {
        const delay = (0.35 + (c / cols) * 1.15).toFixed(3);
        const litFill = mode === 'dark' ? t.squares[4] : t.squares[3];
        litMatrix.push(
          `<rect class="sq-pop" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${nCell}" height="${nCell}" rx="3" fill="${litFill}"/>`
        );
        clipRects.push(`<rect x="${x}" y="${y}" width="${nCell}" height="${nCell}" rx="3"/>`);
      }
    }
  }

  const roleY = ny + matrixH + 46;
  const locY = roleY + 36;
  const metaY = locY + 34;

  const defs = `
    <clipPath id="name-clip">${clipRects.join('')}</clipPath>
    <linearGradient id="sheen-grad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="${mode === 'dark' ? '0.65' : '0.55'}"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
  `;

  const extraCss = `
    .sheen-bar {
      animation: sheenSweep 12s ease-in-out infinite;
    }
    @keyframes sheenSweep {
      0%, 22% { transform: translateX(-240px); opacity: 0; }
      28% { opacity: 1; }
      45% { transform: translateX(${matrixW + 140}px); opacity: 1; }
      52%, 100% { transform: translateX(${matrixW + 140}px); opacity: 0; }
    }
  `;

  const body = `
    <rect x="${gx - 6}" y="${gy - 6}" width="${40 * pitch + 10}" height="${40 * pitch + 10}" rx="10" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
    ${avatarSquares.join('')}
    ${bgMatrix.join('')}
    ${litMatrix.join('')}
    <g clip-path="url(#name-clip)">
      <rect class="sheen-bar" x="${nx}" y="${ny}" width="160" height="${matrixH}" fill="url(#sheen-grad)"/>
    </g>
    <text class="fade-step txt" style="animation-delay:0.8s" x="${nx}" y="${roleY}" font-size="21" font-weight="700">${esc(config.header.role)}</text>
    <g class="fade-step" style="animation-delay:0.95s">
      <rect x="${nx}" y="${locY - 12}" width="10" height="10" rx="2.5" fill="${t.squares[3]}"/>
      <text x="${nx + 18}" y="${locY}" font-size="16" class="muted">${esc(config.header.location)}</text>
    </g>
    <g class="fade-step" style="animation-delay:1.1s">
      <text x="${nx}" y="${metaY}" font-size="13" class="muted">@${esc(config.username)}  •  github.com/${esc(config.username)}</text>
    </g>
  `;

  return wrapSvg({ width: 1280, height: 420, mode, theme: config.theme, defs, extraCss, body }, font400, font700);
}

async function renderAboutCard(config, mode, font400, font700) {
  const t = config.theme[mode];
  const commits = config.about;
  const rowH = 54;
  const startY = 82;
  const height = startY + commits.length * rowH + 24;
  const lineLen = (commits.length - 1) * rowH;

  const rows = commits.map((item, idx) => {
    const y = startY + idx * rowH;
    const cy = y + 12;
    const hash = shortHash(item.message);
    const delay = (0.2 + idx * 0.28).toFixed(2);
    const isHead = idx === 0;
    const refText = item.ref ? `(${item.ref})` : '';
    const msgX = isHead && refText ? 268 : 138;

    return `
      <g class="fade-step" style="animation-delay:${delay}s">
        <circle cx="48" cy="${cy}" r="${isHead ? 7 : 6}" fill="${isHead ? t.card : t.squares[3]}" stroke="${t.squares[3]}" stroke-width="3"/>
        <text x="70" y="${cy + 5}" font-size="15" class="muted">${hash}</text>
        ${
          refText
            ? `<text x="140" y="${cy + 5}" font-size="14" font-weight="700" fill="${t.squares[mode === 'dark' ? 4 : 3]}">${esc(refText)}</text>`
            : ''
        }
        <text x="${msgX}" y="${cy + 5}" font-size="16" font-weight="${isHead ? 700 : 400}" class="txt">${esc(item.message)}</text>
        <text x="1244" y="${cy + 5}" text-anchor="end" font-size="14" class="muted">${esc(item.date)}</text>
      </g>
    `;
  });

  const extraCss = `
    .line-draw {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: lineGrow 12s ease-out infinite both;
    }
    @keyframes lineGrow {
      0% { stroke-dashoffset: ${lineLen}; opacity: 0.4; }
      14% { stroke-dashoffset: 0; opacity: 1; }
      76% { stroke-dashoffset: 0; opacity: 1; }
      86% { stroke-dashoffset: ${lineLen}; opacity: 0.4; }
      100% { stroke-dashoffset: ${lineLen}; opacity: 0.4; }
    }
  `;

  const body = `
    ${cardTitleHeader('about', 'git log --graph', t, 1280)}
    <line class="line-draw" x1="48" y1="${startY + 12}" x2="48" y2="${startY + 12 + lineLen}" stroke="${t.squares[3]}" stroke-width="3" stroke-linecap="round"/>
    ${rows.join('')}
  `;

  return wrapSvg({ width: 1280, height, mode, theme: config.theme, extraCss, body }, font400, font700);
}

async function renderStackCard(config, mode, font400, font700) {
  const t = config.theme[mode];
  const items = config.stack.slice(0, 16);
  const cols = 8;
  const rowsCount = Math.ceil(items.length / cols);
  const tileW = 138;
  const tileH = 124;
  const gapX = 15;
  const gapY = 16;
  const startX = 36;
  const startY = 74;
  const height = startY + rowsCount * tileH + (rowsCount - 1) * gapY + 32;

  const tiles = items.map((tool, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = startX + col * (tileW + gapX);
    const y = startY + row * (tileH + gapY);
    const delay = (0.1 + i * 0.08).toFixed(2);
    const iconSvg = getIconSvg(tool.icon, 42, t.text, mode);

    return `
      <g class="flip-tile" style="animation-delay:${delay}s" transform="translate(${x}, ${y})">
        <rect width="${tileW}" height="${tileH}" rx="12" fill="${t.squares[0]}" fill-opacity="${mode === 'dark' ? '0.42' : '0.45'}" stroke="${t.border}" stroke-width="1"/>
        <g transform="translate(${(tileW - 42) / 2}, 22)">
          ${iconSvg}
        </g>
        <text x="${tileW / 2}" y="98" text-anchor="middle" font-size="13" font-weight="700" class="txt">${esc(tool.name)}</text>
      </g>
    `;
  });

  const extraCss = `
    .flip-tile {
      transform-box: fill-box;
      transform-origin: center;
      animation: tileFlip 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes tileFlip {
      0% { opacity: 0; transform: scaleX(0.15) scaleY(0.85); }
      7% { opacity: 1; transform: scaleX(1) scaleY(1); }
      76% { opacity: 1; transform: scaleX(1) scaleY(1); }
      86% { opacity: 0; transform: scaleX(0.15) scaleY(0.85); }
      100% { opacity: 0; transform: scaleX(0.15) scaleY(0.85); }
    }
  `;

  const body = `
    ${cardTitleHeader('stack', `ls ~/stack | wc -l  ${items.length}`, t, 1280)}
    ${tiles.join('')}
  `;

  return wrapSvg({ width: 1280, height, mode, theme: config.theme, extraCss, body }, font400, font700);
}

async function renderStatsCard(config, stats, usingSample, mode, font400, font700) {
  const t = config.theme[mode];
  const width = 630;
  const height = 410;
  const metrics = [
    { label: 'Commits', value: stats.commits },
    { label: 'PRs', value: stats.prs },
    { label: 'Issues', value: stats.issues },
    { label: 'Stars', value: stats.stars },
    { label: 'Repos', value: stats.repos }
  ];

  const colW = 104;
  const startX = 55;
  const baseY = 342;
  const blockW = 58;
  const blockH = 15;
  const blockGap = 5;
  const maxBlocks = 12;

  const towers = metrics.map((m, idx) => {
    const cx = startX + idx * colW + blockW / 2;
    const bx = startX + idx * colW;
    const count = Math.max(1, Math.min(maxBlocks, Math.round(Math.log10((m.value || 0) + 1) * 4.2)));
    const blocks = [];
    for (let b = 0; b < count; b += 1) {
      const y = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(4, 1 + Math.floor((b / Math.max(1, count - 1)) * 3.9));
      const delay = (0.15 + idx * 0.14 + b * 0.06).toFixed(2);
      blocks.push(
        `<rect class="drop-block" style="animation-delay:${delay}s" x="${bx}" y="${y}" width="${blockW}" height="${blockH}" rx="4" fill="${t.squares[shadeIdx]}"/>`
      );
    }
    const topY = baseY - count * (blockH + blockGap) - 10;
    const numDelay = (0.3 + idx * 0.14 + count * 0.05).toFixed(2);

    return `
      ${blocks.join('')}
      <text class="fade-step txt" style="animation-delay:${numDelay}s" x="${cx}" y="${topY}" text-anchor="middle" font-size="16" font-weight="700">${formatNumber(m.value)}</text>
      <text x="${cx}" y="${baseY + 26}" text-anchor="middle" font-size="13" class="muted">${esc(m.label)}</text>
    `;
  });

  const extraCss = `
    .drop-block {
      animation: dropIn 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes dropIn {
      0% { opacity: 0; transform: translateY(-28px); }
      7% { opacity: 1; transform: translateY(0); }
      76% { opacity: 1; transform: translateY(0); }
      86% { opacity: 0; transform: translateY(10px); }
      100% { opacity: 0; transform: translateY(10px); }
    }
  `;

  const body = `
    ${cardTitleHeader('stats', 'gh api user', t, width, usingSample)}
    <line x1="36" y1="${baseY + 4}" x2="${width - 36}" y2="${baseY + 4}" stroke="${t.border}" stroke-width="1"/>
    ${towers.join('')}
  `;

  return wrapSvg({ width, height, mode, theme: config.theme, extraCss, body }, font400, font700);
}

async function renderLanguagesCard(config, languages, usingSample, mode, font400, font700) {
  const t = config.theme[mode];
  const width = 630;
  const height = 410;
  const langColorsDark = ['#FF5A5E', '#E1141A', '#F08A80', '#9A1218', '#F7C6BF', '#A98F8B'];
  const langColorsLight = ['#E1141A', '#9A0B10', '#F08A80', '#C94B4B', '#F7C6BF', '#7A5E5A'];
  const palette = mode === 'dark' ? langColorsDark : langColorsLight;

  // Build 100 cells (10x10)
  const cells = [];
  for (let i = 0; i < languages.length; i += 1) {
    const color = palette[i % palette.length];
    for (let k = 0; k < languages[i].percent && cells.length < 100; k += 1) {
      cells.push(color);
    }
  }
  while (cells.length < 100) {
    cells.push(t.squares[0]);
  }

  const gx = 36;
  const gy = 82;
  const cell = 24;
  const pitch = 29;
  const gridSquares = [];
  for (let i = 0; i < 100; i += 1) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gx + c * pitch;
    const y = gy + r * pitch;
    const delay = (0.08 + i * 0.015).toFixed(3);
    gridSquares.push(
      `<rect class="sq-pop" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="4" fill="${cells[i]}"/>`
    );
  }

  const lx = 362;
  const ly = 104;
  const legend = languages.map((lang, i) => {
    const y = ly + i * 44;
    const color = palette[i % palette.length];
    const delay = (0.25 + i * 0.12).toFixed(2);
    return `
      <g class="fade-step" style="animation-delay:${delay}s">
        <rect x="${lx}" y="${y - 12}" width="16" height="16" rx="4" fill="${color}"/>
        <text x="${lx + 26}" y="${y + 1}" font-size="15" font-weight="700" class="txt">${esc(lang.name)}</text>
        <text x="${width - 36}" y="${y + 1}" text-anchor="end" font-size="15" class="muted">${lang.percent}%</text>
      </g>
    `;
  });

  const body = `
    ${cardTitleHeader('languages', '100 squares = 100%', t, width, usingSample)}
    ${gridSquares.join('')}
    ${legend.join('')}
  `;

  return wrapSvg({ width, height, mode, theme: config.theme, body }, font400, font700);
}

async function renderStreakCard(config, calendar, usingSample, mode, font400, font700) {
  const t = config.theme[mode];
  const width = 1280;
  const height = 310;
  const weeks = calendar.weeks.slice(-53);
  const longestStart = calendar.longestStreak?.startDate;
  const longestEnd = calendar.longestStreak?.endDate;

  const gx = 36;
  const gy = 86;
  const cell = 13;
  const pitch = 16;

  const daySquares = [];
  const streakOverlay = [];

  for (let w = 0; w < weeks.length; w += 1) {
    const days = weeks[w];
    for (let d = 0; d < days.length; d += 1) {
      const day = days[d];
      const x = gx + w * pitch;
      const y = gy + d * pitch;
      const lvl = Math.max(0, Math.min(4, day.level ?? 0));
      const baseColor = lvl === 0 ? t.squares[0] : t.squares[Math.min(3, lvl)];
      const baseDelay = (0.04 + w * 0.015).toFixed(3);
      daySquares.push(
        `<rect class="sq-pop" style="animation-delay:${baseDelay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${baseColor}"/>`
      );

      if (longestStart && longestEnd && day.date >= longestStart && day.date <= longestEnd && day.count > 0) {
        const idxInStreak = Math.round(
          (new Date(`${day.date}T00:00:00Z`) - new Date(`${longestStart}T00:00:00Z`)) / 86400000
        );
        const hiDelay = (0.95 + idxInStreak * 0.055).toFixed(3);
        const hiColor = mode === 'dark' ? t.squares[4] : t.squares[4];
        streakOverlay.push(
          `<rect class="streak-hi" style="animation-delay:${hiDelay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${hiColor}" stroke="${t.text}" stroke-width="1"/>`
        );
      }
    }
  }

  const statX = 916;
  const curDates = calendar.currentStreak?.startDate
    ? `${formatShortDate(calendar.currentStreak.startDate)} – ${formatShortDate(calendar.currentStreak.endDate)}`
    : 'No active streak';
  const longDates = calendar.longestStreak?.startDate
    ? `${formatShortDate(calendar.longestStreak.startDate)} – ${formatShortDate(calendar.longestStreak.endDate)}`
    : '—';

  const statsBlocks = [
    { label: 'Total contributions', value: String(calendar.totalContributions), sub: 'Last 52 weeks' },
    { label: 'Current streak', value: `${calendar.currentStreak?.length ?? 0} days`, sub: curDates },
    { label: 'Longest streak', value: `${calendar.longestStreak?.length ?? 0} days`, sub: longDates }
  ].map((s, idx) => {
    const y = 84 + idx * 68;
    const delay = (0.3 + idx * 0.2).toFixed(2);
    return `
      <g class="fade-step" style="animation-delay:${delay}s">
        <rect x="${statX}" y="${y}" width="328" height="58" rx="10" fill="${t.squares[0]}" fill-opacity="0.45" stroke="${t.border}" stroke-width="1"/>
        <text x="${statX + 16}" y="${y + 23}" font-size="12" class="muted">${esc(s.label)}</text>
        <text x="${statX + 16}" y="${y + 45}" font-size="18" font-weight="700" class="txt">${esc(s.value)}</text>
        <text x="${statX + 312}" y="${y + 43}" text-anchor="end" font-size="12" class="muted">${esc(s.sub)}</text>
      </g>
    `;
  });

  const extraCss = `
    .streak-hi {
      animation: streakGlow 12s ease-out infinite both;
    }
    @keyframes streakGlow {
      0%, 6% { opacity: 0; transform: scale(0.5); }
      14% { opacity: 1; transform: scale(1.08); }
      20%, 76% { opacity: 1; transform: scale(1); }
      86%, 100% { opacity: 0; transform: scale(0.5); }
    }
  `;

  const body = `
    ${cardTitleHeader('streak', 'git log --since="1 year ago"', t, width, usingSample)}
    ${daySquares.join('')}
    ${streakOverlay.join('')}
    <text x="${gx}" y="${gy + 7 * pitch + 26}" font-size="12" class="muted">Less</text>
    ${[0, 1, 2, 3, 4]
      .map(
        (lvl, i) =>
          `<rect x="${gx + 40 + i * 17}" y="${gy + 7 * pitch + 15}" width="12" height="12" rx="2.5" fill="${t.squares[lvl]}"/>`
      )
      .join('')}
    <text x="${gx + 132}" y="${gy + 7 * pitch + 26}" font-size="12" class="muted">More  •  highlighted = longest streak</text>
    ${statsBlocks.join('')}
  `;

  return wrapSvg({ width, height, mode, theme: config.theme, extraCss, body }, font400, font700);
}

async function renderProjectsHeadingCard(config, mode, font400, font700) {
  const t = config.theme[mode];
  const width = 1280;
  const height = 74;
  const dots = Array.from({ length: 12 }, (_, i) => {
    const x = 1040 + i * 17;
    const delay = (0.1 + i * 0.06).toFixed(2);
    return `<rect class="sq-pop" style="animation-delay:${delay}s" x="${x}" y="31" width="12" height="12" rx="3" fill="${t.squares[i % 4 === 3 ? 4 : (i % 3) + 1]}"/>`;
  }).join('');

  const body = `
    ${cardTitleHeader('projects', 'ls ~/projects | head -n 4', t, width)}
    ${dots}
  `;
  return wrapSvg({ width, height, mode, theme: config.theme, body }, font400, font700);
}

async function renderProjectCard(config, project, index, mode, font400, font700) {
  const t = config.theme[mode];
  const width = 630;
  const height = 216;
  const lines = wrapLines(project.description, 56, 2);
  const langColorMap = {
    TypeScript: '#3178C6',
    JavaScript: '#F7DF1E',
    Python: '#3776AB',
    CSS: '#663399'
  };
  const langColor = langColorMap[project.language] ?? t.squares[3];

  const cornerSquares = Array.from({ length: 5 }, (_, i) => {
    const delay = (0.2 + index * 0.15 + i * 0.08).toFixed(2);
    return `<rect class="sq-pop" style="animation-delay:${delay}s" x="${width - 36 - i * 16}" y="28" width="11" height="11" rx="2.5" fill="${t.squares[Math.min(4, 4 - (i % 3))]}"/>`;
  }).join('');

  let tagX = 160;
  const tagsSvg = (project.tags ?? []).slice(0, 3).map((tag, i) => {
    const tagW = tag.length * 8.2 + 22;
    const el = `
      <g transform="translate(${tagX}, 158)">
        <rect width="${tagW}" height="26" rx="6" fill="${t.squares[0]}" fill-opacity="0.55" stroke="${t.border}" stroke-width="1"/>
        <text x="${tagW / 2}" y="17" text-anchor="middle" font-size="12" class="muted">${esc(tag)}</text>
      </g>
    `;
    tagX += tagW + 10;
    return el;
  });

  const delay = (0.15 + index * 0.14).toFixed(2);
  const body = `
    <g class="fade-step" style="animation-delay:${delay}s">
      <rect x="28" y="28" width="12" height="12" rx="3" fill="${t.squares[3]}"/>
      <text x="50" y="39" font-size="18" font-weight="700" class="txt">${esc(project.name)}</text>
      ${cornerSquares}
      ${lines
        .map((line, i) => `<text x="28" y="${82 + i * 26}" font-size="15" class="muted">${esc(line)}</text>`)
        .join('')}
      <circle cx="34" cy="171" r="6" fill="${langColor}"/>
      <text x="48" y="176" font-size="14" font-weight="700" class="txt">${esc(project.language || 'Code')}</text>
      ${tagsSvg.join('')}
    </g>
  `;

  return wrapSvg({ width, height, mode, theme: config.theme, body }, font400, font700);
}

async function renderLinkCard(config, link, index, mode, font400, font700) {
  const t = config.theme[mode];
  const width = 300;
  const height = 96;
  const iconSvg = getIconSvg(link.icon, 26, t.squares[3], mode);
  const delay = (0.1 + index * 0.12).toFixed(2);

  const body = `
    <g class="fade-step" style="animation-delay:${delay}s">
      <rect x="20" y="22" width="52" height="52" rx="12" fill="${t.squares[0]}" fill-opacity="0.5" stroke="${t.border}" stroke-width="1"/>
      <g transform="translate(33, 35)">
        ${iconSvg}
      </g>
      <text x="86" y="44" font-size="16" font-weight="700" class="txt">${esc(link.label)}</text>
      <text x="86" y="66" font-size="13" class="muted">${esc(link.handle)}</text>
      <rect class="sq-pop" style="animation-delay:${(0.25 + index * 0.12).toFixed(2)}s" x="266" y="42" width="12" height="12" rx="3" fill="${t.squares[3]}"/>
    </g>
  `;

  return wrapSvg({ width, height, mode, theme: config.theme, body }, font400, font700);
}

async function renderFooterCard(config, mode, font400, font700) {
  const t = config.theme[mode];
  const width = 1280;
  const height = 116;
  const totalSquares = 38;
  const startX = 36;
  const y = 58;
  const pitch = 19;

  const barSquares = Array.from({ length: totalSquares }, (_, i) => {
    const x = startX + i * pitch;
    const delay = (0.15 + i * 0.04).toFixed(2);
    const shade = t.squares[Math.min(4, 1 + Math.floor((i / totalSquares) * 3.9))];
    return `
      <rect x="${x}" y="${y}" width="14" height="14" rx="3" fill="${t.squares[0]}" opacity="0.5"/>
      <rect class="sq-pop" style="animation-delay:${delay}s" x="${x}" y="${y}" width="14" height="14" rx="3" fill="${shade}"/>
    `;
  }).join('');

  const body = `
    <text x="36" y="38" font-size="15" font-weight="700" fill="${t.squares[3]}">$</text>
    <text x="54" y="38" font-size="15" font-weight="700" class="txt">git push origin main</text>
    ${barSquares}
    <text class="fade-step" style="animation-delay:1.85s" x="${startX + totalSquares * pitch + 20}" y="70" font-size="15" font-weight="700" fill="${t.squares[mode === 'dark' ? 4 : 3]}">Everything up-to-date</text>
  `;

  return wrapSvg({ width, height, mode, theme: config.theme, body }, font400, font700);
}

function buildReadme(config) {
  const pic = (name, alt, widthAttr) => [
    `<picture>`,
    `  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg" />`,
    `  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg" />`,
    `  <img alt="${esc(alt)}" src="profile/cards/${name}-dark.svg" width="${widthAttr}" />`,
    `</picture>`
  ].join('\n');

  const projectLink = (idx, proj) =>
    `<a href="${esc(proj.url)}">\n${pic(`project-${idx + 1}`, `${proj.name} — ${proj.description}`, '49%')}\n</a>`;

  const linkBtn = (idx, link) =>
    `<a href="${esc(link.url)}">\n${pic(`link-${idx + 1}`, `${link.label}: ${link.handle}`, '23%')}\n</a>`;

  return `<p align="center">
${pic('header', `${config.header.name} — ${config.header.role}`, '100%')}
</p>

<p align="center">
${pic('about', `About ${config.username} as git log`, '100%')}
</p>

<p align="center">
${pic('stack', `${config.username} tech stack`, '100%')}
</p>

<p align="center">
${pic('stats', `${config.username} GitHub statistics`, '49%')}
${pic('languages', `${config.username} top languages`, '49%')}
</p>

<p align="center">
${pic('streak', `${config.username} contribution calendar and streak`, '100%')}
</p>

<p align="center">
${pic('projects-heading', 'Featured projects', '100%')}
</p>

<p align="center">
${projectLink(0, config.projects[0])}
${projectLink(1, config.projects[1])}
</p>

<p align="center">
${projectLink(2, config.projects[2])}
${projectLink(3, config.projects[3])}
</p>

<p align="center">
${config.links.map((l, i) => linkBtn(i, l)).join('\n')}
</p>

<p align="center">
${pic('footer', 'git push origin main — Everything up-to-date', '100%')}
</p>
`;
}

function buildSampleData(config) {
  const rand = seededRand(20261215);
  const weeks = [];
  const today = new Date('2026-12-15T00:00:00Z');
  const start = new Date(today.getTime() - 52 * 7 * 86400000);

  for (let w = 0; w < 53; w += 1) {
    const days = [];
    for (let d = 0; d < 7; d += 1) {
      const dateObj = new Date(start.getTime() + (w * 7 + d) * 86400000);
      if (dateObj > today) break;
      const inStreak = w >= 34 && w <= 36;
      const level = inStreak ? (rand() > 0.2 ? 3 : 4) : rand() < 0.45 ? 0 : Math.ceil(rand() * 3);
      days.push({
        date: dateObj.toISOString().slice(0, 10),
        count: level * 2,
        level
      });
    }
    if (days.length) weeks.push(days);
  }

  return {
    stats: {
      commits: 320,
      prs: 24,
      issues: 14,
      stars: 18,
      repos: 45,
      followers: 3
    },
    languages: [
      { name: 'TypeScript', percent: 46 },
      { name: 'JavaScript', percent: 28 },
      { name: 'CSS', percent: 14 },
      { name: 'HTML', percent: 8 },
      { name: 'Python', percent: 4 }
    ],
    calendar: {
      totalContributions: 412,
      weeks,
      currentStreak: { length: 5, startDate: '2026-12-11', endDate: '2026-12-15' },
      longestStreak: {
        length: 21,
        startDate: weeks[34]?.[0]?.date ?? '2026-08-10',
        endDate: weeks[36]?.[6]?.date ?? '2026-08-30'
      }
    }
  };
}

function buildPreviewHtml(config) {
  const renderSet = (mode) => `
    <section class="panel ${mode}">
      <div class="badge">${mode.toUpperCase()} MODE (GitHub README width: 896px)</div>
      <div class="readme-wrap">
        <img src="cards/header-${mode}.svg" class="full" alt="header" />
        <img src="cards/about-${mode}.svg" class="full" alt="about" />
        <img src="cards/stack-${mode}.svg" class="full" alt="stack" />
        <div class="row-2">
          <img src="cards/stats-${mode}.svg" alt="stats" />
          <img src="cards/languages-${mode}.svg" alt="languages" />
        </div>
        <img src="cards/streak-${mode}.svg" class="full" alt="streak" />
        <img src="cards/projects-heading-${mode}.svg" class="full" alt="projects" />
        <div class="row-2">
          <a href="${esc(config.projects[0].url)}"><img src="cards/project-1-${mode}.svg" alt="p1" /></a>
          <a href="${esc(config.projects[1].url)}"><img src="cards/project-2-${mode}.svg" alt="p2" /></a>
        </div>
        <div class="row-2">
          <a href="${esc(config.projects[2].url)}"><img src="cards/project-3-${mode}.svg" alt="p3" /></a>
          <a href="${esc(config.projects[3].url)}"><img src="cards/project-4-${mode}.svg" alt="p4" /></a>
        </div>
        <div class="row-4">
          ${config.links
            .map((l, i) => `<a href="${esc(l.url)}"><img src="cards/link-${i + 1}-${mode}.svg" alt="${esc(l.label)}" /></a>`)
            .join('')}
        </div>
        <img src="cards/footer-${mode}.svg" class="full" alt="footer" />
      </div>
    </section>
  `;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(config.username)} — Profile Cards Preview</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #0d1117; color: #e6edf3; }
    .container { display: flex; flex-direction: column; gap: 32px; padding: 24px; align-items: center; }
    .panel { width: 100%; max-width: 960px; padding: 28px; border-radius: 16px; border: 1px solid #30363d; }
    .panel.dark { background: #0d1117; color: #e6edf3; }
    .panel.light { background: #ffffff; color: #1f2328; }
    .badge { font-size: 12px; font-weight: 700; letter-spacing: 0.08em; margin-bottom: 16px; opacity: 0.75; }
    .readme-wrap { max-width: 896px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
    img.full { width: 100%; display: block; }
    .row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .row-2 img, .row-4 img { width: 100%; display: block; }
    .row-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
  </style>
</head>
<body>
  <div class="container">
    ${renderSet('dark')}
    ${renderSet('light')}
  </div>
</body>
</html>`;
}

async function main() {
  const [configRaw, font400, font700] = await Promise.all([
    readFile(CONFIG_PATH, 'utf8'),
    readFile(FONT_400_PATH),
    readFile(FONT_700_PATH)
  ]);
  const config = JSON.parse(configRaw);

  let data = null;
  let usingSample = true;
  if (existsSync(DATA_PATH)) {
    data = JSON.parse(await readFile(DATA_PATH, 'utf8'));
    usingSample = false;
  } else {
    data = buildSampleData(config);
  }

  const avatarLevels = await sampleAvatarGrid(config);
  await mkdir(CARDS_DIR, { recursive: true });

  const outputs = [];
  for (const mode of ['dark', 'light']) {
    outputs.push([`header-${mode}.svg`, await renderHeaderCard(config, avatarLevels, mode, font400, font700)]);
    outputs.push([`about-${mode}.svg`, await renderAboutCard(config, mode, font400, font700)]);
    outputs.push([`stack-${mode}.svg`, await renderStackCard(config, mode, font400, font700)]);
    outputs.push([`stats-${mode}.svg`, await renderStatsCard(config, data.stats, usingSample, mode, font400, font700)]);
    outputs.push([`languages-${mode}.svg`, await renderLanguagesCard(config, data.languages, usingSample, mode, font400, font700)]);
    outputs.push([`streak-${mode}.svg`, await renderStreakCard(config, data.calendar, usingSample, mode, font400, font700)]);
    outputs.push([`projects-heading-${mode}.svg`, await renderProjectsHeadingCard(config, mode, font400, font700)]);
    for (let i = 0; i < 4; i += 1) {
      outputs.push([`project-${i + 1}-${mode}.svg`, await renderProjectCard(config, config.projects[i], i, mode, font400, font700)]);
    }
    for (let i = 0; i < config.links.length; i += 1) {
      outputs.push([`link-${i + 1}-${mode}.svg`, await renderLinkCard(config, config.links[i], i, mode, font400, font700)]);
    }
    outputs.push([`footer-${mode}.svg`, await renderFooterCard(config, mode, font400, font700)]);
  }

  await Promise.all(outputs.map(([name, svg]) => writeFile(resolve(CARDS_DIR, name), svg, 'utf8')));
  await writeFile(README_PATH, buildReadme(config), 'utf8');
  await writeFile(PREVIEW_PATH, buildPreviewHtml(config), 'utf8');

  console.log(`Rendered ${outputs.length} SVG cards (${usingSample ? 'sample data' : 'live GitHub data'}) and updated README.md.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
