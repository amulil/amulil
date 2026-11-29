/**
 * Generates the profile's visual assets.
 *
 * Design language: "descent" — a quiet research-note plate in ink, bone and
 * sodium amber. Fraunces Italic carries the human voice, IBM Plex Mono the
 * machine annotations. One gesture repeats: a path descending through a
 * loss landscape, ending in a soft cursor.
 *
 * Everything is vector and every asset has a light and a dark variant. Latin
 * type is converted to paths (GitHub serves SVG as an <img>, so external fonts
 * cannot be relied on). Chinese writing titles are intentionally live text
 * with a system CJK serif stack, so the writing index can follow the blog feed
 * without bundling a multi-megabyte CJK font.
 *
 * Usage: npm run build:svg
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fontkit from 'fontkit';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const ASSETS = path.join(ROOT, 'assets');
const FONT_DIR = path.join(ASSETS, 'fonts');

const W = 846;
const HERO_H = 360;
const CARD_H = 200;
const MARK_H = 64;

const PAD = 56;
const CONTENT_RIGHT = W - PAD;

const PALETTES = {
  dark: {
    bg: '#0A0C10',
    plate: '#0D1015',
    text: '#ECE6DA',
    dim: '#8E96A1',
    line: '#242A33',
    accent: '#F0A03A',
    accentGraphic: '#F0A03A',
    contour: '#3B4451',
    nodeFill: '#0A0C10',
    shadow: '#000000',
  },
  light: {
    bg: '#F3EFE6',
    plate: '#EFEAE0',
    text: '#15161A',
    dim: '#616469',
    line: '#D8D0C2',
    accent: '#8A4E07',
    accentGraphic: '#C17311',
    contour: '#C6BBA9',
    nodeFill: '#F3EFE6',
    shadow: '#B7A78B',
  },
};

const FONTS = {
  fraunces: fontkit.openSync(path.join(FONT_DIR, 'Fraunces-Italic.ttf')),
  plex: fontkit.openSync(path.join(FONT_DIR, 'IBMPlexMono-Regular.ttf')),
  plexMedium: fontkit.openSync(path.join(FONT_DIR, 'IBMPlexMono-Medium.ttf')),
};

const CACHE = new Map();
function fr(opts = {}) {
  const { wght = 500, opsz = 144, soft = 0, wonk = 0 } = opts;
  const key = `fr-${wght}-${opsz}-${soft}-${wonk}`;
  if (!CACHE.has(key)) {
    CACHE.set(
      key,
      FONTS.fraunces.getVariation({
        wght,
        opsz: Math.max(9, Math.min(144, opsz)),
        SOFT: soft,
        WONK: wonk,
      }),
    );
  }
  return CACHE.get(key);
}

const TYPE = {
  display: fr({ wght: 500, opsz: 144, soft: 0, wonk: 1 }),
  quote: fr({ wght: 430, opsz: 28, soft: 10, wonk: 0 }),
  value: fr({ wght: 510, opsz: 56, soft: 0, wonk: 0 }),
  valueSmall: fr({ wght: 500, opsz: 44, soft: 0, wonk: 0 }),
  caption: fr({ wght: 500, opsz: 19, soft: 0, wonk: 0 }),
  rowName: fr({ wght: 500, opsz: 24, soft: 0, wonk: 0 }),
  mark: fr({ wght: 520, opsz: 26, soft: 0, wonk: 1 }),
  mono: FONTS.plex,
  monoMedium: FONTS.plexMedium,
};

const f = (n) => Number(n.toFixed(2));
const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ------------------------------------------------------------------ */
/* Typography                                                         */
/* ------------------------------------------------------------------ */

/**
 * Converts a string to a single SVG path at (x, y = baseline).
 * Returns width and bounds so layouts can be asserted instead of guessed.
 */
function text(font, str, opts = {}) {
  const {
    x = 0,
    y = 0,
    size = 16,
    fill = '#000000',
    tracking = 0,
    anchor = 'left',
    opacity = 1,
    attrs = '',
  } = opts;

  const run = font.layout(str);
  const scale = size / font.unitsPerEm;
  const advances = run.positions.map(
    (p, i) => (p.xAdvance ?? run.glyphs[i].advanceWidth) * scale,
  );
  const width = advances.reduce((a, b) => a + b, 0) + Math.max(0, run.glyphs.length - 1) * tracking;
  let cursor = x - (anchor === 'center' ? width / 2 : anchor === 'right' ? width : 0);
  const start = cursor;

  let d = '';
  for (let i = 0; i < run.glyphs.length; i += 1) {
    const glyph = run.glyphs[i];
    const pos = run.positions[i];
    if (glyph.id === 0) {
      throw new Error(`Missing glyph in ${JSON.stringify(str)} (font ${font.postscriptName})`);
    }
    if (glyph.path.commands.length > 0) {
      d += glyph.path
        .scale(scale, -scale)
        .translate(cursor + (pos.xOffset || 0) * scale, y - (pos.yOffset || 0) * scale)
        .toSVG();
    }
    cursor += advances[i] + tracking;
  }

  const el = d
    ? `<path d="${d}" fill="${fill}"${opacity !== 1 ? ` opacity="${opacity}"` : ''}${
        attrs ? ` ${attrs}` : ''
      }/>`
    : '';

  return { width, start, end: start + width, d, el };
}

