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

const FALLBACK_ICON_PATH =
  'M8.7 16.3L4.4 12l4.3-4.3L7.3 6.3 1.6 12l5.7 5.7 1.4-1.4zm6.6 0l4.3-4.3-4.3-4.3 1.4-1.4 5.7 5.7-5.7 5.7-1.4-1.4z';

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

function getSolidIconSvg(slug, size, solidFill) {
  const si = ICON_BY_SLUG.get(slug);
  const pathData = si ? si.path : FALLBACK_ICON_PATH;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${solidFill}"><path d="${pathData}"/></svg>`;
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

async function wrapSvg({ width, height, mode, theme, extraCss = '', body }, font400Buf, font700Buf) {
  const t = theme[mode];
  const chars = collectCharsFromSvg(body);
  const fontCss = await createFontCss(chars, font400Buf, font700Buf);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
  <defs>
    <style>
      ${fontCss}
      text {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }
      .card-bg { fill: ${t.card}; stroke: ${t.border}; stroke-width: 1.5; }
      .txt { fill: ${t.text}; }
      .muted { fill: ${t.muted}; }
      .sq-pop {
        opacity: 1;
        transform: scale(1);
        transform-box: fill-box;
        transform-origin: center;
        animation: sqPop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
      }
      @keyframes sqPop {
        0% { opacity: 0; transform: scale(0.45); }
        6% { opacity: 1; transform: scale(1); }
        82% { opacity: 1; transform: scale(1); }
        91% { opacity: 0; transform: scale(0.45); }
        100% { opacity: 0; transform: scale(0.45); }
      }
      .fade-step {
        opacity: 1;
        animation: fadeStep 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
      }
      @keyframes fadeStep {
        0% { opacity: 0; transform: translateY(6px); }
        6% { opacity: 1; transform: translateY(0); }
        82% { opacity: 1; transform: translateY(0); }
        91% { opacity: 0; transform: translateY(-4px); }
        100% { opacity: 0; transform: translateY(-4px); }
      }
      ${extraCss}
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation: none !important;
          transition: none !important;
        }
        .sq-pop, .fade-step, .line-draw, .drop-block, .streak-hi, .tile-pop, .name-sq {
          opacity: 1 !important;
          transform: none !important;
          stroke-dashoffset: 0 !important;
        }
      }
    </style>
  </defs>
  <rect class="card-bg" x="1" y="1" width="${width - 2}" height="${height - 2}" rx="16"/>
  ${body}
</svg>`;
}

function cardTitleHeader(title, cmd, t) {
  return `
    <rect x="30" y="29" width="10" height="10" rx="2.5" fill="${t.red}"/>
    <text x="50" y="39" font-size="16" font-weight="700" class="txt">${esc(title)}</text>
    <text x="${50 + title.length * 10 + 18}" y="39" font-size="14" fill="${t.purpleBright}">${esc(cmd)}</text>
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
      return 0;
    }
    const isStrongRed = p.r > 130 && p.r > p.g * 1.6 && p.r > p.b * 1.6;
    if (isStrongRed) return 5; // highlight red ribbon in solid vibrant red
    const norm = Math.max(0, Math.min(1, (p.dist - 28) / Math.max(1, maxDist - 28)));
    return 1 + Math.min(6, Math.floor(Math.pow(norm, 0.78) * 7));
  });
}

