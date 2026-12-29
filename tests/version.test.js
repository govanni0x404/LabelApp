const { test } = require('node:test');
const assert = require('node:assert/strict');

test('la versión es la misma en todos los archivos', () => {
  const { version } = require('../app.json').expo;
  assert.equal(require('../package.json').version, version);
  assert.equal(require('../package-lock.json').version, version);
});