/** Draws a run of [text, fill] pieces inline and returns the final x. */
function inlineRun(font, pieces, opts = {}) {
  const { x = 0, y = 0, size = 11, tracking = 0, gap = 0 } = opts;
  let cursor = x;
  const els = [];
  pieces.forEach((piece, index) => {
    const chunk = text(font, piece.text, {
      x: cursor,
      y,
      size,
      fill: piece.fill,
      tracking: piece.tracking ?? tracking,
    });
    els.push(chunk.el);
    cursor += chunk.width;
    if (index < pieces.length - 1) cursor += piece.gap ?? gap;
  });
  return { el: els.join(''), width: cursor - x, end: cursor };
}

function rule(x1, y, x2, color, opacity = 1) {
  return `<line x1="${f(x1)}" y1="${f(y)}" x2="${f(x2)}" y2="${f(y)}" stroke="${color}" stroke-width="1"${
    opacity !== 1 ? ` opacity="${opacity}"` : ''
  }/>`;
}

function square(x, y, s, fill, opacity = 1) {
  return `<rect x="${f(x)}" y="${f(y)}" width="${s}" height="${s}" fill="${fill}"${
    opacity !== 1 ? ` opacity="${opacity}"` : ''
  }/>`;
}

function starPath(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? r : r * 0.42;
    pts.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
  }
  return `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;
}

/* ------------------------------------------------------------------ */
/* Contour field                                                      */
/* ------------------------------------------------------------------ */

function smoothClosed(pts) {
  const n = pts.length;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${d}Z`;
}

function ring(cx, cy, radius, squash, rotation, phase, wobble) {
  const steps = 84;
  const pts = [];
  const cosR = Math.cos(rotation);
  const sinR = Math.sin(rotation);
  for (let i = 0; i < steps; i += 1) {
    const t = (i / steps) * Math.PI * 2;
    const r =
      radius +
      wobble * (0.62 * Math.sin(3 * t + phase) + 0.38 * Math.sin(5 * t - phase * 1.7));
    const px = Math.cos(t) * r;
    const py = Math.sin(t) * r * squash;
    pts.push([cx + px * cosR - py * sinR, cy + px * sinR + py * cosR]);
  }
  return smoothClosed(pts);
}

function contourField(theme) {
  const c = PALETTES[theme];
  const rings = [];
  const total = 9;
  for (let i = 0; i < total; i += 1) {
    const radius = 30 + i * 26;
    const opacity = 0.26 + (1 - i / total) * 0.34;
    rings.push({
      d: ring(726, 154, radius, 0.78, -0.34, 0.85, 5.2),
      opacity,
    });
  }
  const path = rings
    .map(
      (r) =>
        `<path d="${r.d}" fill="none" stroke="${c.contour}" stroke-width="1" opacity="${f(
          r.opacity,
        )}"/>`,
    )
    .join('');
  return path;
}

/* ------------------------------------------------------------------ */
/* Hero                                                               */
/* ------------------------------------------------------------------ */

const TRAIL =
  'M 838 44 C 806 70 794 92 766 116 C 738 140 742 156 716 178 C 690 200 666 212 666 240 C 666 264 684 276 700 292';
const TRAIL_JOINTS = [
  [766, 116, 'n1'],
  [716, 178, 'n2'],
  [666, 240, 'n3'],
];

function heroCss() {
  return `
    .trail{stroke-dasharray:1;stroke-dashoffset:1;animation:draw 1.8s cubic-bezier(.6,.02,.2,1) .2s forwards}
    .glow{filter:url(#softGlow);stroke-width:5;opacity:.18}
    .node{opacity:0;animation:appear .4s ease-out forwards}
    .n1{animation-delay:.85s}.n2{animation-delay:1.2s}.n3{animation-delay:1.55s}
    .end{opacity:0;animation:appear .45s ease-out 1.7s forwards}
    .halo{opacity:.1}
    .cursor{opacity:1}
    @keyframes draw{to{stroke-dashoffset:0}}
    @keyframes appear{to{opacity:1}}
    @media (prefers-reduced-motion: reduce){
      .trail{animation:none;stroke-dashoffset:0}
      .node,.end{animation:none;opacity:1}
    }
  `;
}

