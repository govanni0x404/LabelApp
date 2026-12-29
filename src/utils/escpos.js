// Arma los bytes ESC/POS de lo que se imprime (etiqueta, inventario y página de prueba).
// No usa Bluetooth ni React Native: por eso se puede probar en el computador.

import { Buffer } from 'buffer';
import QRCode from 'qrcode';
import {
  NUTRICION_CONFIG_DEFECTO, normalizarNutricion, tieneNutricion, filasTabla,
  calcularSellos, formatNum, textoPorcion, num,
} from './nutrition';
import { sellosEscPos } from './sellosRaster';

const ESC = 0x1b;
const GS = 0x1d;

export const CMD = {
  INIT: [ESC, 0x40],
  ALIGN_LEFT: [ESC, 0x61, 0x00],
  ALIGN_CENTER: [ESC, 0x61, 0x01],
  BOLD_ON: [ESC, 0x45, 0x01],
  BOLD_OFF: [ESC, 0x45, 0x00],
  FONT_NORMAL: [ESC, 0x21, 0x00],
  FONT_TALL: [ESC, 0x21, 0x10], // doble alto
  FONT_LARGE: [ESC, 0x21, 0x30], // doble alto y doble ancho
  FONT_A: [ESC, 0x4d, 0x00], // letra normal
  FONT_B: [ESC, 0x4d, 0x01], // letra chica (más columnas)
  FEED_LINE: [0x0a],
  FEED_3: [ESC, 0x64, 0x03],
  LINE_24: [ESC, 0x33, 24], // renglones de 24 puntos (3 mm)
  LINE_18: [ESC, 0x33, 18], // renglones para la letra chica
  FONT_WIDE: [ESC, 0x21, 0x20], // doble ancho
  CUT: [GS, 0x56, 0x41, 0x00],
};

const QR_PREFIX = 'LBLAPP1:';
const QR_PREFIX_ID = 'LBLAPP2:';

// ─── Ayudantes de texto ───────────────────────────────────────────────────────

// Símbolos que la impresora no tiene → algo parecido que sí tiene.
const SIMBOLOS = {
  '€': 'EUR', '•': '*', '·': '-', '“': '"', '”': '"', '„': '"', '«': '"', '»': '"',
  '‘': "'", '’': "'", '´': "'", '–': '-', '—': '-', '−': '-', '°': 'o', '×': 'x', '÷': '/', '⁄': '/',
  '±': '+/-', '≤': '<=', '≥': '>=', '¿': '', '¡': '', 'µ': 'u', '©': '(c)', '®': '(R)', 'ß': 'ss', 'ø': 'o', 'Ø': 'O',
};

/** Deja el texto solo con letras que imprime cualquier impresora (sin tildes, emojis ni símbolos raros). */
export function limpiarTexto(value) {
  const cambiar = (s) => s.replace(/[^\x00-\x7f]/g, c => SIMBOLOS[c] ?? c);
  return cambiar(cambiar(String(value ?? '')).normalize('NFKD'))
    .replace(/[\u0300-\u036f\u200b-\u200d\ufe0f]/g, '') // tildes sueltas y caracteres invisibles
    .replace(/[\ud800-\udfff\u2600-\u27bf]/g, '') // emojis
    .replace(/[^\x00-\x7f]/g, '?');
}

function toBytes(str) {
  return Array.from(Buffer.from(limpiarTexto(str), 'latin1'));
}

function trunc(value, maxLen) {
  const s = String(value ?? '');
  return !maxLen || s.length <= maxLen ? s : s.slice(0, maxLen);
}

export function wrapTextByWords(text, width) {
  const w = Math.max(8, Number(width) || 32);
  const out = [];
  limpiarTexto(text).split(/\r?\n/).forEach(p => {
    let line = '';
    p.trim().split(/\s+/).filter(Boolean).forEach(word => {
      // Palabras más largas que la línea se cortan
      while (word.length > w) {
        if (line) { out.push(line); line = ''; }
        out.push(word.slice(0, w));
        word = word.slice(w);
      }
      if (!line) line = word;
      else if (line.length + 1 + word.length <= w) line = `${line} ${word}`;
      else { out.push(line); line = word; }
    });
    if (line) out.push(line);
  });
  return out;
}

function padRight(value, width) {
  return trunc(String(value ?? ''), width).padEnd(width, ' ');
}

/** "Etiqueta ......... valor" justificado al ancho de la línea. */
function fila(label, valor, width) {
  const v = String(valor ?? '');
  const l = trunc(String(label ?? ''), Math.max(1, width - v.length - 1));
  return l + ' '.repeat(Math.max(1, width - l.length - v.length)) + v;
}

