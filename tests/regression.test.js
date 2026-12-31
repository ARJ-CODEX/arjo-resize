'use strict';
const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const core = require('../src/core.js');
const root = path.join(__dirname, '..'); const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
test('dedupe never emits a name twice', () => {
  assert.deepStrictEqual(core.dedupeNames(['a.png', 'a (2).png', 'a.png', 'A.PNG']),
    ['a.png', 'a (2).png', 'a (3).png', 'A (4).PNG']);
});
test('output pixels capped', () => {
  const t = core.computeTarget(20000, 20000, { mode: 'percent', percent: 400, noUpscale: false });
  assert.ok(t.width * t.height <= core.MAX_PIXELS + 20000, JSON.stringify(t));
});
test('packaging: afterPack 755/644, no Pro license, exact nav guard, no unused IPC', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.strictEqual(pkg.build.afterPack, 'scripts/after-pack.js');
  assert.match(read('scripts/after-pack.js'), /0o755/); assert.match(read('scripts/after-pack.js'), /0o644/);
  assert.ok(!/Pro license/.test(read('LICENSE')));
  assert.match(read('main.js'), /url !== INDEX_URL/);
  assert.ok(!/app:save-text|app:open-text|app:copy/.test(read('main.js')));
  assert.match(read('main.js'), /Invalid or too-large image data/);
});