function buildHero(theme) {
  const c = PALETTES[theme];
  const artMask = theme === 'dark' ? 0.95 : 0.85;

  const eyebrow = [];
  eyebrow.push(square(PAD, 51, 5, c.accentGraphic));
  const name = text(TYPE.monoMedium, 'AMULIL', {
    x: PAD + 14,
    y: 57,
    size: 10,
    fill: c.text,
    tracking: 2.6,
  });
  eyebrow.push(name.el);
  const lineX = name.end + 16;
  eyebrow.push(rule(lineX, 54, lineX + 26, c.line));
  const roles = text(TYPE.mono, 'OPEN SOURCE · NLP · RL', {
    x: lineX + 26 + 16,
    y: 57,
    size: 9.5,
    fill: c.dim,
    tracking: 1.6,
  });
  eyebrow.push(roles.el);

  const mark = text(TYPE.display, 'amu', {
    x: PAD,
    y: 218,
    size: 204,
    fill: c.text,
    tracking: -2,
  });

  const cursorX = mark.end + 18;
  const cursor = `<rect class="cursor" x="${f(cursorX)}" y="132" width="3" height="86" rx="1.5" fill="${c.accentGraphic}"/>`;

  const quote = text(TYPE.quote, '“Building AGI… maybe?”', {
    x: PAD,
    y: 272,
    size: 27,
    fill: c.text,
    opacity: 0.9,
    tracking: 0.1,
  });

  const mottoY = 334;
  const motto = inlineRun(
    TYPE.mono,
    [
      { text: 'KEEP LEARNING', fill: c.dim },
      { text: '·', fill: c.accent, gap: 12 },
      { text: 'KEEP CODING', fill: c.dim, gap: 12 },
      { text: '·', fill: c.accent, gap: 12 },
      { text: 'KEEP WRITING', fill: c.dim, gap: 12 },
    ],
    { x: PAD, y: mottoY, size: 9.5, tracking: 1.9, gap: 12 },
  );

  const since = text(TYPE.mono, 'SINCE 2022', {
    x: CONTENT_RIGHT,
    y: mottoY,
    size: 8.5,
    fill: c.dim,
    tracking: 1.7,
    anchor: 'right',
  });

  const trailGlow = `<path class="trail glow" d="${TRAIL}" pathLength="1" fill="none" stroke="${
    c.accentGraphic
  }" stroke-linecap="round"/>`;
  const trail = `<path class="trail" d="${TRAIL}" pathLength="1" fill="none" stroke="${
    c.accentGraphic
  }" stroke-width="1.6" stroke-linecap="round"/>`;
  const nodes = TRAIL_JOINTS.map(
    ([x, y, cls]) =>
      `<circle class="node ${cls}" cx="${x}" cy="${y}" r="2.7" fill="${c.nodeFill}" stroke="${c.accentGraphic}" stroke-width="1.2"/>`,
  ).join('');

  const title = 'amu — open source, NLP, reinforcement learning';
  const desc =
    'Ink and bone profile banner. The name amu in large italic serif, the line “Building AGI… maybe?”, and a single amber path descending through a contour map.';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${HERO_H}" viewBox="0 0 ${W} ${HERO_H}" role="img" aria-labelledby="hero-title hero-desc">
  <title id="hero-title">${esc(title)}</title>
  <desc id="hero-desc">${esc(desc)}</desc>
  <defs>
    <clipPath id="plate-clip"><rect x=".5" y=".5" width="${W - 1}" height="${
      HERO_H - 1
    }" rx="18"/></clipPath>
    <linearGradient id="art-fade" gradientUnits="userSpaceOnUse" x1="360" y1="0" x2="600" y2="0">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="1"/>
    </linearGradient>
    <mask id="art-mask"><rect width="${W}" height="${HERO_H}" fill="url(#art-fade)"/></mask>
    <radialGradient id="warmth" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="${c.accentGraphic}" stop-opacity="${
        theme === 'dark' ? 0.09 : 0.07
      }"/>
      <stop offset="1" stop-color="${c.accentGraphic}" stop-opacity="0"/>
    </radialGradient>
    <filter id="softGlow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="4.5"/>
    </filter>
    <style>${heroCss()}</style>
  </defs>

  <rect x=".5" y=".5" width="${W - 1}" height="${HERO_H - 1}" rx="18" fill="${
    c.plate
  }" stroke="${c.line}"/>

  <g clip-path="url(#plate-clip)">
    <circle cx="716" cy="238" r="140" fill="url(#warmth)"/>
    <g mask="url(#art-mask)" opacity="${artMask}">
      ${contourField(theme)}
      ${trailGlow}
      ${trail}
      ${nodes}
      <circle class="halo" cx="700" cy="292" r="13" fill="${c.accentGraphic}"/>
      <circle class="end" cx="700" cy="292" r="3.6" fill="${c.accentGraphic}"/>
    </g>
  </g>

  <g>
    ${eyebrow.join('')}
    ${mark.el}
    ${cursor}
    ${quote.el}
    ${rule(PAD, 308, CONTENT_RIGHT, c.line, 0.9)}
    ${motto.el}
    ${since.el}
  </g>

  <rect x=".5" y=".5" width="${W - 1}" height="${HERO_H - 1}" rx="18" fill="none" stroke="${
    c.line
  }"/>