function compact(value) {
  return limpiarTexto(value).replace(/\s+/g, ' ').trim();
}

/** 50000 → "$50.000". Si no es un número, se deja como está. */
export function formatPrecio(value) {
  const s = String(value ?? '').trim();
  if (!s) return '';
  const m = s.match(/^(\d+)(,\d+)?$/);
  if (m) return `$${m[1].replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${m[2] ?? ''}`;
  return s.startsWith('$') ? s : `$${s}`;
}

function crearBuffer() {
  const bytes = [];
  const add = (...chunks) => chunks.forEach(chunk => {
    if (Array.isArray(chunk)) bytes.push(...chunk);
    else if (typeof chunk === 'string') bytes.push(...toBytes(chunk));
  });
  return { bytes, add };
}

// ─── QR ───────────────────────────────────────────────────────────────────────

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
  return `${QR_PREFIX}${Buffer.from(JSON.stringify(payload), 'utf8').toString('base64')}`;
}

function buildQrRasterImage(data, { scale = 4, marginModules = 2 } = {}) {
  const qr = QRCode.create(String(data ?? ''), { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const s = Math.max(1, Math.min(16, scale));
  const widthPx = (size + marginModules * 2) * s;
  const widthBytes = Math.ceil(widthPx / 8);
  const bytes = [];
  for (let y = 0; y < widthPx; y++) {
    for (let xb = 0; xb < widthBytes; xb++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        const mx = Math.floor((xb * 8 + bit) / s) - marginModules;
        const my = Math.floor(y / s) - marginModules;
        if (mx >= 0 && my >= 0 && mx < size && my < size && qr.modules.get(mx, my)) byte |= 0x80 >> bit;
      }
      bytes.push(byte);
    }
  }
  return [GS, 0x76, 0x30, 0x00, widthBytes & 0xff, (widthBytes >> 8) & 0xff, widthPx & 0xff, (widthPx >> 8) & 0xff, ...bytes];
}

// ─── Información nutricional ──────────────────────────────────────────────────

/**
 * Bloque nutricional compacto: tabla, sellos como imagen (en una fila), ingredientes y alérgenos.
 * Con cfg.letraChica la tabla usa la letra B (más columnas, menos alto).
 */
export function buildNutritionChunks(nutricion, cfgIn, lineWidth) {
  const cfg = { ...NUTRICION_CONFIG_DEFECTO, ...(cfgIn ?? {}) };
  const n = normalizarNutricion(nutricion);
  if (!tieneNutricion(n, cfg)) return [];

  const out = [];
  const chica = cfg.letraChica === true;
  // Letra B: 42 columnas en 58 mm, 64 en 80 mm
  const w = chica ? (lineWidth >= 40 ? 64 : 42) : lineWidth;
  const filas = filasTabla(n, cfg);
  const porcion = compact(textoPorcion(n));
  const mostrarPorcion = cfg.porPorcion && Boolean(num(n.porcionCantidad));
  const mostrar100 = cfg.por100 || !mostrarPorcion;
  const unidad = n.porcionUnidad === 'ml' ? 'ml' : 'g';

  out.push(CMD.ALIGN_LEFT, '-'.repeat(lineWidth) + '\n');
  if (chica) out.push(CMD.FONT_B);

  if (filas.length) {
    out.push(CMD.ALIGN_CENTER, CMD.BOLD_ON, 'INFORMACION NUTRICIONAL\n', CMD.BOLD_OFF, CMD.ALIGN_LEFT);
    const envase = num(n.porcionesEnvase) ? formatNum(num(n.porcionesEnvase), 'g') : '';
    if (porcion && envase) {
      const unaLinea = `Porcion: ${porcion}  Porc/envase: ${envase}`;
      if (unaLinea.length <= w) out.push(unaLinea + '\n');
      else out.push(trunc(`Porcion: ${porcion}`, w) + '\n', `Porciones por envase: ${envase}\n`);
    } else if (porcion) {
      out.push(trunc(`Porcion: ${porcion}`, w) + '\n');
    } else if (envase) {
      out.push(`Porciones por envase: ${envase}\n`);
    }

    const cols = (mostrar100 ? 1 : 0) + (mostrarPorcion ? 1 : 0);
    const colW = w >= 40 ? 10 : 8;
    const labelW = w - cols * colW;
    // Nombres largos solo si caben todos; si no, los cortos
    const largo = filas.every(f => f.largo.length <= labelW);
    let head = ''.padEnd(labelW, ' ');
    if (mostrar100) head += `100 ${unidad}`.padStart(colW, ' ');
    if (mostrarPorcion) head += '1 porc.'.padStart(colW, ' ');
    out.push(CMD.BOLD_ON, head + '\n', CMD.BOLD_OFF);

    filas.forEach(f => {
      let line = padRight(largo ? f.largo : f.corto, labelW);
      if (mostrar100) line += formatNum(f.por100, f.unidad).padStart(colW, ' ');
      if (mostrarPorcion) line += formatNum(f.porPorcion, f.unidad).padStart(colW, ' ');
      // Energía en negrita: es lo que más se busca
      out.push(...(f.key === 'energia' ? [CMD.BOLD_ON, line + '\n', CMD.BOLD_OFF] : [line + '\n']));
    });
  }

  const ingredientes = cfg.ingredientes ? compact(n.ingredientes) : '';
  const alergenos = cfg.alergenos ? compact(n.alergenos) : '';
  if (ingredientes) {
    if (filas.length) out.push(CMD.FEED_LINE);
    wrapTextByWords(`Ingredientes: ${ingredientes}`, w).forEach(l => out.push(l + '\n'));
  }
  if (alergenos) {
    out.push(CMD.BOLD_ON);
    wrapTextByWords(`CONTIENE: ${alergenos}`, w).forEach(l => out.push(l + '\n'));
    out.push(CMD.BOLD_OFF);
  }
  if (chica) out.push(CMD.FONT_A);

  if (cfg.sellos && n.incluirSellos) {
    const sellos = calcularSellos(n).map(s => s.key);
    if (sellos.length) {
      out.push(CMD.FEED_LINE, CMD.ALIGN_CENTER, sellosEscPos(sellos, lineWidth >= 40 ? 576 : 384), CMD.ALIGN_LEFT);
    }
  }
  return out;
}

// ─── Etiqueta normal ──────────────────────────────────────────────────────────

/**
 * Orden de la etiqueta:
 *   TÍTULO (grande) / Nombre
 *   Precio · Cantidad · Fechas (vencimiento en negrita)
 *   Descripción e items
 *   Información nutricional
 *   QR
 */
export function buildLabel(e, opts = {}) {
  const W = Math.max(16, Number(opts.lineWidth) || 32);
  const fields = opts.fields ?? null;
  const on = (k) => fields?.[k]?.enabled !== false;
  const lbl = (k, def) => compact(fields?.[k]?.label) || def;
  const { bytes, add } = crearBuffer();

  add(CMD.INIT, CMD.ALIGN_CENTER);
  // Título en letra doble: caben la mitad de columnas
  add(CMD.FONT_LARGE, CMD.BOLD_ON);
  wrapTextByWords(compact(e.titulo), Math.floor(W / 2)).forEach(l => add(l + '\n'));
  add(CMD.FONT_NORMAL);
  if (compact(e.nombre)) {
    add(CMD.FONT_TALL);
    wrapTextByWords(compact(e.nombre), W).forEach(l => add(l + '\n'));
    add(CMD.FONT_NORMAL);
  }
  add(CMD.BOLD_OFF, CMD.ALIGN_LEFT);

  // Datos principales
  const datos = [];
  if (on('precio') && compact(e.precio)) datos.push({ l: lbl('precio', 'Precio'), v: formatPrecio(e.precio), bold: true });
  if (on('cantidad') && compact(e.cantidad)) datos.push({ l: lbl('cantidad', 'Cantidad'), v: compact(e.cantidad) });
  if (compact(e.fechaCreacion)) datos.push({ l: lbl('fechaCreacion', 'Elaboracion'), v: compact(e.fechaCreacion) });
  if (compact(e.fechaVencimiento)) datos.push({ l: lbl('fechaVencimiento', 'Vencimiento'), v: compact(e.fechaVencimiento), bold: true });
  if (datos.length) {
    add('='.repeat(W) + '\n');
    datos.forEach(d => add(...(d.bold ? [CMD.BOLD_ON] : []), fila(d.l, d.v, W) + '\n', ...(d.bold ? [CMD.BOLD_OFF] : [])));
  }

  // Descripción e items
  const desc = on('descripcion') ? String(e.descripcion ?? '').trim() : '';
  const items = on('items') ? String(e.items ?? '').split(',').map(i => i.trim()).filter(Boolean) : [];
  if (desc || items.length) {
    add('-'.repeat(W) + '\n');
    if (desc) wrapTextByWords(desc, W).forEach(l => add(l + '\n'));
    items.forEach(it => wrapTextByWords(it, W - 2).forEach((l, i) => add(`${i === 0 ? '* ' : '  '}${l}\n`)));
  }

  add(...buildNutritionChunks(e.nutricion, opts.nutricionCfg, W));

  add(CMD.FEED_LINE, CMD.ALIGN_CENTER);
  add(buildQrRasterImage(buildQrPayload(e), { scale: W >= 40 ? 5 : 4 }));
  add(CMD.FEED_3, CMD.CUT);
  return Buffer.from(bytes);
}

// ─── Inventario 50x30 ─────────────────────────────────────────────────────────

// Adhesivo de 30 mm + 3 mm de separación entre adhesivos. 1 mm = 8 puntos (203 dpi).
const PASO_ADHESIVO = 33 * 8;

/**
 * Etiqueta de inventario. Todo cabe en 30 mm (240 puntos) y al final el papel avanza justo hasta
 * el adhesivo siguiente, para que varias copias no se vayan corriendo.
 */
export function buildInventory(data, opts = {}) {
  const W = Math.max(24, Math.min(32, Number(opts.lineWidth) || 24));
  const wChica = Math.floor((W * 4) / 3); // la letra B es más angosta: caben más letras
  const box = 10;
  const { bytes, add } = crearBuffer();
  let usado = 0;
  const linea = (texto, alto) => {
    add(`${texto}\n`);
    usado += alto;
  };

  const titulo = trunc(compact(data?.titulo || 'INVENTARIO'), 18);
  const cabeAncho = titulo.length * 2 <= W;
  add(CMD.INIT, CMD.LINE_24, CMD.ALIGN_CENTER, cabeAncho ? CMD.FONT_WIDE : CMD.FONT_NORMAL, CMD.BOLD_ON);
  linea(titulo, 24);
  add(CMD.FONT_NORMAL, CMD.BOLD_OFF, CMD.ALIGN_LEFT);
  linea(`+${'-'.repeat(box)}+`, 24);
  linea(`|${' '.repeat(box)}|`, 24);
  linea(`+${'-'.repeat(box)}+`, 24);

  add(CMD.LINE_18, CMD.FONT_B);
  const campo = (texto, max) => wrapTextByWords(texto, wChica).slice(0, max).forEach(l => linea(l, 18));
  campo(`Grupo: ${compact(data?.grupo)}`, 1);
  campo(`Serie: ${compact(data?.serial)}`, 1);
  campo(`Descripcion: ${compact(data?.descripcion)}`, 2);
  campo(`Ubicacion: ${compact(data?.ubicacion)}`, 1);
  linea(fila(`Cant: ${compact(data?.cantidad)}`, compact(data?.fecha), wChica), 18);

  add(CMD.LINE_24, CMD.FONT_A, CMD.ALIGN_CENTER, CMD.BOLD_ON);
  linea(trunc(compact(data?.footer || 'CONTROL INTERNO'), W), 24);
  add(CMD.BOLD_OFF, [ESC, 0x4a, Math.max(0, PASO_ADHESIVO - usado)], [ESC, 0x32]);
  return Buffer.from(bytes);
}

// ─── Página de prueba ─────────────────────────────────────────────────────────

/** Página corta para comprobar que la impresora quedó bien conectada. */
export function buildTestPage({ nombre, lineWidth = 32, fecha = new Date() } = {}) {
  const W = lineWidth;
  const { bytes, add } = crearBuffer();
  const dd = (x) => String(x).padStart(2, '0');
  const cuando = `${dd(fecha.getDate())}/${dd(fecha.getMonth() + 1)}/${fecha.getFullYear()} ${dd(fecha.getHours())}:${dd(fecha.getMinutes())}`;

  add(CMD.INIT, CMD.ALIGN_CENTER, CMD.FONT_LARGE, CMD.BOLD_ON, 'PRUEBA\n', CMD.FONT_NORMAL);
  add('Impresion correcta\n', CMD.BOLD_OFF, CMD.ALIGN_LEFT);
  add('='.repeat(W) + '\n');
  add(fila('Impresora', trunc(compact(nombre) || '-', W - 10), W) + '\n');
  add(fila('Papel', W >= 40 ? '80 mm' : '58 mm', W) + '\n');
  add(fila('Fecha', cuando, W) + '\n');
  add('-'.repeat(W) + '\n');
  add('Regla (debe llenar la linea):\n');
  add('1234567890'.repeat(Math.ceil(W / 10)).slice(0, W) + '\n');
  add(CMD.BOLD_ON, 'Texto en negrita\n', CMD.BOLD_OFF);
  add(CMD.FONT_TALL, 'Texto alto\n', CMD.FONT_NORMAL);
  add(CMD.FONT_B, 'Letra chica: si esta linea se ve mas pequena, puedes activar "letra chica" en Configuracion.\n', CMD.FONT_A);
  add(CMD.FEED_LINE, CMD.ALIGN_CENTER, 'LabelApp\n');
  add(CMD.FEED_3, CMD.CUT);
  return Buffer.from(bytes);
}
