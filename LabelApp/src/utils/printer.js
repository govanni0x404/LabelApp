import { Buffer } from 'buffer';
import RNBluetoothClassic from 'react-native-bluetooth-classic';
import { PermissionsAndroid, Platform } from 'react-native';
import QRCode from 'qrcode';
import { getSettings, savePrinter } from './storage';

// ─── ESC/POS Commands ─────────────────────────────────────────────────────────

const ESC = 0x1B;
const GS  = 0x1D;

const CMD = {
  INIT:         [ESC, 0x40],
  ALIGN_LEFT:   [ESC, 0x61, 0x00],
  ALIGN_CENTER: [ESC, 0x61, 0x01],
  BOLD_ON:      [ESC, 0x45, 0x01],
  BOLD_OFF:     [ESC, 0x45, 0x00],
  FONT_NORMAL:  [ESC, 0x21, 0x00],
  FONT_LARGE:   [ESC, 0x21, 0x30],
  FEED_LINE:    [0x0A],
  FEED_3:       [ESC, 0x64, 0x03],
  CUT:          [GS,  0x56, 0x41, 0x00],
};

const DEFAULT_LINE_WIDTH = 32;
const DEFAULT_SEPARATOR = '-'.repeat(DEFAULT_LINE_WIDTH) + '\n';
const QR_PREFIX = 'LBLAPP1:';
const QR_PREFIX_ID = 'LBLAPP2:';

function toBytes(str) {
  const s = String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return Array.from(Buffer.from(s, 'latin1'));
}

function trunc(value, maxLen) {
  const s = String(value ?? '');
  if (!maxLen || s.length <= maxLen) return s;
  return s.slice(0, maxLen);
}

function wrapTextByWords(text, width) {
  const w = Math.max(10, Number(width) || DEFAULT_LINE_WIDTH);
  const src = String(text ?? '');
  const paragraphs = src.split(/\r?\n/);
  const out = [];

  paragraphs.forEach((p, idx) => {
    const words = p.trim().split(/\s+/).filter(Boolean);
    let line = '';

    words.forEach(word => {
      if (!line) {
        line = word;
        return;
      }
      if ((line.length + 1 + word.length) <= w) {
        line = `${line} ${word}`;
        return;
      }
      out.push(line);
      line = word;
    });

    if (line) out.push(line);
    if (idx < paragraphs.length - 1) out.push('');
  });

  return out.length ? out : [''];
}

function padRight(value, width) {
  const w = Math.max(0, Number(width) || 0);
  return trunc(String(value ?? ''), w).padEnd(w, ' ');
}

