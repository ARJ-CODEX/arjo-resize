'use strict';
const test = require('node:test');
const assert = require('node:assert');
const core = require('../src/core.js');
test('maxdim keeps aspect, never upscales by default', () => {
  assert.deepStrictEqual(core.computeTarget(4000, 3000, { mode: 'maxdim', maxDim: 1600 }),
    { width: 1600, height: 1200 });
  assert.deepStrictEqual(core.computeTarget(800, 600, { mode: 'maxdim', maxDim: 1600 }),
    { width: 800, height: 600 });
  assert.deepStrictEqual(core.computeTarget(800, 600, { mode: 'maxdim', maxDim: 1600, noUpscale: false }),
    { width: 1600, height: 1200 });
});
test('percent, width, height, exact box and stretch', () => {
  assert.deepStrictEqual(core.computeTarget(1000, 500, { mode: 'percent', percent: 25 }),
    { width: 250, height: 125 });
  assert.deepStrictEqual(core.computeTarget(1000, 500, { mode: 'width', width: 640 }),
    { width: 640, height: 320 });
  assert.deepStrictEqual(core.computeTarget(1000, 500, { mode: 'height', height: 100 }),
    { width: 200, height: 100 });
  assert.deepStrictEqual(core.computeTarget(1000, 500, { mode: 'exact', width: 400, height: 400 }),
    { width: 400, height: 200 });
  assert.deepStrictEqual(core.computeTarget(1000, 500,
    { mode: 'exact', width: 400, height: 400, keepAspect: false }), { width: 400, height: 400 });
});
test('extreme aspect and tiny images stay >= 1px', () => {
  const t = core.computeTarget(10000, 10, { mode: 'maxdim', maxDim: 100 });
  assert.strictEqual(t.width, 100); assert.ok(t.height >= 1);
  assert.deepStrictEqual(core.computeTarget(0, -5, {}), { width: 1, height: 1 });
});
test('settings are clamped, junk falls back', () => {
  const s = core.clampSettings({ mode: 'nope', format: 'exe', quality: 9999, percent: -3,
    background: 'red', watermarkPos: 'moon' });
  assert.strictEqual(s.mode, 'maxdim'); assert.strictEqual(s.format, 'jpeg');
  assert.strictEqual(s.quality, 100); assert.strictEqual(s.percent, 1);
  assert.strictEqual(s.background, '#14100d'); assert.strictEqual(s.watermarkPos, 'bottom-right');
});
test('output names: suffix, dims, extension, traversal stripped', () => {
  assert.strictEqual(core.outputName('photo.JPG', { format: 'webp' }, { width: 800, height: 600 }),
    'photo-resized-800x600.webp');
  assert.ok(!core.outputName('../../etc/passwd', {}, null).includes('/'));
  assert.strictEqual(core.outputName('a/b\\c:d.png', { suffix: '' }, null), 'a_b_c_d.jpg');
});
test('dedupe names case-insensitively', () => {
  assert.deepStrictEqual(core.dedupeNames(['a.jpg', 'A.jpg', 'a.jpg', 'b.png']),
    ['a.jpg', 'A (2).jpg', 'a (3).jpg', 'b.png']);
});
test('planBatch caps at 200 and dedupes outputs', () => {
  const items = Array.from({ length: 250 }, (_, i) => ({ name: 'x.png', width: 100, height: 50 }));
  const plan = core.planBatch(items, { mode: 'percent', percent: 50 });
  assert.strictEqual(plan.length, 200);
  assert.strictEqual(new Set(plan.map((p) => p.output.toLowerCase())).size, 200);
});
test('watermark layout positions and tile grid', () => {
  const br = core.watermarkLayout(1000, 800, 200, { watermarkPos: 'bottom-right' });
  assert.ok(br.positions[0].x > 500 && br.positions[0].y > 400);
  const tile = core.watermarkLayout(1200, 900, 150, { watermarkPos: 'tile' });
  assert.ok(tile.positions.length >= 4);
  assert.ok(tile.fontPx >= 10 && tile.alpha > 0 && tile.alpha <= 1);
});
test('validateFile and savings and formatBytes', () => {
  assert.ok(core.validateFile('a.txt', 10, 'text/plain'));
  assert.ok(core.validateFile('a.png', 0, 'image/png'));
  assert.ok(core.validateFile('a.png', 61 * 1024 * 1024, 'image/png'));
  assert.strictEqual(core.validateFile('a.png', 100, 'image/png'), null);
  assert.deepStrictEqual(core.savings(1000, 250), { bytes: 750, percent: 75 });
  assert.strictEqual(core.formatBytes(1536), '1.5 KB');
});
