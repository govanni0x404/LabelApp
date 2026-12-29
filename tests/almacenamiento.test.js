const { test } = require('node:test');
const assert = require('node:assert/strict');
const crearCargador = require('./cargar');

// Teléfono de mentira: guarda en memoria y puede fallar al leer.
function telefono(db = {}) {
  const t = { db, fallaLeer: false, fallaCopiar: false };
  const leer = () => { if (t.fallaLeer) throw new Error('Row too big'); };
  const AsyncStorage = {
    getItem: async k => { leer(); return db[k] ?? null; },
    setItem: async (k, v) => { db[k] = v; },
    removeItem: async k => { delete db[k]; },
    getAllKeys: async () => { leer(); return Object.keys(db); },
    multiGet: async ks => ks.map(k => [k, db[k] ?? null]),
    multiSet: async pares => {
      if (t.fallaCopiar) throw new Error('lleno');
      pares.forEach(([k, v]) => { db[k] = v; });
    },
  };
  t.storage = crearCargador({
    '@react-native-async-storage/async-storage': { __esModule: true, default: AsyncStorage },
    './supabase': { isSupabaseConfigured: false, supabase: null },
    './notifications': { scheduleExpiryNotification: async () => 'n1', cancelNotification: async () => {} },
  })('storage.js');
  return t;
}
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
