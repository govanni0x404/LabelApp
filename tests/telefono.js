const crearCargador = require('./cargar');

// Teléfono de mentira: guarda en memoria y puede fallar al leer.
module.exports = function telefono(db = {}) {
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
  t.avisos = [];
  t.cargar = crearCargador({
    '@react-native-async-storage/async-storage': { __esModule: true, default: AsyncStorage },
    './supabase': { isSupabaseConfigured: false, supabase: null },
    './notifications': { scheduleExpiryNotification: async l => { t.avisos.push(l.id); return 'n1'; }, cancelNotification: async () => {} },
  });
  t.storage = t.cargar('storage.js');
  return t;
};