</svg>`;
}

/* ------------------------------------------------------------------ */
/* Stats                                                              */
/* ------------------------------------------------------------------ */

const FALLBACK_STATS = {
  repos: 49,
  stars: 79,
  followers: 16,
  language: 'Python',
  topRepo: 'cleanvllm',
  topRepoStars: 47,
  synced: 'NOV 2026',
};

async function fetchStats() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'amulil-profile-readme',
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  try {
    const [userRes, reposRes] = await Promise.all([
      fetch('https://api.github.com/users/amulil', {
        headers,
        signal: AbortSignal.timeout(20000),
      }),
      fetch('https://api.github.com/users/amulil/repos?per_page=100&sort=updated', {
        headers,
        signal: AbortSignal.timeout(20000),
      }),
    ]);
    if (!userRes.ok || !reposRes.ok) {
      throw new Error(`GitHub API ${userRes.status}/${reposRes.status}`);
    }
    const user = await userRes.json();
    const repos = await reposRes.json();
    if (!Array.isArray(repos)) throw new Error('Unexpected repos payload');

    const owned = repos.filter((r) => !r.fork);
    const stars = owned.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);
    const languageCounts = new Map();
    owned.forEach((r) => {
      if (r.language) languageCounts.set(r.language, (languageCounts.get(r.language) || 0) + 1);
    });
    const language = [...languageCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Python';
    const topRepo = [...owned].sort(
      (a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0),
    )[0];
    return {
      repos: user.public_repos,
      stars,
      followers: user.followers,
      language,
      topRepo: topRepo?.name || 'cleanvllm',
      topRepoStars: topRepo?.stargazers_count || 0,
    };
  } catch (error) {
    console.warn(`stats: live GitHub data unavailable (${error.message})`);
    return null;
  }
}

function monthLabel() {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(new Date())
    .toUpperCase();
}

function buildStats(theme, data, syncLabel) {
  const c = PALETTES[theme];
  const columns = [56, 245, 434, 623];
  const columnWidth = 167;
  const valueY = 132;
  const labelY = 151;

  const metrics = [
    { value: String(data.repos), label: 'PUBLIC REPOS' },
    { value: String(data.stars), label: 'STARS' },
    { value: String(data.followers), label: 'FOLLOWERS' },
    { value: data.language, label: 'PRIMARY LANGUAGE', small: true },
  ];

  const metricEls = metrics
    .map((m, i) => {
      const size = m.small ? 46 : 56;
      const value = text(TYPE.value, m.value, {
        x: columns[i],
        y: valueY,
        size,
        fill: c.text,
        tracking: -0.5,
      });
      const label = text(TYPE.monoMedium, m.label, {
        x: columns[i],
        y: labelY,
        size: 8.5,
        fill: c.dim,
        tracking: 1.55,
      });
      if (value.end > columns[i] + columnWidth - 12) {
        throw new Error(`stats: value ${m.value} overflows its column`);
      }
      return `${value.el}${label.el}`;
    })
    .join('');

  const verticals = columns
    .slice(1)
    .map((x, i) => {
      const lineX = columns[i] + columnWidth + (x - columns[i] - columnWidth) / 2;
      return `<line x1="${f(lineX)}" y1="84" x2="${f(lineX)}" y2="156" stroke="${
        c.line
      }" stroke-width="1" opacity=".8"/>`;
    })
    .join('');

  const header = `${square(PAD, 33, 4, c.accentGraphic)}${text(
    TYPE.monoMedium,
    'GITHUB / TELEMETRY',
    { x: PAD + 12, y: 39, size: 9, fill: c.dim, tracking: 1.75 },
  ).el}${text(TYPE.mono, syncLabel, {
    x: CONTENT_RIGHT,
    y: 39,
    size: 9,
    fill: c.dim,
    tracking: 1.6,
    anchor: 'right',
  }).el}`;

  const footerLabel = text(TYPE.monoMedium, 'MOST STARRED', {
    x: PAD,
    y: 189,
    size: 8.5,
    fill: c.dim,
    tracking: 1.6,
  });
  const repoName = text(TYPE.caption, data.topRepo, {
    x: PAD + footerLabel.width + 14,
    y: 190,
    size: 19,
    fill: c.text,
    tracking: 0,
  });
  const starCount = text(TYPE.monoMedium, String(data.topRepoStars), {
    x: CONTENT_RIGHT - 16,
    y: 190,
    size: 10,
    fill: c.accent,
    tracking: 0.6,
    anchor: 'right',
  });
  const star = `<path d="${starPath(CONTENT_RIGHT - 8, 186, 5)}" fill="${c.accent}"/>`;

  const title = `amu — GitHub telemetry`;
  const desc = `${data.repos} public repositories, ${data.stars} stars, ${data.followers} followers, ${data.language} as the primary language. Most-starred repository: ${data.topRepo} with ${data.topRepoStars} stars.`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${CARD_H}" viewBox="0 0 ${W} ${CARD_H}" role="img" aria-labelledby="stats-title stats-desc">
  <title id="stats-title">${esc(title)}</title>
  <desc id="stats-desc">${esc(desc)}</desc>
  <rect x=".5" y=".5" width="${W - 1}" height="${CARD_H - 1}" rx="18" fill="${
    c.plate
  }" stroke="${c.line}"/>
  ${header}
  ${rule(PAD, 58, CONTENT_RIGHT, c.line, 0.9)}
  ${verticals}
  ${metricEls}
  ${rule(PAD, 168, CONTENT_RIGHT, c.line, 0.9)}
  ${footerLabel.el}
  ${repoName.el}
  ${starCount.el}
  ${star}
