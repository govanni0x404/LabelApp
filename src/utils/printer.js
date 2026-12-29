// Conexión Bluetooth con la impresora y envío de lo que se imprime.
// El diseño de cada impresión está en escpos.js.

import { Buffer } from 'buffer';
import RNBluetoothClassic from 'react-native-bluetooth-classic';
import { PermissionsAndroid, Platform } from 'react-native';
import { getSettings, savePrinter } from './storage';
import { buildLabel, buildInventory, buildTestPage } from './escpos';

// ─── Cola: una impresión a la vez ─────────────────────────────────────────────

let PRINT_QUEUE = Promise.resolve();

function enqueue(task) {
  PRINT_QUEUE = PRINT_QUEUE.then(task, task);
  return PRINT_QUEUE;
}

// ─── Bluetooth ────────────────────────────────────────────────────────────────

async function ensureBluetoothReady() {
  if (Platform.OS !== 'android') return;

  const perms = Platform.Version >= 31
    ? [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
    : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];

  const results = await PermissionsAndroid.requestMultiple(perms);
  const denied = Object.values(results).some(v => v !== PermissionsAndroid.RESULTS.GRANTED);
  if (denied) throw new Error('Permisos de Bluetooth no otorgados.');

  const enabled = await RNBluetoothClassic.isBluetoothEnabled();
  if (!enabled) await RNBluetoothClassic.requestBluetoothEnabled();
}

function toList(devices) {
  return (devices ?? []).map(d => ({ id: d.address, name: d.name })).filter(d => d.id);
}

function mergeById(a, b) {
  const map = new Map();
  [...(a ?? []), ...(b ?? [])].forEach(d => {
    if (!d?.id) return;
    const prev = map.get(d.id);
    map.set(d.id, prev ? { ...prev, ...d, name: prev.name || d.name } : d);
  });
  return Array.from(map.values()).sort((x, y) => (x.name || '').localeCompare(y.name || ''));
}

export async function scanPrinters(onUpdate) {
  await ensureBluetoothReady();

  const bonded = toList(await RNBluetoothClassic.getBondedDevices());
  onUpdate?.(bonded);

  try {
    await RNBluetoothClassic.cancelDiscovery();
  } catch {}

  try {
    const merged = mergeById(bonded, toList(await RNBluetoothClassic.startDiscovery()));
    onUpdate?.(merged);
    return merged;
  } catch {
    return bonded;
  }
}

/**
 * ¿La impresora sigue conectada? Solo pregunta, no conecta ni pide permisos.
 * Sirve para mostrar el estado real en el inicio.
 */
export async function isPrinterConnected(deviceId) {
  if (!deviceId || Platform.OS === 'web') return false;
  try {
    return Boolean(await RNBluetoothClassic.isDeviceConnected(deviceId));
  } catch {
    return false;
  }
}

/**
 * Conecta con la impresora. Si YA está conectada, se usa esa conexión tal cual.
 * (Antes se desconectaba y reconectaba cada vez: por eso parecía que "se perdía" la conexión.)
 */
export async function connectPrinter(deviceId) {
  await ensureBluetoothReady();

  // 1) Ya conectada → se reutiliza
  try {
    const actual = await RNBluetoothClassic.getConnectedDevice(deviceId);
    if (actual && (await actual.isConnected?.())) return actual;
  } catch {}

  // 2) Emparejada pero sin conexión → conectar
  const bonded = await RNBluetoothClassic.getBondedDevices();
  let device = bonded.find(d => d.address === deviceId) ?? null;

  if (device) {
    await device.connect({ CONNECTION_TYPE: 'binary' });
  } else {
    // 3) No emparejada → emparejar y conectar
    try {
      await RNBluetoothClassic.pairDevice(deviceId);
    } catch {}
    device = await RNBluetoothClassic.connectToDevice(deviceId, { CONNECTION_TYPE: 'binary' });
  }

  try {
    await savePrinter({ id: deviceId, name: device?.name ?? null });
  } catch {}

  return device;
}

// "Reiniciar" (ESC @): no imprime nada. Sirve para saber si la conexión responde.
const SALUDO = Buffer.from([0x1b, 0x40]);

/**
 * Escribe los bytes. ANTES de empezar comprueba la conexión y, si se cayó, reconecta.
 * Si se corta a la mitad NO se reintenta: saldría una etiqueta a medias y otra completa.
 */
async function escribir(device, data) {
  let dev = device;
  try {
    await dev.write(SALUDO);
  } catch (e) {
    const id = device?.address ?? device?.id;
    if (!id) throw e;
    // Se cierra la conexión muerta para no volver a usarla
    try {
      await RNBluetoothClassic.disconnectFromDevice(id);
    } catch {}
    dev = await connectPrinter(id);
  }
  await dev.write(data);
  return dev;
}

async function imprimirCopias(device, data, copies, delayMs) {
  let dev = device;
  for (let i = 0; i < copies; i++) {
    try {
      dev = await escribir(dev, data);
    } catch {
      throw new Error(copies > 1
        ? `Se cortó la conexión con la impresora. Copias enviadas completas: ${i} de ${copies}. Revisa el papel antes de imprimir las que faltan.`
        : 'Se cortó la conexión con la impresora. Revisa el papel antes de imprimir de nuevo.');
    }
    if (delayMs && i < copies - 1) await new Promise(r => setTimeout(r, delayMs));
  }
  return true;
}

async function opcionesImpresion(opts) {
  const settings = await getSettings().catch(() => null);
  return {
    settings,
    lineWidth: settings?.paperSize === '80' ? 48 : 32,
    copies: Math.max(1, Number(opts?.copies ?? settings?.defaultCopies ?? 1) || 1),
    delayMs: Math.max(0, Number(opts?.delayMs ?? settings?.printDelayMs ?? 0) || 0),
  };
}

export async function printLabel(device, etiqueta, opts = {}) {
  return enqueue(async () => {
    const { settings, lineWidth, copies, delayMs } = await opcionesImpresion(opts);
    const data = buildLabel(etiqueta, { lineWidth, fields: settings?.fields, nutricionCfg: settings?.nutricion });
    return imprimirCopias(device, data, copies, delayMs);
  });
}

export async function printInventoryLabel(device, etiqueta, opts = {}) {
  return enqueue(async () => {
    const { copies, delayMs } = await opcionesImpresion(opts);
    return imprimirCopias(device, buildInventory(etiqueta, { lineWidth: 24 }), copies, delayMs);
  });
}

/** Imprime una página corta para comprobar la conexión. */
export async function printTestPage(device, nombre) {
  return enqueue(async () => {
    const { lineWidth } = await opcionesImpresion({ copies: 1 });
    await escribir(device, buildTestPage({ nombre, lineWidth }));
    return true;
  });
}
