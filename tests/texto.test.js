const { test } = require('node:test');
const assert = require('node:assert/strict');
const { paraBuscar, unirItems } = require('./cargar')()('texto.js');

test('busca sin tildes ni mayúsculas', () => {
  assert.ok(paraBuscar('Piñón', null, 'ÁCIDO').includes(paraBuscar(' acido ')));
});

test('el item escrito sin agregar no se pierde', () => {
  assert.equal(unirItems('a, b', ' c '), 'a, b, c');
  assert.equal(unirItems('', 'c, d'), 'c, d');
  assert.equal(unirItems('a', ''), 'a');
});