async function renderHeaderCard(config, avatarLevels, mode, font400, font700) {
  const t = config.theme[mode];
  // 7 strictly solid shades across deep purple, bright purple, crimson red, and crisp white
  const shades7 = ['#4C1D95', '#7C3AED', '#A855F7', '#DC2626', '#FF1E2D', '#FF4754', '#FFFFFF'];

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
          `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" fill="${t.squares[0]}"/>`
        );
      } else {
        const delay = ((col * 0.018 + row * 0.01) % 1.2).toFixed(3);
        avatarSquares.push(
          `<rect class="sq-pop" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" fill="${shades7[level - 1]}"/>`
        );
      }
    }
  }

  const name = (config.header.name || config.username).toUpperCase().slice(0, 8);
  const cols = Math.max(33, name.length * 6 + 1);
  const rows = 11;
  const nx = 428;
  const ny = 42;
  const nPitch = Math.floor(818 / cols);
  const nCell = Math.max(10, nPitch - 2);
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

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = nx + c * nPitch;
      const y = ny + r * nPitch;
      const roll = rand();
      const bgColor = roll < 0.72 ? '#100C18' : roll < 0.90 ? '#1E1133' : '#2D144B';
      bgMatrix.push(
        `<rect x="${x}" y="${y}" width="${nCell}" height="${nCell}" rx="3" fill="${bgColor}"/>`
      );
      if (litSet.has(`${c},${r}`)) {
        const delay = (0.25 + (c / cols) * 1.1).toFixed(3);
        litMatrix.push(
          `<rect class="name-sq" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${nCell}" height="${nCell}" rx="3" fill="${t.red}"/>`
        );
      }
    }
  }

  const roleY = ny + matrixH + 46;
  const locY = roleY + 36;
  const metaY = locY + 34;

  // Solid-color smooth wave: scale in -> solid red -> solid purple -> solid white -> solid red -> clear
  const extraCss = `
    .name-sq {
      transform-box: fill-box;
      transform-origin: center;
      animation: nameWave 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes nameWave {
      0% { opacity: 0; transform: scale(0.35); fill: ${t.purpleBright}; }
      7% { opacity: 1; transform: scale(1); fill: ${t.red}; }
      24% { fill: ${t.red}; }
      31% { fill: ${t.purpleBright}; }
      37% { fill: #FFFFFF; }
      44% { fill: ${t.red}; }
      82% { opacity: 1; transform: scale(1); fill: ${t.red}; }
      91% { opacity: 0; transform: scale(0.35); fill: ${t.purpleDark}; }
      100% { opacity: 0; transform: scale(0.35); fill: ${t.purpleDark}; }
    }
  `;

  const body = `
    <rect x="${gx - 6}" y="${gy - 6}" width="${40 * pitch + 10}" height="${40 * pitch + 10}" rx="10" fill="${t.surface}" stroke="${t.border}" stroke-width="1"/>
    ${avatarSquares.join('')}
    ${bgMatrix.join('')}
    ${litMatrix.join('')}
    <text class="fade-step txt" style="animation-delay:0.65s" x="${nx}" y="${roleY}" font-size="21" font-weight="700">${esc(config.header.role)}</text>
    <g class="fade-step" style="animation-delay:0.8s">
      <rect x="${nx}" y="${locY - 12}" width="10" height="10" rx="2.5" fill="${t.purpleBright}"/>
      <text x="${nx + 18}" y="${locY}" font-size="16" class="muted">${esc(config.header.location)}</text>
    </g>
    <g class="fade-step" style="animation-delay:0.95s">
      <text x="${nx}" y="${metaY}" font-size="13" class="muted">@${esc(config.username)}  •  github.com/${esc(config.username)}</text>
    </g>
  `;

  return wrapSvg({ width: 1280, height: 420, mode, theme: config.theme, extraCss, body }, font400, font700);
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
    const delay = (0.15 + idx * 0.24).toFixed(2);
    const isHead = idx === 0;
    const refText = item.ref ? `(${item.ref})` : '';
    const msgX = isHead && refText ? 268 : 138;
    const dotFill = isHead ? t.card : idx % 2 === 1 ? t.purpleBright : t.red;
    const dotStroke = idx % 2 === 1 ? t.purpleBright : t.red;

    return `
      <g class="fade-step" style="animation-delay:${delay}s">
        <circle cx="48" cy="${cy}" r="${isHead ? 7 : 6}" fill="${dotFill}" stroke="${dotStroke}" stroke-width="3"/>
        <text x="70" y="${cy + 5}" font-size="15" class="muted">${hash}</text>
        ${
          refText
            ? `<text x="140" y="${cy + 5}" font-size="14" font-weight="700" fill="${t.red}">${esc(refText)}</text>`
            : ''
        }
        <text x="${msgX}" y="${cy + 5}" font-size="16" font-weight="${isHead ? 700 : 400}" class="txt">${esc(item.message)}</text>
        <text x="1244" y="${cy + 5}" text-anchor="end" font-size="14" fill="${t.purpleBright}">${esc(item.date)}</text>
      </g>
    `;
  });

  const extraCss = `
    .line-draw {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: lineGrow 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes lineGrow {
      0% { stroke-dashoffset: ${lineLen}; opacity: 0.3; }
      14% { stroke-dashoffset: 0; opacity: 1; }
      82% { stroke-dashoffset: 0; opacity: 1; }
      91% { stroke-dashoffset: ${lineLen}; opacity: 0.3; }
      100% { stroke-dashoffset: ${lineLen}; opacity: 0.3; }
    }
  `;

  const body = `
    ${cardTitleHeader('about', 'git log --graph', t)}
    <line class="line-draw" x1="48" y1="${startY + 12}" x2="48" y2="${startY + 12 + lineLen}" stroke="${t.purple}" stroke-width="3" stroke-linecap="round"/>
    ${rows.join('')}
  `;

  return wrapSvg({ width: 1280, height, mode, theme: config.theme, extraCss, body }, font400, font700);
}