function compactLabel(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

let PRINT_QUEUE = Promise.resolve();

function enqueue(task) {
  PRINT_QUEUE = PRINT_QUEUE.then(task, task);
  return PRINT_QUEUE;
}

function buildQrPayload(e) {
  if (e?.id) return `${QR_PREFIX_ID}${String(e.id)}`;
  const payload = {
    titulo: trunc(e.titulo, 48),
    nombre: trunc(e.nombre, 72),
    descripcion: trunc(e.descripcion, 160),
    items: trunc(e.items, 160),
    precio: trunc(e.precio, 24),
    cantidad: trunc(e.cantidad, 24),
    fechaCreacion: trunc(e.fechaCreacion, 24),
    fechaVencimiento: trunc(e.fechaVencimiento, 24),
  };
  const json = JSON.stringify(payload);
  const b64 = Buffer.from(json, 'utf8').toString('base64');
  return `${QR_PREFIX}${b64}`;
}

function buildQrRasterImage(data, { scale = 4, marginModules = 4 } = {}) {
  const qr = QRCode.create(String(data ?? ''), { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const margin = Math.max(0, Number(marginModules) || 4);
  const s = Math.max(1, Math.min(16, Number(scale) || 4));

  const totalModules = size + margin * 2;
  const widthPx = totalModules * s;
  const heightPx = widthPx;
  const widthBytes = Math.ceil(widthPx / 8);

  const bytes = [];
  const getModule = (mx, my) => {
    if (mx < 0 || my < 0 || mx >= size || my >= size) return false;
    return !!qr.modules.get(mx, my);
  };

  for (let y = 0; y < heightPx; y++) {
    for (let xb = 0; xb < widthBytes; xb++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = xb * 8 + bit;
        const mx = Math.floor(x / s) - margin;
        const my = Math.floor(y / s) - margin;
        const isBlack = getModule(mx, my);
        if (isBlack) byte |= (0x80 >> bit);
      }
      bytes.push(byte);
    }
  }

  const xL = widthBytes & 0xff;
  const xH = (widthBytes >> 8) & 0xff;
  const yL = heightPx & 0xff;
  const yH = (heightPx >> 8) & 0xff;

  return [GS, 0x76, 0x30, 0x00, xL, xH, yL, yH, ...bytes];
}

function buildESCPOS(e, opts = {}) {
  const lineWidth = Math.max(16, Number(opts.lineWidth) || DEFAULT_LINE_WIDTH);
  const sep = '-'.repeat(lineWidth) + '\n';
  const fields = opts.fields ?? null;

  const items = e.items
    ? e.items.split(',').map(i => i.trim()).filter(Boolean)
    : [];

  const bytes = [];
  const add = (...chunks) => chunks.forEach(chunk => {
    if (Array.isArray(chunk)) bytes.push(...chunk);
    else if (typeof chunk === 'string') bytes.push(...toBytes(chunk));
  });

  add(CMD.INIT);
  add(CMD.ALIGN_CENTER);
  add(CMD.FONT_LARGE, CMD.BOLD_ON);
  add(`${e.titulo}\n`);
  add(CMD.FONT_NORMAL, CMD.BOLD_OFF);
  add(CMD.BOLD_ON);
  add(`${e.nombre}\n`);
  add(CMD.BOLD_OFF);
  add(sep);

  const printDescripcion = (fields?.descripcion?.enabled !== false);
  const printItems = (fields?.items?.enabled !== false);
  const printPrecio = (fields?.precio?.enabled !== false);
  const printCantidad = (fields?.cantidad?.enabled !== false);

  if (printDescripcion && e.descripcion) {
    add(CMD.ALIGN_LEFT);
    wrapTextByWords(e.descripcion, lineWidth).forEach(line => {
      add(`${line}\n`);
    });
    add(CMD.FEED_LINE);
  }

  if (printItems && items.length) {
    add(CMD.ALIGN_LEFT);
    items.forEach(item => {
      add(`  - ${item}`);
      add(CMD.FEED_LINE);
    });
    add(CMD.FEED_LINE);
  }

  const labelPrecio = String(fields?.precio?.label ?? 'Precio');
  const labelCantidad = String(fields?.cantidad?.label ?? 'Cantidad');
  const labelCreacion = String(fields?.fechaCreacion?.label ?? 'Creacion');
  const labelVence = String(fields?.fechaVencimiento?.label ?? 'Vencimien');

  add(sep);
  if (printPrecio && e.precio)   add(`${labelPrecio}:    $${e.precio}\n`);
  if (printCantidad && e.cantidad) add(`${labelCantidad}:  ${e.cantidad}\n`);
  add(sep);

  add(`${labelCreacion}:  ${e.fechaCreacion}\n`);
  if (e.fechaVencimiento) add(`${labelVence}: ${e.fechaVencimiento}\n`);

  add(CMD.FEED_LINE);
  add(CMD.ALIGN_CENTER);
  const qrScale = lineWidth >= 40 ? 5 : 4;
  add(buildQrRasterImage(buildQrPayload(e), { scale: qrScale, marginModules: 4 }));
  add(CMD.FEED_3);
  add(CMD.CUT);

  return Buffer.from(bytes);
}

function buildInventoryPreviewText(data) {
  const title = compactLabel(data?.titulo || 'INVENTARIO');
  const grupo = compactLabel(data?.grupo);
  const serial = compactLabel(data?.serial);
  const descripcion = compactLabel(data?.descripcion);
  const ubicacion = compactLabel(data?.ubicacion);
  const cantidad = compactLabel(data?.cantidad);
  const fecha = compactLabel(data?.fecha);
  const footer = compactLabel(data?.footer || 'CONTROL INTERNO');

  return [
    title,
    `[          ]`,
    `Grupo: ${grupo}`,
    `Serie: ${serial}`,
    `Descripcion: ${descripcion}`,
    `Ubicacion: ${ubicacion}`,
    `Cantidad: ${cantidad}`,
    `Fecha: ${fecha}`,
    footer,
  ].filter(Boolean).join('\n');
}

function buildInventoryESCPOS(data, opts = {}) {
  const lineWidth = Math.max(24, Math.min(32, Number(opts.lineWidth) || 24));
  const boxInnerWidth = 10;
  const boxBorder = `+${'-'.repeat(boxInnerWidth)}+\n`;
  const boxBody = `|${' '.repeat(boxInnerWidth)}|\n`;
  const title = compactLabel(data?.titulo || 'INVENTARIO');
  const grupo = compactLabel(data?.grupo);
  const serial = compactLabel(data?.serial);
  const descripcion = wrapTextByWords(`Descripcion: ${compactLabel(data?.descripcion)}`, lineWidth).slice(0, 2);
  const ubicacion = compactLabel(data?.ubicacion);
  const cantidad = compactLabel(data?.cantidad);
  const fecha = compactLabel(data?.fecha);
  const footer = compactLabel(data?.footer || 'CONTROL INTERNO');
  const ubicacionLines = wrapTextByWords(`Ubicacion: ${ubicacion}`, lineWidth).slice(0, 2);

  const bytes = [];
  const add = (...chunks) => chunks.forEach(chunk => {
    if (Array.isArray(chunk)) bytes.push(...chunk);
    else if (typeof chunk === 'string') bytes.push(...toBytes(chunk));
  });

  add(CMD.INIT);
  add(CMD.ALIGN_CENTER);
  add(CMD.FONT_LARGE, CMD.BOLD_ON);
  add(`${trunc(title, 18)}\n`);
  add(CMD.FONT_NORMAL, CMD.BOLD_OFF);
  add(CMD.ALIGN_LEFT);
  add(boxBorder);
  add(boxBody);
  add(boxBody);
  add(boxBorder);
  add(`${padRight(`Grupo: ${grupo}`, lineWidth)}\n`);
  add(`${padRight(`Serie: ${serial}`, lineWidth)}\n`);
  descripcion.forEach(line => add(`${padRight(line, lineWidth)}\n`));
  ubicacionLines.forEach(line => add(`${padRight(line, lineWidth)}\n`));
  add(`${padRight(`Cantidad: ${cantidad}`, lineWidth)}\n`);
  add(`${padRight(`Fecha: ${fecha}`, lineWidth)}\n`);
  add(CMD.FEED_LINE);
  add(CMD.ALIGN_CENTER);
  add(CMD.BOLD_ON);
  add(`${trunc(footer, lineWidth)}\n`);
  add(CMD.BOLD_OFF);
  add(CMD.FEED_3);
  add(CMD.CUT);

  return Buffer.from(bytes);
}

export function buildPreviewText(e) {
  const items = e.items
    ? e.items.split(',').map(i => i.trim()).filter(Boolean)
    : [];

  let text = '';
  text += `${e.titulo ?? ''}\n`;
  text += `${e.nombre ?? ''}\n`;
  text += DEFAULT_SEPARATOR;

  if (e.descripcion) {
    text += `${e.descripcion}\n\n`;
  }

  items.forEach(item => {
    text += `  * ${item}\n`;
  });
  if (items.length) text += '\n';

  text += DEFAULT_SEPARATOR;
  if (e.precio) text += `Precio:    $${e.precio}\n`;
  if (e.cantidad) text += `Cantidad:  ${e.cantidad}\n`;
  text += DEFAULT_SEPARATOR;
  if (e.fechaCreacion) text += `Creacion:  ${e.fechaCreacion}\n`;
  if (e.fechaVencimiento) text += `Vencimien: ${e.fechaVencimiento}\n`;
  return text;
}

export function buildPrivatePreviewText(data) {
  return buildInventoryPreviewText(data);
}

// ─── API pública ──────────────────────────────────────────────────────────────

async function ensureBluetoothReady() {
  if (Platform.OS !== 'android') return;

  const perms = [];
  if (Platform.Version >= 31) {
    perms.push(
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT
    );
  } else {
    perms.push(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
  }

  const results = await PermissionsAndroid.requestMultiple(perms);
  const denied = Object.entries(results).filter(([, v]) => v !== PermissionsAndroid.RESULTS.GRANTED);
  if (denied.length) {
    throw new Error('Permisos de Bluetooth no otorgados.');
  }

  const enabled = await RNBluetoothClassic.isBluetoothEnabled();
  if (!enabled) {
    await RNBluetoothClassic.requestBluetoothEnabled();
  }
}

function toList(devices) {
  return (devices ?? [])
    .map(d => ({ id: d.address, name: d.name }))
    .filter(d => d.id);
}

function mergeById(a, b) {
  const map = new Map();
  [...(a ?? []), ...(b ?? [])].forEach(d => {
    if (!d?.id) return;
    const prev = map.get(d.id);
    if (!prev) map.set(d.id, d);
    else map.set(d.id, { ...prev, ...d, name: prev.name || d.name });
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
    const discovered = toList(await RNBluetoothClassic.startDiscovery());
    const merged = mergeById(bonded, discovered);
    onUpdate?.(merged);
    return merged;
  } catch {
    return bonded;
  }
}

export async function connectPrinter(deviceId) {
  await ensureBluetoothReady();
  let device = null;

  try {
    device = await RNBluetoothClassic.getConnectedDevice(deviceId);
  } catch {}

  if (!device) {
    const bonded = await RNBluetoothClassic.getBondedDevices();
    device = bonded.find(d => d.address === deviceId) ?? null;
  }

  if (!device) {
    try {
      await RNBluetoothClassic.pairDevice(deviceId);
    } catch {}
    device = await RNBluetoothClassic.connectToDevice(deviceId);
  }

  try {
    const connected = await device.isConnected?.();
    if (connected) {
      try {
        await device.disconnect?.();
      } catch {}
    }
    await device.connect({ CONNECTION_TYPE: 'binary' });
  } catch {
    await device.connect({ CONNECTION_TYPE: 'binary' });
  }

  try {
    await savePrinter({ id: deviceId, name: device?.name ?? null });
  } catch {}

  return device;
}

export async function printLabel(device, etiqueta, opts = {}) {
  return enqueue(async () => {
    const settings = await getSettings().catch(() => null);
    const lineWidth = Number(settings?.lineWidth) || (settings?.paperSize === '80' ? 48 : 32);
    const fields = settings?.fields ?? null;
    const copies = Math.max(1, Number(opts?.copies ?? settings?.defaultCopies ?? 1) || 1);
    const delayMs = Math.max(0, Number(opts?.delayMs ?? settings?.printDelayMs ?? 0) || 0);

    let dev = device;
    for (let i = 0; i < copies; i++) {
      const data = buildESCPOS(etiqueta, { lineWidth, fields });
      try {
        await dev.write(data);
      } catch (e) {
        const id = dev?.id ?? dev?.address;
        if (!id) throw e;
        const reconnect = await connectPrinter(id);
        dev = { ...reconnect, id };
        await dev.write(data);
      }
      if (delayMs && i < copies - 1) {
        await new Promise(r => setTimeout(r, delayMs));
      }
    }

    return true;
  });
}

export async function printInventoryLabel(device, etiqueta, opts = {}) {
  return enqueue(async () => {
    const settings = await getSettings().catch(() => null);
    const lineWidth = 24;
    const copies = Math.max(1, Number(opts?.copies ?? settings?.defaultCopies ?? 1) || 1);
    const delayMs = Math.max(0, Number(opts?.delayMs ?? settings?.printDelayMs ?? 0) || 0);

    let dev = device;
    for (let i = 0; i < copies; i++) {
      const data = buildInventoryESCPOS(etiqueta, { lineWidth });
      try {
        await dev.write(data);
      } catch (e) {
        const id = dev?.id ?? dev?.address;
        if (!id) throw e;
        const reconnect = await connectPrinter(id);
        dev = { ...reconnect, id };
        await dev.write(data);
      }
      if (delayMs && i < copies - 1) {
        await new Promise(r => setTimeout(r, delayMs));
      }
    }

    return true;
  });
}
