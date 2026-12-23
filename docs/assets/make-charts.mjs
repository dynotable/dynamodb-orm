// Writes the benchmark charts in docs/assets from the numbers in docs/benchmarks.md.
// Run `node docs/assets/make-charts.mjs` after a new benchmark run, with the new medians below.
import {writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const LIB = 'dynotable-orm';
const SDK = 'hand-written AWS SDK';

// Median calls per second. `order`: the median ops/s of `pnpm bench --gate --json`. `small`: 1e6 over the
// median µs of `pnpm bench:competitors`, one run for all five libraries.
const figures = {
  order: {
    title: 'Calls per second on a 60-attribute schema — higher is better',
    notes: [
      'CPU only: a stub client, no network. Median of 20 rounds. dynamoose 4.2.0.',
      'Each panel has its own scale.'
    ],
    panels: [
      ['create', {[LIB]: 23377, [SDK]: 19792, dynamoose: 181}],
      ['get', {[LIB]: 104200, [SDK]: 72540, dynamoose: 194}],
      ['update', {[LIB]: 69043, [SDK]: 64575, dynamoose: 57.1}],
      ['query of 100 items', {[LIB]: 1037, [SDK]: 673, dynamoose: 2.82}]
    ]
  },
  small: {
    title: 'Calls per second on a 5-attribute schema — higher is better',
    notes: [
      'CPU only: a stub client, no network. One run of 10 rounds. dynamoose 4.2.0,',
      'ElectroDB 3.9.3, dynamodb-toolbox 2.11.1. Each panel has its own scale.'
    ],
    panels: [
      [
        'create',
        {
          [LIB]: 1e6 / 2.03,
          [SDK]: 1e6 / 1.58,
          dynamoose: 1e6 / 218,
          ElectroDB: 1e6 / 28.2,
          'dynamodb-toolbox': 1e6 / 10.9
        }
      ],
      [
        'get',
        {
          [LIB]: 1e6 / 0.988,
          [SDK]: 1e6 / 1.19,
          dynamoose: 1e6 / 205,
          ElectroDB: 1e6 / 19.9,
          'dynamodb-toolbox': 1e6 / 9.55
        }
      ],
      [
        'update',
        {
          [LIB]: 1e6 / 2.25,
          [SDK]: 1e6 / 1.26,
          dynamoose: 1e6 / 304,
          ElectroDB: 1e6 / 36.8,
          'dynamodb-toolbox': 1e6 / 16.5
        }
      ],
      [
        'query of 100 items',
        {
          [LIB]: 1e6 / 35.6,
          [SDK]: 1e6 / 26.7,
          dynamoose: 1e6 / 7430,
          ElectroDB: 1e6 / 158,
          'dynamodb-toolbox': 1e6 / 489
        }
      ]
    ]
  }
};

const themes = {
  light: {lib: '#2a78d6', other: '#8c959f', text: '#1f2328', muted: '#59636e', axis: '#d1d9e0'},
  dark: {lib: '#3987e5', other: '#6e7681', text: '#e6edf3', muted: '#9198a1', axis: '#3d444d'}
};

const W = 800;
const LABEL_W = 170;
const PLOT_R = W - 110;
const BAR_H = 20;
const ROW = 28;
const FONT = `font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif"`;

/** Three significant figures, with thousands separators: 24,200/s. */
const perSecond = (v) => `${Number(v.toPrecision(3)).toLocaleString('en-US')}/s`;

// A horizontal bar anchored at x0 with only its far end rounded (up to 4px).
function bar(x0, x1, y, h, fill) {
  const r = Math.min(4, (x1 - x0) / 2);
  return `<path d="M${x0} ${y}H${x1 - r}Q${x1} ${y} ${x1} ${y + r}V${y + h - r}Q${x1} ${y + h} ${x1 - r} ${y + h}H${x0}Z" fill="${fill}"/>`;
}

function chart({title, notes, panels}, c) {
  let b = `<text x="0" y="22" font-size="17" font-weight="600" fill="${c.text}">${title}</text>\n`;
  notes.forEach((line, i) => {
    b += `<text x="0" y="${46 + i * 18}" font-size="13" fill="${c.muted}">${line}</text>\n`;
  });
  let y = 46 + notes.length * 18 + 16;
  for (const [operation, values] of panels) {
    const entries = Object.entries(values);
    const max = Math.max(...entries.map(([, v]) => v));
    const x = (v) => LABEL_W + Math.max(2, ((PLOT_R - LABEL_W) * v) / max);
    b += `<text x="0" y="${y + 14}" font-size="14" font-weight="600" fill="${c.text}">${operation}</text>\n`;
    y += 24;
    const top = y;
    for (const [name, v] of entries) {
      const lib = name === LIB;
      b += `<text x="${LABEL_W - 10}" y="${y + 15}" font-size="13"${lib ? ' font-weight="600"' : ''} fill="${c.text}" text-anchor="end">${name}</text>
${bar(LABEL_W, x(v), y, BAR_H, lib ? c.lib : c.other)}
<text x="${x(v) + 8}" y="${y + 15}" font-size="13"${lib ? ' font-weight="600"' : ''} fill="${c.text}">${perSecond(v)}</text>\n`;
      y += ROW;
    }
    b += `<line x1="${LABEL_W}" y1="${top - 4}" x2="${LABEL_W}" y2="${y - ROW + BAR_H + 4}" stroke="${c.axis}" stroke-width="1"/>\n`;
    y += 14;
  }
  const height = y;
  const desc = panels
    .map(
      ([op, v]) =>
        `${op}: ${Object.entries(v)
          .map(([n, x]) => `${n} ${perSecond(x)}`)
          .join(', ')}`
    )
    .join('. ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${height}" viewBox="0 0 ${W} ${height}" role="img" aria-labelledby="t d" ${FONT}>
<title id="t">${title}</title>
<desc id="d">${desc}.</desc>
${b}</svg>
`;
}

for (const [mode, c] of Object.entries(themes)) {
  writeFileSync(join(here, `benchmark-order-${mode}.svg`), chart(figures.order, c));
  writeFileSync(join(here, `benchmark-small-${mode}.svg`), chart(figures.small, c));
}
