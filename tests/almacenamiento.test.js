const { test } = require('node:test');
const assert = require('node:assert/strict');
const telefono = require('./telefono');

const titulos = async (t) => (await t.storage.getLabels()).map(l => l.titulo);
const ANTIGUAS = JSON.stringify([
  { id: '1', titulo: 'A', creadoEn: '2026-01-01' },
  { id: '2', titulo: 'B', creadoEn: '2026-01-02', vigente: false },
]);

test('pasa las etiquetas del formato antiguo sin perder ninguna', async () => {
  const t = telefono({ etiquetas_v1: ANTIGUAS });
  assert.deepEqual(await titulos(t), ['A']);
  assert.equal((await t.storage.getLabelById('2')).titulo, 'B');
  assert.equal(t.db.etiquetas_v1, undefined);
});

test('si algo falla, el historial antiguo queda intacto', async () => {
  const t = telefono({ etiquetas_v1: ANTIGUAS });
  t.fallaLeer = true;
  await assert.rejects(t.storage.saveLabel({ titulo: 'X' }));
  t.fallaLeer = false;
  t.fallaCopiar = true;
  await assert.rejects(t.storage.getLabels());
  assert.equal(t.db.etiquetas_v1, ANTIGUAS);
  t.fallaCopiar = false;
  assert.deepEqual(await titulos(t), ['A']);
});

test('borrar y volver a editar recupera la etiqueta', async () => {
  const t = telefono();
  const a = await t.storage.saveLabel({ titulo: 'A' });
  await t.storage.deleteLabel(a.id);
  assert.deepEqual(await titulos(t), []);
  await t.storage.updateLabel(a.id, { titulo: 'A2', vigente: true });
  assert.deepEqual(await titulos(t), ['A2']);
});

test('una etiqueta dañada no afecta a las demás', async () => {
  const t = telefono({ 'etiqueta:9': '{roto' });
  await t.storage.saveLabel({ titulo: 'A' });
  assert.deepEqual(await titulos(t), ['A']);
});

test('plantillas: si falla la lectura no se borran', async () => {
  const t = telefono();
  await t.storage.saveTemplate({ nombre: 'T' });
  t.fallaLeer = true;
  await assert.rejects(t.storage.saveTemplate({ nombre: 'U' }));
  t.fallaLeer = false;
  assert.equal((await t.storage.getTemplates()).length, 1);
});

test('papelera: recuperar y borrar para siempre', async () => {
  const t = telefono();
  const a = await t.storage.saveLabel({ titulo: 'A' });
  await t.storage.borrarEtiquetaDefinitivo(a.id); // no está en la papelera: no se borra
  assert.deepEqual(await titulos(t), ['A']);
  await t.storage.deleteLabel(a.id);
  assert.equal((await t.storage.getPapelera()).etiquetas.length, 1);
  await t.storage.restaurarEtiqueta(a.id);
  assert.deepEqual(await titulos(t), ['A']);
  await t.storage.deleteLabel(a.id);
  await t.storage.borrarEtiquetaDefinitivo(a.id);
  assert.equal(await t.storage.getLabelById(a.id), null);

  const p = await t.storage.saveTemplate({ nombre: 'P', data: {} });
  await t.storage.deleteTemplate(p.id);
  await t.storage.restaurarPlantilla(p.id);
  assert.equal((await t.storage.getTemplates()).length, 1);
  await t.storage.deleteTemplate(p.id);
  await t.storage.borrarPlantillaDefinitivo(p.id);
  assert.deepEqual(await t.storage.getPapelera(), { etiquetas: [], plantillas: [] });
});

test('inventario: guardar, editar y borrar sin mezclarse con las etiquetas', async () => {
  const t = telefono();
  const a = await t.storage.guardarInventario({ grupo: 'A' });
  await new Promise(r => setTimeout(r, 3));
  await t.storage.guardarInventario({ grupo: 'B' });
  await new Promise(r => setTimeout(r, 3));
  await t.storage.guardarInventario({ grupo: 'A2' }, a.id);
  assert.deepEqual((await t.storage.getInventario()).map(i => i.grupo), ['A2', 'B']);
  assert.deepEqual(await titulos(t), []);
  await t.storage.borrarInventario(a.id);
  assert.deepEqual((await t.storage.getInventario()).map(i => i.grupo), ['B']);
});