async function renderStackCard(config, mode, font400, font700) {
  const t = config.theme[mode];
  const items = config.stack.slice(0, 24);
  const cols = 8;
  const rowsCount = Math.ceil(items.length / cols);
  const tileW = 138;
  const tileH = 124;
  const gapX = 15;
  const gapY = 16;
  const startX = 36;
  const startY = 74;
  const height = startY + rowsCount * tileH + (rowsCount - 1) * gapY + 32;

  const iconColors = [t.red, t.purpleBright, '#FFFFFF'];

  const tiles = items.map((tool, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = startX + col * (tileW + gapX);
    const y = startY + row * (tileH + gapY);
    const delay = (0.08 + (col * 0.05 + row * 0.12)).toFixed(2);
    const iconColor = iconColors[(i + row) % iconColors.length];
    const tileBorder = i % 2 === 0 ? t.border : '#4A1828';
    const iconSvg = getSolidIconSvg(tool.icon, 40, iconColor);

    return `
      <g transform="translate(${x}, ${y})">
        <g class="tile-pop" style="animation-delay:${delay}s">
          <rect width="${tileW}" height="${tileH}" rx="12" fill="${t.surface}" stroke="${tileBorder}" stroke-width="1.2"/>
          <g transform="translate(${(tileW - 40) / 2}, 22)">
            ${iconSvg}
          </g>
          <text x="${tileW / 2}" y="98" text-anchor="middle" font-size="13" font-weight="700" class="txt">${esc(tool.name)}</text>
        </g>
      </g>
    `;
  });

  const extraCss = `
    .tile-pop {
      transform-box: fill-box;
      transform-origin: center;
      animation: tileSmooth 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes tileSmooth {
      0% { opacity: 0; transform: translateY(10px) scale(0.86); }
      7% { opacity: 1; transform: translateY(0) scale(1); }
      82% { opacity: 1; transform: translateY(0) scale(1); }
      91% { opacity: 0; transform: translateY(-6px) scale(0.86); }
      100% { opacity: 0; transform: translateY(-6px) scale(0.86); }
    }
  `;

  const body = `
    ${cardTitleHeader('stack', `ls ~/stack | wc -l  ${items.length}`, t)}
    ${tiles.join('')}
  `;

  return wrapSvg({ width: 1280, height, mode, theme: config.theme, extraCss, body }, font400, font700);
}

