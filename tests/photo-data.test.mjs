import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHOTO_DATA } from '../assets/js/photo-data.js';

const hashTree = (directory) => {
  const entries = [];
  const walk = (path) => {
    for (const item of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(path, item.name);
      if (item.isDirectory()) walk(full);
      else entries.push([full, createHash('sha256').update(readFileSync(full)).digest('hex')]);
    }
  };
  walk(directory);
  return entries;
};

test('photo manifest is complete and deployable', () => {
  assert.equal(PHOTO_DATA.length, 217);
  for (const photo of PHOTO_DATA) {
    assert.match(photo.id, /^[a-z0-9-]+$/);
    assert.ok(['光影', '形式', '表面', '风光', '建筑', '陌生人', '生物'].includes(photo.category));
    assert.ok(photo.title.length > 0);
    assert.ok(photo.alt.length > 0);
    assert.match(photo.thumbnailSrc, /^\.\/assets\/photos\/thumbnails\/.+\.webp$/);
    assert.match(photo.fullSrc, /^\.\/assets\/photos\/full\/.+\.webp$/);
    assert.equal(photo.src, photo.fullSrc);
    assert.ok(Number.isInteger(photo.width) && photo.width > 0);
    assert.ok(Number.isInteger(photo.height) && photo.height > 0);
    assert.equal(photo.src.includes('/Users/'), false);
    assert.equal(existsSync(new URL(`../${photo.thumbnailSrc.replace('./', '')}`, import.meta.url)), true);
    assert.equal(existsSync(new URL(`../${photo.fullSrc.replace('./', '')}`, import.meta.url)), true);
    for (const sourceSet of [photo.thumbnailSrcSet, photo.fullSrcSet]) {
      for (const candidate of sourceSet.split(',')) {
        const url = candidate.trim().split(/\s+/)[0];
        assert.equal(existsSync(new URL(`../${url.replace('./', '')}`, import.meta.url)), true);
      }
    }
    assert.match(photo.thumbnailSrcSet, /-240\.webp 240w, .*-360\.webp 360w, .*-480\.webp 480w$/);
    assert.match(photo.fullSrcSet, /-1000\.webp 1000w, .*-1400\.webp 1400w$/);
  }
});

test('optimized photography assets stay within deployment budgets', () => {
  const thumbnails = PHOTO_DATA.map((photo) => new URL(`../${photo.thumbnailSrc.replace('./', '')}`, import.meta.url));
  const full = PHOTO_DATA.map((photo) => new URL(`../${photo.fullSrc.replace('./', '')}`, import.meta.url));
  const thumbnailSizes = thumbnails.map((file) => statSync(file).size);
  const total = [...thumbnails, ...full].reduce((sum, file) => sum + statSync(file).size, 0);
  assert.ok(Math.max(...thumbnailSizes) <= 250_000, `largest thumbnail is ${Math.max(...thumbnailSizes)} bytes`);
  assert.ok(total <= 110_000_000, `optimized photo total is ${total} bytes`);
  const gridThumbnails = PHOTO_DATA.map((photo) => new URL(`../${photo.thumbnailSrc.replace('./', '')}`, import.meta.url));
  const gridTotal = gridThumbnails.reduce((sum, file) => sum + statSync(file).size, 0);
  assert.ok(gridTotal <= 6_000_000, `360px grid thumbnails total is ${gridTotal} bytes`);
});

test('dated photos are newest first and undated photos come last', () => {
  const dated = PHOTO_DATA.filter((photo) => photo.date);
  const undatedIndex = PHOTO_DATA.findIndex((photo) => photo.date === null);
  assert.deepEqual(dated, [...dated].sort((a, b) => b.date.localeCompare(a.date)));
  assert.ok(undatedIndex === -1 || PHOTO_DATA.slice(undatedIndex).every((photo) => photo.date === null));
});

test('newest three match verified source metadata', () => {
  assert.deepEqual(
    PHOTO_DATA.filter((photo) => photo.date).slice(0, 3).map((photo) => photo.title),
    ['2026.05.11-树桩新枝', '2026.05.11-大树', '2026.05.11-河滩石'],
  );
});

test('asset preparation never changes source references', () => {
  const referenceDirectory = fileURLToPath(new URL('../参考', import.meta.url));
  const sourceRoot = mkdtempSync(join(tmpdir(), 'personal-site-source-'));
  const outputRoot = mkdtempSync(join(tmpdir(), 'personal-site-assets-'));
  copyFileSync(join(referenceDirectory, '证件照.png'), join(sourceRoot, '证件照.png'));
  for (const category of ['光影', '形式', '表面', '风光', '建筑', '陌生人', '生物']) {
    const sourceCategory = join(referenceDirectory, 'photos', category);
    const targetCategory = join(sourceRoot, 'photos', category);
    mkdirSync(targetCategory, { recursive: true });
    const sample = readdirSync(sourceCategory).find((name) => /\.(?:png|jpe?g|heic)$/i.test(name));
    assert.ok(sample, `${category} needs a source fixture`);
    copyFileSync(join(sourceCategory, sample), join(targetCategory, sample));
  }
  const before = hashTree(sourceRoot);
  copyFileSync(fileURLToPath(new URL('../photography.html', import.meta.url)), join(outputRoot, 'photography.html'));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/prepare-assets.mjs', import.meta.url))], {
      env: {
        ...process.env,
        ASSET_OUTPUT_ROOT: outputRoot,
        ASSET_SOURCE_ROOT: sourceRoot,
      },
    });
    assert.deepEqual(hashTree(sourceRoot), before);
  } finally {
    rmSync(outputRoot, { recursive: true, force: true });
    rmSync(sourceRoot, { recursive: true, force: true });
  }
});