</svg>`;
}

/* ------------------------------------------------------------------ */
/* Toolbox                                                            */
/* ------------------------------------------------------------------ */

const STACK = [
  { label: 'LANGUAGES', items: ['Python', 'C++', 'Solidity'] },
  { label: 'AI / ML', items: ['PyTorch', 'Hugging Face', 'vLLM', 'Kaggle', 'Jupyter'] },
  { label: 'SYSTEMS', items: ['Linux', 'CUDA', 'Docker', 'Git', 'CMake'] },
];

function buildToolbox(theme) {
  const c = PALETTES[theme];
  const columnX = [56, 320, 584];
  const labelY = 80;
  const firstItemY = 104;
  const lineHeight = 20;

  const groups = STACK.map((group, i) => {
    const label = text(TYPE.monoMedium, group.label, {
      x: columnX[i],
      y: labelY,
      size: 8.8,
      fill: c.dim,
      tracking: 1.8,
    });
    const items = group.items
      .map((item, index) =>
        text(TYPE.mono, item, {
          x: columnX[i],
          y: firstItemY + index * lineHeight,
          size: 13.5,
          fill: c.text,
          tracking: 0.1,
        }).el,
      )
      .join('');
    return `${label.el}${items}`;
  }).join('');

  const dividers = [296, 560]
    .map(
      (x) =>
        `<line x1="${x}" y1="72" x2="${x}" y2="190" stroke="${c.line}" stroke-width="1" opacity=".8"/>`,
    )
    .join('');

  const header = `${square(PAD, 33, 4, c.accentGraphic)}${text(
    TYPE.monoMedium,
    'STACK / TOOLBOX',
    { x: PAD + 12, y: 39, size: 9, fill: c.dim, tracking: 1.75 },
  ).el}${text(TYPE.mono, 'PYTHON-FIRST', {
    x: CONTENT_RIGHT,
    y: 39,
    size: 9,
    fill: c.dim,
    tracking: 1.6,
    anchor: 'right',
  }).el}`;

  const desc = STACK.map((g) => `${g.label}: ${g.items.join(', ')}`).join('. ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${CARD_H}" viewBox="0 0 ${W} ${CARD_H}" role="img" aria-labelledby="stack-title stack-desc">
  <title id="stack-title">amu — toolbox</title>
  <desc id="stack-desc">${esc(desc)}.</desc>
  <rect x=".5" y=".5" width="${W - 1}" height="${CARD_H - 1}" rx="18" fill="${
    c.plate
  }" stroke="${c.line}"/>
  ${header}
  ${rule(PAD, 58, CONTENT_RIGHT, c.line, 0.9)}
  ${dividers}
  ${groups}
</svg>`;
}

/* ------------------------------------------------------------------ */
/* Signature mark                                                     */
/* ------------------------------------------------------------------ */