async function renderStatsCard(config, data, mode, font400, font700) {
  const t = config.theme[mode];
  const width = 630;
  const height = 410;
  const stats = data.stats;
  const isGraphQL = data.source === 'graphql';
  const metrics = [
    { label: isGraphQL ? 'Commits' : 'Contribs', value: stats.commits },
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
      const delay = (0.12 + idx * 0.12 + b * 0.05).toFixed(2);
      blocks.push(
        `<rect class="drop-block" style="animation-delay:${delay}s" x="${bx}" y="${y}" width="${blockW}" height="${blockH}" rx="4" fill="${t.squares[shadeIdx]}"/>`
      );
    }
    const topY = baseY - count * (blockH + blockGap) - 10;
    const numDelay = (0.25 + idx * 0.12 + count * 0.045).toFixed(2);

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
      0% { opacity: 0; transform: translateY(-22px); }
      7% { opacity: 1; transform: translateY(0); }
      82% { opacity: 1; transform: translateY(0); }
      91% { opacity: 0; transform: translateY(8px); }
      100% { opacity: 0; transform: translateY(8px); }
    }
  `;

  const body = `
    ${cardTitleHeader('stats', 'gh api user', t)}
    <line x1="36" y1="${baseY + 4}" x2="${width - 36}" y2="${baseY + 4}" stroke="${t.border}" stroke-width="1"/>
    ${towers.join('')}
  `;

  return wrapSvg({ width, height, mode, theme: config.theme, extraCss, body }, font400, font700);
}

async function renderLanguagesCard(config, languages, mode, font400, font700) {
  const t = config.theme[mode];
  const width = 630;
  const height = 410;
  // Strictly solid Red and Purple palette
  const palette = ['#FF1E2D', '#9333EA', '#DC2626', '#6D28D9', '#C084FC', '#7F1D1D'];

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
    const delay = (0.06 + (r + c) * 0.045).toFixed(3);
    gridSquares.push(
      `<rect class="sq-pop" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="4" fill="${cells[i]}"/>`
    );
  }

  const lx = 362;
  const ly = 104;
  const legend = languages.map((lang, i) => {
    const y = ly + i * 44;
    const color = palette[i % palette.length];
    const delay = (0.2 + i * 0.1).toFixed(2);
    return `
      <g class="fade-step" style="animation-delay:${delay}s">
        <rect x="${lx}" y="${y - 12}" width="16" height="16" rx="4" fill="${color}"/>
        <text x="${lx + 26}" y="${y + 1}" font-size="15" font-weight="700" class="txt">${esc(lang.name)}</text>
        <text x="${width - 36}" y="${y + 1}" text-anchor="end" font-size="15" class="muted">${lang.percent}%</text>
      </g>
    `;
  });

  const body = `
    ${cardTitleHeader('languages', '100 squares = 100%', t)}
    ${gridSquares.join('')}
    ${legend.join('')}
  `;

  return wrapSvg({ width, height, mode, theme: config.theme, body }, font400, font700);
}

async function renderStreakCard(config, calendar, mode, font400, font700) {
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

  // Purple scale for normal days, bright Red for peak & longest streak
  const dayShades = ['#14101C', '#4C1D95', '#7C3AED', '#A855F7', '#DC2626'];

  const daySquares = [];
  const streakOverlay = [];

  for (let w = 0; w < weeks.length; w += 1) {
    const days = weeks[w];
    for (let d = 0; d < days.length; d += 1) {
      const day = days[d];
      const x = gx + w * pitch;
      const y = gy + d * pitch;
      const lvl = Math.max(0, Math.min(4, day.level ?? 0));
      const baseColor = dayShades[lvl];
      const baseDelay = (0.04 + w * 0.014).toFixed(3);
      daySquares.push(
        `<rect class="sq-pop" style="animation-delay:${baseDelay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${baseColor}"/>`
      );

      if (longestStart && longestEnd && day.date >= longestStart && day.date <= longestEnd && day.count > 0) {
        const idxInStreak = Math.round(
          (new Date(`${day.date}T00:00:00Z`) - new Date(`${longestStart}T00:00:00Z`)) / 86400000
        );
        const hiDelay = (0.85 + idxInStreak * 0.05).toFixed(3);
        streakOverlay.push(
          `<rect class="streak-hi" style="animation-delay:${hiDelay}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${t.red}" stroke="#FFFFFF" stroke-width="1"/>`
        );
      }
    }
  }

  const statX = 916;
  const curDates = calendar.currentStreak?.startDate
    ? `${formatShortDate(calendar.currentStreak.startDate)} – ${formatShortDate(calendar.currentStreak.endDate)}`
    : '0 active today';
  const longDates = calendar.longestStreak?.startDate
    ? `${formatShortDate(calendar.longestStreak.startDate)} – ${formatShortDate(calendar.longestStreak.endDate)}`
    : '—';

  const statsBlocks = [
    { label: 'Total contributions', value: String(calendar.totalContributions), sub: 'Last 52 weeks', accent: t.purpleBright },
    { label: 'Current streak', value: `${calendar.currentStreak?.length ?? 0} days`, sub: curDates, accent: t.purpleBright },
    { label: 'Longest streak', value: `${calendar.longestStreak?.length ?? 0} days`, sub: longDates, accent: t.red }
  ].map((s, idx) => {
    const y = 84 + idx * 68;
    const delay = (0.25 + idx * 0.16).toFixed(2);
    return `
      <g class="fade-step" style="animation-delay:${delay}s">
        <rect x="${statX}" y="${y}" width="328" height="58" rx="10" fill="${t.surface}" stroke="${idx === 2 ? t.redDark : t.border}" stroke-width="1"/>
        <text x="${statX + 16}" y="${y + 23}" font-size="12" class="muted">${esc(s.label)}</text>
        <text x="${statX + 16}" y="${y + 45}" font-size="18" font-weight="700" fill="${s.accent}">${esc(s.value)}</text>
        <text x="${statX + 312}" y="${y + 43}" text-anchor="end" font-size="12" class="muted">${esc(s.sub)}</text>
      </g>
    `;
  });

  const extraCss = `
    .streak-hi {
      transform-box: fill-box;
      transform-origin: center;
      animation: streakGlow 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes streakGlow {
      0%, 5% { opacity: 0; transform: scale(0.5); }
      12% { opacity: 1; transform: scale(1.08); }
      18%, 82% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0; transform: scale(0.5); }
    }
  `;

  const body = `
    ${cardTitleHeader('streak', 'git log --since="1 year ago"', t)}
    ${daySquares.join('')}
    ${streakOverlay.join('')}
    <text x="${gx}" y="${gy + 7 * pitch + 26}" font-size="12" class="muted">Less</text>
    ${dayShades
      .map(
        (col, i) =>
          `<rect x="${gx + 40 + i * 17}" y="${gy + 7 * pitch + 15}" width="12" height="12" rx="2.5" fill="${col}"/>`
      )
      .join('')}
    <text x="${gx + 132}" y="${gy + 7 * pitch + 26}" font-size="12" class="muted">More  •  red = longest streak</text>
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
    const delay = (0.08 + i * 0.05).toFixed(2);
    const fill = t.squares[1 + (i % 4)];
    return `<rect class="sq-pop" style="animation-delay:${delay}s" x="${x}" y="31" width="12" height="12" rx="3" fill="${fill}"/>`;
  }).join('');

  const body = `
    ${cardTitleHeader('projects', 'ls ~/projects | head -n 4', t)}
    ${dots}
  `;
  return wrapSvg({ width, height, mode, theme: config.theme, body }, font400, font700);
}

