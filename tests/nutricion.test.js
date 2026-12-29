const { test } = require('node:test');
const assert = require('node:assert/strict');
const n = require('./cargar')()('nutrition.js');

test('lee números escritos a la chilena', () => {
  const casos = [
    ['1.500', 'mg', 1500], ['1,500', 'mg', 1500], ['1.234,5', 'mg', 1234.5], ['1500', 'mg', 1500],
    ['12.5', 'mg', 12.5], ['0,500', 'mg', 0.5], ['2,5', 'g', 2.5], ['1.500', 'g', 1.5],
    ['1.500', undefined, 1500], ['1.2.3', 'g', null], ['', 'mg', null],
  ];
  casos.forEach(([texto, unidad, esperado]) => assert.equal(n.num(texto, unidad), esperado, `"${texto}" ${unidad}`));
});

test('sellos: solo si se SUPERA el límite', () => {
  const sellos = (valores, porcionUnidad = 'g') => n.calcularSellos({ valores, porcionUnidad }).map(s => s.key);
  assert.deepEqual(sellos({ energia: '275', sodio: '400', azucares: '10', grasaSaturada: '4' }), []);
  assert.deepEqual(sellos({ energia: '276', sodio: '401', azucares: '10,1', grasaSaturada: '4,1' }),
    ['energia', 'azucares', 'grasaSaturada', 'sodio']);
  assert.deepEqual(sellos({ energia: '70', sodio: '100', azucares: '5', grasaSaturada: '3' }, 'ml'), []);
  assert.deepEqual(sellos({ energia: '71' }, 'ml'), ['energia']);
  assert.deepEqual(sellos({ sodio: '1.500' }), ['sodio']);
});

test('avisa de los números que no se entienden', () => {
  assert.deepEqual(n.valoresInvalidos({ valores: { sodio: '1.2.3', energia: '5' } }), ['Sodio']);
});