function buildSignature(theme) {
  const c = PALETTES[theme];
  const center = W / 2;
  const mark = text(TYPE.mark, 'amu', {
    x: 0,
    y: 42,
    size: 26,
    fill: c.dim,
    tracking: 0.5,
  });
  const cursorW = 2;
  const gap = 9;
  const groupW = mark.width + gap + cursorW;
  const start = center - groupW / 2;
  const markEl = text(TYPE.mark, 'amu', {
    x: start,
    y: 42,
    size: 26,
    fill: c.dim,
    tracking: 0.5,
  });
  const cursorX = start + mark.width + gap;
  const y = 32;
  const lineY = 33;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${MARK_H}" viewBox="0 0 ${W} ${MARK_H}" role="img" aria-label="amu">

  ${rule(PAD, lineY, start - 28, c.line, 0.85)}
  ${rule(cursorX + 28, lineY, CONTENT_RIGHT, c.line, 0.85)}
  ${markEl.el}
  <rect class="cursor" x="${f(cursorX)}" y="24" width="${cursorW}" height="18" rx="1" fill="${c.accentGraphic}"/>
</svg>`;
}

/* ------------------------------------------------------------------ */
/* Writing + selected work                                            */
/* ------------------------------------------------------------------ */

const WRITING_SOURCE = path.join(ROOT, '.github', 'blog-posts.md');
const FEED_URL = 'https://rss.lilydjwg.me/zhihuzhuanlan/zefoa';
const CJK_STACK =
  "'Songti SC','Noto Serif CJK SC','Noto Serif SC','Source Han Serif SC','SimSun',serif";

const FALLBACK_POSTS = [
  {
    title: '深度强化学习（DRL）算法 2 —— PPO 之 GRPO 篇',
    url: 'https://zhuanlan.zhihu.com/p/78311742210',
  },
  {
    title: 'AI Infra 01 - Paged Attention：大语言模型推理的内存优化利器',
    url: 'https://zhuanlan.zhihu.com/p/1935459286135309179',
  },
  {
    title: '使用 vLLM Production Stack 快速在单卡上部署多个 Embedding 模型实例',
    url: 'https://zhuanlan.zhihu.com/p/1933293478537832220',
  },
  {
    title: 'cleanvllm: 从 0 到 1 构建一个 vLLM',
    url: 'https://zhuanlan.zhihu.com/p/1919829961650450929',
  },
  {
    title: 'GPU编程自学指南 - 03 分块矩阵乘法（Tiled）',
    url: 'https://zhuanlan.zhihu.com/p/1918791093283192915',
  },
  {
    title: 'GPU 编程自学指南',
    url: 'https://zhuanlan.zhihu.com/p/1895263262351815084',
  },
];

const PROJECTS = [
  {
    kind: 'OPEN SOURCE',
    name: 'cleanvllm',
    desc: 'a single-file vLLM to learn from',
    dest: 'REPO',
    href: 'https://github.com/amulil/cleanvllm',
    alt: 'cleanvllm — open-source single-file vLLM, on GitHub',
  },
  {
    kind: 'COMPETITION',
    name: 'FT-Data-Ranker 1B',
    desc: '8th place · 1B track',
    dest: 'REPO',
    href: 'https://github.com/amulil/FT-Data-Ranker-1B-No.8',
    alt: 'FT-Data-Ranker 1B — 8th place, on GitHub',
  },
  {
    kind: 'MODEL',
    name: 'tao-8k',
    desc: '',
    dest: 'HF',
    href: 'https://huggingface.co/amu/tao-8k',
    alt: 'tao-8k — Hugging Face model',
  },
  {
    kind: 'MODEL',
    name: 'dpo-phi2',
    desc: '',
    dest: 'HF',
    href: 'https://huggingface.co/amu/dpo-phi2',
    alt: 'dpo-phi2 — Hugging Face model',
  },
  {
    kind: 'MODEL',
    name: 'spin-phi2',
    desc: '',
    dest: 'HF',
    href: 'https://huggingface.co/amu/spin-phi2',
    alt: 'spin-phi2 — Hugging Face model',
  },
  {
    kind: 'MODEL',
    name: 't1-3B-grpo',
    desc: '',
    dest: 'HF',
    href: 'https://huggingface.co/Amu/t1-3B-grpo',
    alt: 't1-3B-grpo — Hugging Face model',
  },
];

const ROW_H = 58;

function decodeEntities(value) {
  return String(value)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function parsePosts() {
  let source = '';
  try {
    source = fs.readFileSync(WRITING_SOURCE, 'utf8');
  } catch {
    console.warn('writing: blog-posts.md not found, using built-in fallback');
    return FALLBACK_POSTS;
  }
  const posts = [];
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^\s*-\s*\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/);
    if (match) {
      posts.push({ title: decodeEntities(match[1]), url: decodeEntities(match[2]) });
    }
  }
  if (posts.length === 0) {
    console.warn('writing: blog-posts.md has no entries, using built-in fallback');
    return FALLBACK_POSTS;
  }
  return posts.slice(0, 6);
}

async function fetchPostDates() {
  const dates = new Map();
  try {
    const response = await fetch(FEED_URL, {
      headers: { 'User-Agent': 'amulil-profile-readme' },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`feed ${response.status}`);
    const xml = await response.text();
    for (const item of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const block = item[1];
      const link = decodeEntities((block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '');
      const title = decodeEntities((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
      const pubDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1];
      const parsed = pubDate ? new Date(pubDate) : null;
      if (link && parsed && !Number.isNaN(parsed.valueOf())) {
        const label = `${parsed.getUTCFullYear()}.${String(parsed.getUTCMonth() + 1).padStart(2, '0')}`;
        dates.set(link.trim(), label);
        if (title) dates.set(title.trim(), label);
      }
    }
  } catch (error) {
    console.warn(`writing: dates unavailable (${error.message})`);
  }
  return dates;
}

function estimateWidth(value, size) {
  let width = 0;
  for (const char of value) {
    const cp = char.codePointAt(0);
    if (/\s/.test(char)) width += size * 0.3;
    else if (cp >= 0x2e80 && cp <= 0x9fff) width += size;
    else if (cp >= 0xff00 && cp <= 0xffef) width += size;
    else if (cp >= 0x20000) width += size;
    else if (/[A-Z0-9]/.test(char)) width += size * 0.62;
    else width += size * 0.54;
  }
  return width * 1.02;
}

function dateFor(post, dates) {
  return dates.get(post.url) || dates.get(post.title);
}

function fitWritingTitle(title) {
  const limit = 676;
  let size = 16;
  while (size > 13.5 && estimateWidth(title, size) > limit) size -= 0.5;
  let display = title;
  if (estimateWidth(display, size) > limit) {
    while (display.length > 1 && estimateWidth(`${display}…`, size) > limit) {
      display = display.slice(0, -1);
    }
    display = `${display}…`;
  }
  return { display, size };
}

function arrowPath(x, y, color, size = 12) {
  return `<path d="M${f(x)} ${f(y)}L${f(x + size)} ${f(y - size)}M${f(x + size)} ${f(
    y - size,
  )}L${f(x + size - 5)} ${f(y - size)}M${f(x + size)} ${f(y - size)}L${f(x + size)} ${f(
    y - size + 5,
  )}" fill="none" stroke="${color}" stroke-width="1.4" stroke-linecap="square"/>`;
}