async function renderProjectCard(config, project, index, mode, font400, font700) {
  const t = config.theme[mode];
  const width = 630;
  const height = 216;
  const lines = wrapLines(project.description, 56, 2);
  const langColor = project.language === 'TypeScript' ? t.purpleBright : t.red;

  const cornerSquares = Array.from({ length: 5 }, (_, i) => {
    const delay = (0.15 + index * 0.12 + i * 0.06).toFixed(2);
    return `<rect class="sq-pop" style="animation-delay:${delay}s" x="${width - 36 - i * 16}" y="28" width="11" height="11" rx="2.5" fill="${t.squares[4 - (i % 4)]}"/>`;
  }).join('');

  let tagX = 160;
  const tagsSvg = (project.tags ?? []).slice(0, 3).map((tag) => {
    const tagW = tag.length * 8.2 + 22;
    const el = `
      <g transform="translate(${tagX}, 158)">
        <rect width="${tagW}" height="26" rx="6" fill="${t.surface}" stroke="${t.border}" stroke-width="1"/>
        <text x="${tagW / 2}" y="17" text-anchor="middle" font-size="12" fill="${t.muted}">${esc(tag)}</text>
      </g>
    `;
    tagX += tagW + 10;
    return el;
  });

  const delay = (0.12 + index * 0.12).toFixed(2);
  const body = `
    <g class="fade-step" style="animation-delay:${delay}s">
      <rect x="28" y="28" width="12" height="12" rx="3" fill="${index % 2 === 0 ? t.red : t.purpleBright}"/>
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
  const iconFill = index % 2 === 0 ? t.red : t.purpleBright;
  const iconSvg = getSolidIconSvg(link.icon, 26, iconFill);
  const delay = (0.08 + index * 0.1).toFixed(2);

  const body = `
    <g class="fade-step" style="animation-delay:${delay}s">
      <rect x="20" y="22" width="52" height="52" rx="12" fill="${t.surface}" stroke="${t.border}" stroke-width="1"/>
      <g transform="translate(33, 35)">
        ${iconSvg}
      </g>
      <text x="86" y="44" font-size="16" font-weight="700" class="txt">${esc(link.label)}</text>
      <text x="86" y="66" font-size="13" class="muted">${esc(link.handle)}</text>
      <rect class="sq-pop" style="animation-delay:${(0.2 + index * 0.1).toFixed(2)}s" x="266" y="42" width="12" height="12" rx="3" fill="${iconFill}"/>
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
    const delay = (0.12 + i * 0.036).toFixed(2);
    const shade = t.squares[1 + Math.min(3, Math.floor((i / totalSquares) * 4))];
    return `
      <rect x="${x}" y="${y}" width="14" height="14" rx="3" fill="${t.squares[0]}"/>
      <rect class="sq-pop" style="animation-delay:${delay}s" x="${x}" y="${y}" width="14" height="14" rx="3" fill="${shade}"/>
    `;
  }).join('');

  const body = `
    <text x="36" y="38" font-size="15" font-weight="700" fill="${t.red}">$</text>
    <text x="54" y="38" font-size="15" font-weight="700" class="txt">git push origin main</text>
    ${barSquares}
    <text class="fade-step" style="animation-delay:1.65s" x="${startX + totalSquares * pitch + 20}" y="70" font-size="15" font-weight="700" fill="${t.purpleBright}">Everything up-to-date</text>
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

function buildPreviewHtml(config) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(config.username)} — Profile Cards Preview</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #000000; color: #ffffff; }
    .container { display: flex; flex-direction: column; gap: 32px; padding: 24px; align-items: center; }
    .panel { width: 100%; max-width: 960px; padding: 28px; border-radius: 16px; border: 1px solid #2E1A47; background: #000000; }
    .badge { font-size: 12px; font-weight: 700; letter-spacing: 0.08em; margin-bottom: 16px; color: #A855F7; }
    .readme-wrap { max-width: 896px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
    img.full { width: 100%; display: block; }
    .row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .row-2 img, .row-4 img { width: 100%; display: block; }
    .row-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
  </style>
</head>
<body>
  <div class="container">
    <section class="panel">
      <div class="badge">LIVE GITHUB DATA — SOLID RED / PURPLE / BLACK (896px)</div>
      <div class="readme-wrap">
        <img src="cards/header-dark.svg" class="full" alt="header" />
        <img src="cards/about-dark.svg" class="full" alt="about" />
        <img src="cards/stack-dark.svg" class="full" alt="stack" />
        <div class="row-2">
          <img src="cards/stats-dark.svg" alt="stats" />
          <img src="cards/languages-dark.svg" alt="languages" />
        </div>
        <img src="cards/streak-dark.svg" class="full" alt="streak" />
        <img src="cards/projects-heading-dark.svg" class="full" alt="projects" />
        <div class="row-2">
          <a href="${esc(config.projects[0].url)}"><img src="cards/project-1-dark.svg" alt="p1" /></a>
          <a href="${esc(config.projects[1].url)}"><img src="cards/project-2-dark.svg" alt="p2" /></a>
        </div>
        <div class="row-2">
          <a href="${esc(config.projects[2].url)}"><img src="cards/project-3-dark.svg" alt="p3" /></a>
          <a href="${esc(config.projects[3].url)}"><img src="cards/project-4-dark.svg" alt="p4" /></a>
        </div>
        <div class="row-4">
          ${config.links
            .map((l, i) => `<a href="${esc(l.url)}"><img src="cards/link-${i + 1}-dark.svg" alt="${esc(l.label)}" /></a>`)
            .join('')}
        </div>
        <img src="cards/footer-dark.svg" class="full" alt="footer" />
      </div>
    </section>
  </div>
</body>
</html>`;
}

