#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = resolve(ROOT, 'src');
const OUT_FILE = resolve(ROOT, 'index.html');

const MODULES = [
  'raster-cache.mjs',
  'view.mjs',
  'rng.mjs',
  'items.mjs',
  'sustain.mjs',
  'item-guidance.mjs',
  'comparison.mjs',
  'icons.mjs',
  'world-items.mjs',
  'illustrated-loot-assets.mjs',
  'illustrated-items.mjs',
  'loadout-ui.mjs',
  'gear-inspection.mjs',
  'presentation.mjs',
  'arrival-presentation.mjs',
  'codex-ui.mjs',
  'campaign.mjs',
  'encounters.mjs',
  'elites.mjs',
  'gloam-light.mjs',
  'combat-art.mjs',
  'combat-feedback.mjs',
  'music.mjs',
  'floor.mjs',
  'gothic-materials.mjs',
  'gothic-props.mjs',
  'gloam-ascent-art.mjs',
  'illustrated-world.mjs',
  'illustrated-monuments.mjs',
  'gloam-world-art.mjs',
  'scenery.mjs',
  'cathedral-architecture.mjs',
  'ascent.mjs',
  'camp-painted-art.mjs',
  'camp-ground-art.mjs',
  'sanctuary.mjs',
  'magic.mjs',
  'path.mjs',
  'identities.mjs',
  'save.mjs',
  'economy.mjs',
  'relics.mjs',
  'reward-ui.mjs',
  'market-ui.mjs',
  'sprites.mjs',
  'illustrated-actors.mjs',
  'loot.mjs',
  'game.js',
];

const MIME_TYPES = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

const ASSET_TOKEN_RE = /'__ASSET_DATA_URI__:([^']+)'/g;

function embedAssets(source) {
  return source.replace(ASSET_TOKEN_RE, (_match, relPath) => {
    const filePath = resolve(ROOT, relPath);
    const mime = MIME_TYPES[extname(filePath).toLowerCase()];
    if (!mime) {
      throw new Error(`Unsupported embedded asset extension for ${relPath}`);
    }
    const encoded = readFileSync(filePath).toString('base64');
    return `'data:${mime};base64,${encoded}'`;
  });
}

function buildHtml() {
  const template = readFileSync(resolve(SRC_DIR, 'index.html'), 'utf8');
  const styles = readFileSync(resolve(SRC_DIR, 'styles.css'), 'utf8').replace(/\n$/, '');
  const scripts = MODULES.map((name) => {
    const raw = readFileSync(resolve(SRC_DIR, name), 'utf8');
    return `// --- ${name} ---\n${embedAssets(raw)}`;
  }).join('\n\n');

  return template
    .replace('/* __GLOAMVAULT_STYLES__ */', () => styles)
    .replace('/* __GLOAMVAULT_SCRIPTS__ */', () => scripts);
}

const built = buildHtml();
const checkOnly = process.argv.includes('--check');

if (checkOnly) {
  const existing = readFileSync(OUT_FILE, 'utf8');
  if (existing !== built) {
    console.error('index.html is out of sync with src/ and assets/. Run `node build.mjs`.');
    process.exit(1);
  }
  console.log(`index.html matches build output (${built.length.toLocaleString()} chars).`);
} else {
  writeFileSync(OUT_FILE, built, 'utf8');
  console.log(`Built index.html (${built.length.toLocaleString()} chars) from ${MODULES.length} modules.`);
}