function buildWritingRow(post, index, theme, date) {
  const c = PALETTES[theme];
  const number = String(index + 1).padStart(2, '0');
  const { display, size } = fitWritingTitle(post.title);
  const title = `<text x="68" y="35" font-family="${CJK_STACK}" font-size="${f(
    size,
  )}" fill="${c.text}">${esc(display)}</text>`;
  const dateEl = date
    ? text(TYPE.mono, date, {
        x: 790,
        y: 34,
        size: 9,
        fill: c.dim,
        tracking: 1.2,
        anchor: 'right',
      }).el
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${ROW_H}" viewBox="0 0 ${W} ${ROW_H}" role="img" aria-label="${esc(
    post.title,
  )}">
  <title>${esc(post.title)}</title>
  ${square(12, 24, 4, c.accentGraphic)}
  ${text(TYPE.monoMedium, number, { x: 24, y: 34, size: 9.5, fill: c.dim, tracking: 1.2 }).el}
  ${title}
  ${dateEl}
  ${arrowPath(818, 37, c.accentGraphic)}
  ${rule(0, 57.5, W, c.line, 0.85)}
</svg>`;
}

function buildWorkRow(project, theme) {
  const c = PALETTES[theme];
  const kind = text(TYPE.monoMedium, project.kind, {
    x: 12,
    y: 34,
    size: 9.5,
    fill: c.dim,
    tracking: 1.5,
  });
  const name = text(TYPE.rowName, project.name, {
    x: 146,
    y: 36,
    size: 21,
    fill: c.text,
    tracking: -0.2,
  });
  if (name.end > 378) throw new Error(`selected work: name ${project.name} overflows`);
  const desc = project.desc
    ? text(TYPE.mono, project.desc, { x: 396, y: 34, size: 9.5, fill: c.dim, tracking: 0.1 })
    : null;
  if (desc && desc.end > 756) throw new Error(`selected work: description overflows`);
  const dest = text(TYPE.mono, project.dest, {
    x: 790,
    y: 34,
    size: 9.5,
    fill: c.dim,
    tracking: 1.2,
    anchor: 'right',
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${ROW_H}" viewBox="0 0 ${W} ${ROW_H}" role="img" aria-label="${esc(
    project.alt,
  )}">
  <title>${esc(project.alt)}</title>
  ${kind.el}${name.el}${desc ? desc.el : ''}${dest.el}${arrowPath(818, 37, c.accentGraphic)}
  ${rule(0, 57.5, W, c.line, 0.85)}
</svg>`;
}

function pictureRow({ href, dark, light, alt }) {
  return `<a href="${esc(href)}"><picture><source media="(prefers-color-scheme: dark)" srcset="${dark}"><img src="${light}" width="846" alt="${esc(
    alt,
  )}"></picture></a>`;
}

