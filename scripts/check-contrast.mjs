// WCAG AA contrast verification for every KAIROS colour theme and mode.
// Reads the single source of truth (src/theme/tokens.ts) and fails if any text or accent pairing
// drops below 4.5:1. Run with `npm run check:contrast`.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const tokensPath = join(here, '..', 'src', 'theme', 'tokens.ts');
const source = readFileSync(tokensPath, 'utf8');

const START = '/* THEME_PALETTES_JSON_START */';
const END = '/* THEME_PALETTES_JSON_END */';
const startIndex = source.indexOf(START);
const endIndex = source.indexOf(END);
if (startIndex === -1 || endIndex === -1 || endIndex <= startIndex) {
  console.error('Could not locate THEME_PALETTES markers in src/theme/tokens.ts');
  process.exit(1);
}
const json = source.slice(startIndex + START.length, endIndex).trim();
const palettes = JSON.parse(json);

function luminance(hex) {
  const value = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(value)) throw new Error(`Invalid hex colour: ${hex}`);
  const channels = [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const AA = 4.5;
const failures = [];
let pairsChecked = 0;

for (const [themeId, modes] of Object.entries(palettes)) {
  for (const [mode, p] of Object.entries(modes)) {
    const checks = [
      ['text on background', p.text, p.background],
      ['text on card', p.text, p.card],
      ['secondary text on background', p.textSecondary, p.background],
      ['secondary text on card', p.textSecondary, p.card],
      ['muted text on background', p.muted, p.background],
      ['muted text on card', p.muted, p.card],
      ['text on accent', p.onAccent, p.accent],
      ['accent on background', p.accent, p.background],
      ['accent on card', p.accent, p.card],
      ['success on background', p.success, p.background],
      ['success on card', p.success, p.card],
      ['warning on background', p.warning, p.background],
      ['warning on card', p.warning, p.card],
      ['danger on background', p.danger, p.background],
      ['danger on card', p.danger, p.card],
      ['info on background', p.info, p.background],
      ['info on card', p.info, p.card],
    ];
    for (const [label, fg, bg] of checks) {
      pairsChecked += 1;
      const ratio = contrast(fg, bg);
      if (ratio < AA) {
        failures.push(`${themeId}/${mode}: ${label} is ${ratio.toFixed(2)}:1 (needs ${AA}:1) ${fg} on ${bg}`);
      }
    }
  }
}

// Verify the selectable full-screen clock accents against every theme surface.
const CLOCK_START = '/* CLOCK_COLORS_JSON_START */';
const CLOCK_END = '/* CLOCK_COLORS_JSON_END */';
const clockStartIndex = source.indexOf(CLOCK_START);
const clockEndIndex = source.indexOf(CLOCK_END);
if (clockStartIndex === -1 || clockEndIndex === -1 || clockEndIndex <= clockStartIndex) {
  console.error('Could not locate CLOCK_COLORS markers in src/theme/tokens.ts');
  process.exit(1);
}
const clockColors = JSON.parse(source.slice(clockStartIndex + CLOCK_START.length, clockEndIndex).trim());
for (const option of clockColors) {
  if (option.id === 'auto') continue;
  for (const [themeId, modes] of Object.entries(palettes)) {
    for (const [mode, p] of Object.entries(modes)) {
      const fg = option[mode];
      for (const [label, bg] of [
        ['background', p.background],
        ['card', p.card],
      ]) {
        pairsChecked += 1;
        const ratio = contrast(fg, bg);
        if (ratio < AA) {
          failures.push(
            `clock ${option.id}/${mode} on ${themeId}/${label} is ${ratio.toFixed(2)}:1 (needs ${AA}:1) ${fg} on ${bg}`,
          );
        }
      }
    }
  }
}

if (failures.length > 0) {
  console.error(`WCAG AA check failed (${failures.length} of ${pairsChecked} pairs):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(`WCAG AA contrast check passed: ${pairsChecked} colour pairings across ${Object.keys(palettes).length} themes × 2 modes are all ≥ ${AA}:1.`);
