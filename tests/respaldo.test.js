const { test } = require('node:test');
const assert = require('node:assert/strict');
const telefono = require('./telefono');

test('el respaldo pasa todo a un teléfono nuevo', async () => {
  const viejo = telefono({ labelapp_apikey: 'SECRETA', printer_v1: '{"id":"AA"}' });
  const a = await viejo.storage.saveLabel({ titulo: 'Pan', nombre: 'Campo', nutricion: { activa: true, valores: { sodio: '1.500' } } });
  await new Promise(r => setTimeout(r, 3));
  const b = await viejo.storage.saveLabel({ titulo: 'Borrada' });
  await viejo.storage.deleteLabel(b.id);
  await viejo.storage.saveTemplate({ nombre: 'P', data: { titulo: 'T' } });
  await viejo.storage.guardarInventario({ grupo: 'ACC-01', cantidad: '3' });
  await viejo.storage.saveSettings({ paperSize: '80' });
  const archivo = await viejo.cargar('respaldo.js').crearRespaldo();
  assert.ok(!archivo.includes('SECRETA') && !archivo.includes('"AA"'));

  const nuevo = telefono();
  const r = nuevo.cargar('respaldo.js');
  assert.deepEqual(await r.cargarRespaldo(r.leerRespaldo(archivo)), { etiquetas: 2, plantillas: 1, inventario: 1, configuracion: true });
  const [pan] = await nuevo.storage.getLabels();
  assert.equal(pan.nutricion.valores.sodio, '1.500');
  assert.equal((await nuevo.storage.getPapelera()).etiquetas.length, 1);
  assert.equal((await nuevo.storage.getTemplates())[0].data.titulo, 'T');
  assert.equal((await nuevo.storage.getInventario())[0].grupo, 'ACC-01');
  assert.equal((await nuevo.storage.getSettings()).paperSize, '80');
  assert.deepEqual(nuevo.avisos, [a.id]); // solo la vigente programa aviso
  // Cargarlo otra vez no duplica
  assert.deepEqual(await r.cargarRespaldo(r.leerRespaldo(archivo)), { etiquetas: 0, plantillas: 0, inventario: 0, configuracion: false });
});

test('cargar un respaldo no cambia lo que ya existe', async () => {
  const t = telefono();
  const a = await t.storage.saveLabel({ titulo: 'Original' });
  await t.storage.saveSettings({ paperSize: '58' });
  const r = t.cargar('respaldo.js');
  const archivo = await r.crearRespaldo();
  await t.storage.updateLabel(a.id, { titulo: 'Editada' });
  await r.cargarRespaldo(r.leerRespaldo(archivo.replace('"paperSize":"58"', '"paperSize":"80"')));
  assert.equal((await t.storage.getLabels())[0].titulo, 'Editada');
  assert.equal((await t.storage.getSettings()).paperSize, '58');
});

test('rechaza archivos ajenos y limpia datos raros', () => {
  const { leerRespaldo } = telefono().cargar('respaldo.js');
  ['hola', '[]', 'null', '{"etiquetas":[]}'].forEach(x => assert.throws(() => leerRespaldo(x), /no es un respaldo/));
  assert.throws(() => leerRespaldo('{"tipo":"respaldo-labelapp","formato":99}'), /más nueva/);
  const r = leerRespaldo(JSON.stringify({
    tipo: 'respaldo-labelapp', formato: 1,
    etiquetas: [null, 5, { titulo: 'sin id' }, { id: 7, titulo: { x: 1 }, precio: 1990, nutricion: { ingredientes: [] } }],
    plantillas: [{ id: 'p', data: null }],
  }));
  assert.equal(r.etiquetas.length, 1);
  assert.deepEqual([r.etiquetas[0].id, r.etiquetas[0].titulo, r.etiquetas[0].precio, r.etiquetas[0].nutricion.ingredientes], ['7', '', '1990', '']);
  assert.equal(r.plantillas[0].data.titulo, '');
  assert.deepEqual(r.inventario, []); // respaldo de la 1.5.0
});
