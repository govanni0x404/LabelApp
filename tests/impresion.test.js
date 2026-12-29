const { test } = require('node:test');
const assert = require('node:assert/strict');
const crearCargador = require('./cargar');
const e = crearCargador()('escpos.js');

const visible = (buf) => buf.toString('latin1').replace(/\x1b[@2]/g, '').replace(/\x1b[\s\S][\s\S]/g, '');

test('precio y símbolos', () => {
  assert.equal(e.formatPrecio('1990'), '$1.990');
  assert.equal(e.formatPrecio('1990,5'), '$1.990,5');
  assert.equal(e.formatPrecio('1.990'), '$1.990');
  assert.equal(e.limpiarTexto('Piñón 5€ “rico” • 4°C 🎉½'), 'Pinon 5EUR "rico" * 4oC 1/2');
});

test('las filas llenan justo el ancho del papel', () => {
  [32, 48].forEach(W => {
    const texto = visible(e.buildLabel({ id: '1', titulo: 'T', nombre: 'N', cantidad: '5 €' }, { lineWidth: W }));
    assert.equal(texto.split('\n').find(l => l.includes('Cantidad')).length, W);
  });
});

test('inventario: cabe en 30 mm y avanza 33 mm por copia', () => {
  const largo = 'X'.repeat(28);
  [{}, { titulo: largo, grupo: largo, serial: largo, descripcion: `palabra ${largo} ${largo}`, ubicacion: largo, cantidad: '999999', fecha: '01/01/2026', footer: largo }].forEach(datos => {
    const b = e.buildInventory(datos);
    let renglon = 30;
    let alto = 0;
    for (let i = 0; i < b.length; i++) {
      if (b[i] === 0x0a) alto += renglon;
      if (b[i] !== 0x1b) continue;
      const cmd = b[i + 1];
      if (cmd === 0x33) renglon = b[i + 2];
      if (cmd === 0x4a) {
        assert.ok(alto <= 30 * 8, `contenido de ${alto / 8} mm`);
        alto += b[i + 2];
      }
      i += cmd === 0x40 || cmd === 0x32 ? 1 : 2;
    }
    assert.equal(alto, 33 * 8);
  });
});

// Impresora de mentira. fallas: en qué escrituras (1, 2, 3…) se corta la conexión.
function impresora(fallas = []) {
  const p = { escrituras: 0, etiquetas: 0, conexiones: 0, viva: true };
  const device = {
    address: 'AA',
    name: 'Falsa',
    isConnected: async () => p.viva,
    connect: async () => { p.viva = true; p.conexiones += 1; },
    write: async (data) => {
      p.escrituras += 1;
      if (fallas.includes(p.escrituras)) throw new Error('cortada');
      if (data.length > 2) p.etiquetas += 1;
    },
  };
  p.device = device;
  p.api = crearCargador({
    'react-native-bluetooth-classic': {
      __esModule: true,
      default: {
        isBluetoothEnabled: async () => true,
        getConnectedDevice: async () => { if (!p.viva) throw new Error('no'); return device; },
        getBondedDevices: async () => [device],
        disconnectFromDevice: async () => { p.viva = false; },
      },
    },
    'react-native': { Platform: { OS: 'ios' }, PermissionsAndroid: {} },
    './storage': { getSettings: async () => ({ paperSize: '58', printDelayMs: 0 }), savePrinter: async () => {} },
  })('printer.js');
  return p;
}
const ETIQUETA = { id: '1', titulo: 'T', nombre: 'N' };

test('imprime todas las copias', async () => {
  const p = impresora();
  await p.api.printLabel(p.device, ETIQUETA, { copies: 3 });
  assert.equal(p.etiquetas, 3);
});

test('si la conexión estaba caída, reconecta e imprime una sola vez', async () => {
  const p = impresora([1]);
  await p.api.printLabel(p.device, ETIQUETA, { copies: 1 });
  assert.deepEqual([p.conexiones, p.etiquetas], [1, 1]);
});

test('si se corta a la mitad no repite, y dice cuántas salieron', async () => {
  const p = impresora([4]); // saludo, copia 1, saludo, copia 2 (se corta)
  await assert.rejects(p.api.printLabel(p.device, ETIQUETA, { copies: 3 }), /1 de 3/);
  assert.equal(p.etiquetas, 1);
  await p.api.printLabel(p.device, ETIQUETA, { copies: 1 }); // la cola sigue funcionando
  assert.equal(p.etiquetas, 2);
});