async function main() {
  if (!existsSync(DATA_PATH)) {
    throw new Error(`Missing ${DATA_PATH}. Run "node profile/fetch.mjs" first to fetch live GitHub data.`);
  }

  const [configRaw, dataRaw, font400, font700] = await Promise.all([
    readFile(CONFIG_PATH, 'utf8'),
    readFile(DATA_PATH, 'utf8'),
    readFile(FONT_400_PATH),
    readFile(FONT_700_PATH)
  ]);

  const config = JSON.parse(configRaw);
  const data = JSON.parse(dataRaw);

  const avatarLevels = await sampleAvatarGrid(config);
  await mkdir(CARDS_DIR, { recursive: true });

  const outputs = [];
  for (const mode of ['dark', 'light']) {
    outputs.push([`header-${mode}.svg`, await renderHeaderCard(config, avatarLevels, mode, font400, font700)]);
    outputs.push([`about-${mode}.svg`, await renderAboutCard(config, mode, font400, font700)]);
    outputs.push([`stack-${mode}.svg`, await renderStackCard(config, mode, font400, font700)]);
    outputs.push([`stats-${mode}.svg`, await renderStatsCard(config, data, mode, font400, font700)]);
    outputs.push([`languages-${mode}.svg`, await renderLanguagesCard(config, data.languages, mode, font400, font700)]);
    outputs.push([`streak-${mode}.svg`, await renderStreakCard(config, data.calendar, mode, font400, font700)]);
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

  console.log(`Rendered ${outputs.length} solid red/purple/black SVG cards from live GitHub data (${data.source}) and updated README.md.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