function writingBlock(posts, dates) {
  return posts
    .map((post, index) => {
      const number = String(index + 1).padStart(2, '0');
      const date = dateFor(post, dates);
      return pictureRow({
        href: post.url,
        dark: `./assets/writing/w-${number}-dark.svg`,
        light: `./assets/writing/w-${number}-light.svg`,
        alt: `${post.title}${date ? ` · ${date}` : ''} — read on Zhihu`,
      });
    })
    .join('\n');
}

function workBlock() {
  return PROJECTS.map((project, index) => {
    const number = String(index + 1).padStart(2, '0');
    return pictureRow({
      href: project.href,
      dark: `./assets/work/k-${number}-dark.svg`,
      light: `./assets/work/k-${number}-light.svg`,
      alt: project.alt,
    });
  }).join('\n');
}

function replaceGeneratedBlock(readme, key, content) {
  const start = `<!-- ${key}:START -->`;
  const end = `<!-- ${key}:END -->`;
  const startIndex = readme.indexOf(start);
  const endIndex = readme.indexOf(end);
  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
    throw new Error(`README.md is missing the ${key} markers`);
  }
  const before = readme.slice(0, startIndex + start.length);
  const after = readme.slice(endIndex);
  return `${before}\n${content.trim()}\n${after}`;
}

function writeRowAssets(posts, dates) {
  const writingDir = path.join(ASSETS, 'writing');
  const workDir = path.join(ASSETS, 'work');
  fs.rmSync(writingDir, { recursive: true, force: true });
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(writingDir, { recursive: true });
  fs.mkdirSync(workDir, { recursive: true });

  let count = 0;
  posts.forEach((post, index) => {
    const number = String(index + 1).padStart(2, '0');
    const date = dateFor(post, dates);
    for (const theme of ['dark', 'light']) {
      const file = path.join(writingDir, `w-${number}-${theme}.svg`);
      fs.writeFileSync(file, buildWritingRow(post, index, theme, date));
      count += 1;
    }
  });
  PROJECTS.forEach((project, index) => {
    const number = String(index + 1).padStart(2, '0');
    for (const theme of ['dark', 'light']) {
      const file = path.join(workDir, `k-${number}-${theme}.svg`);
      fs.writeFileSync(file, buildWorkRow(project, theme));
      count += 1;
    }
  });
  console.log(`  ${count} row SVGs (${posts.length} writing · ${PROJECTS.length} work)`);
}

/* ------------------------------------------------------------------ */
/* Main                                                               */
/* ------------------------------------------------------------------ */

function write(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
  console.log(`  ${path.relative(ROOT, file).padEnd(32)} ${(contents.length / 1024).toFixed(1)} KB`);
}

async function main() {
  fs.mkdirSync(ASSETS, { recursive: true });

  console.log('profile assets: hero');
  write(path.join(ASSETS, 'hero-dark.svg'), buildHero('dark'));
  write(path.join(ASSETS, 'hero-light.svg'), buildHero('light'));

  console.log('profile assets: stats');
  let data = await fetchStats();
  const dataFile = path.join(ASSETS, 'stats-data.json');
  if (data) {
    data.synced = monthLabel();
    fs.writeFileSync(dataFile, `${JSON.stringify(data, null, 2)}\n`);
  } else {
    try {
      data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
      console.log('  using cached stats-data.json');
    } catch {
      data = FALLBACK_STATS;
      console.log('  using built-in fallback stats');
    }
  }
  const syncLabel = data.synced || monthLabel();
  write(path.join(ASSETS, 'stats-dark.svg'), buildStats('dark', data, syncLabel));
  write(path.join(ASSETS, 'stats-light.svg'), buildStats('light', data, syncLabel));

  console.log('profile assets: toolbox + mark');
  write(path.join(ASSETS, 'toolbox-dark.svg'), buildToolbox('dark'));
  write(path.join(ASSETS, 'toolbox-light.svg'), buildToolbox('light'));
  write(path.join(ASSETS, 'signature-dark.svg'), buildSignature('dark'));
  write(path.join(ASSETS, 'signature-light.svg'), buildSignature('light'));

  console.log('profile content: writing + selected work');
  const posts = parsePosts();
  const dates = await fetchPostDates();
  writeRowAssets(posts, dates);
  const readmePath = path.join(ROOT, 'README.md');
  let readme = fs.readFileSync(readmePath, 'utf8');
  readme = replaceGeneratedBlock(readme, 'WRITING-CARDS', writingBlock(posts, dates));
  readme = replaceGeneratedBlock(readme, 'WORK-CARDS', workBlock());
  fs.writeFileSync(readmePath, readme);
  console.log('  README.md writing / work blocks refreshed');

  console.log('done.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
