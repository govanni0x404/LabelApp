// Dibuja los sellos "ALTO EN" como imagen (octágono negro con letras blancas) para la impresora.
// Sin librerías: una fuente de píxeles de 5x7 y un mapa de bits 1 = negro, 0 = blanco.

const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '10001', '11001', '10101', '10011', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

// Texto de cada sello (línea grande) — el pie "MINISTERIO DE SALUD" va en letra chica.
const LINEAS_SELLO = {
  energia: ['ALTO EN', 'CALORIAS'],
  azucares: ['ALTO EN', 'AZUCARES'],
  grasaSaturada: ['ALTO EN', 'GRASAS', 'SATURADAS'],
  sodio: ['ALTO EN', 'SODIO'],
};

/** Mapa de bits simple: width x height, 1 = negro. */
function crearLienzo(width, height) {
  return { width, height, px: new Uint8Array(width * height) };
}

function pintar(l, x, y, v) {
  if (x < 0 || y < 0 || x >= l.width || y >= l.height) return;
  l.px[y * l.width + x] = v;
}

function anchoTexto(texto, escala) {
  const n = texto.length;
  return n * (5 * escala + escala) - escala;
}

function escribir(l, texto, cx, y, escala, color) {
  let x = Math.round(cx - anchoTexto(texto, escala) / 2);
  for (const ch of texto.toUpperCase()) {
    const g = FONT[ch] ?? FONT[' '];
    for (let fy = 0; fy < 7; fy++) {
      for (let fx = 0; fx < 5; fx++) {
        if (g[fy][fx] !== '1') continue;
        for (let sy = 0; sy < escala; sy++) {
          for (let sx = 0; sx < escala; sx++) pintar(l, x + fx * escala + sx, y + fy * escala + sy, color);
        }
      }
    }
    x += 6 * escala;
  }
}

/** ¿El punto (x,y) está dentro de un octágono de lado S que empieza en (ox,oy), con esquinas cortadas c? */
function dentroOctagono(x, y, ox, oy, S, c) {
  const dx = x - ox;
  const dy = y - oy;
  if (dx < 0 || dy < 0 || dx >= S || dy >= S) return false;
  const ex = Math.min(dx, S - 1 - dx);
  const ey = Math.min(dy, S - 1 - dy);
  return ex + ey >= c;
}

function dibujarSello(l, key, ox, oy, S) {
  const c = Math.round(S * 0.29);
  for (let y = oy; y < oy + S; y++) {
    for (let x = ox; x < ox + S; x++) {
      if (!dentroOctagono(x, y, ox, oy, S, c)) continue;
      // Borde blanco interior (como el sello oficial)
      const dentro4 = dentroOctagono(x, y, ox + 4, oy + 4, S - 8, Math.max(0, c - 2));
      const dentro6 = dentroOctagono(x, y, ox + 6, oy + 6, S - 12, Math.max(0, c - 3));
      pintar(l, x, y, dentro4 && !dentro6 ? 0 : 1);
    }
  }

  const grandes = LINEAS_SELLO[key] ?? ['ALTO EN'];
  const chicas = ['MINISTERIO', 'DE SALUD'];
  const altoGrande = 7 * 2;
  const altoChico = 7;
  const total = grandes.length * altoGrande + (grandes.length - 1) * 3 + 6 + chicas.length * altoChico + 3;
  let y = Math.round(oy + (S - total) / 2);
  const cx = ox + S / 2;
  grandes.forEach(t => {
    escribir(l, t, cx, y, 2, 0);
    y += altoGrande + 3;
  });
  y += 3;
  chicas.forEach(t => {
    escribir(l, t, cx, y, 1, 0);
    y += altoChico + 3;
  });
}

/** Convierte el lienzo al comando ESC/POS de imagen (GS v 0). */
export function lienzoAEscPos(l) {
  const widthBytes = Math.ceil(l.width / 8);
  const bytes = [0x1d, 0x76, 0x30, 0x00, widthBytes & 0xff, (widthBytes >> 8) & 0xff, l.height & 0xff, (l.height >> 8) & 0xff];
  for (let y = 0; y < l.height; y++) {
    for (let xb = 0; xb < widthBytes; xb++) {
      let b = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = xb * 8 + bit;
        if (x < l.width && l.px[y * l.width + x]) b |= 0x80 >> bit;
      }
      bytes.push(b);
    }
  }
  return bytes;
}

/**
 * Imagen con los sellos uno al lado del otro (3 por fila en 58 mm, 4 en 80 mm).
 * keys: ['energia', 'azucares', ...]. anchoPapel: puntos imprimibles (384 = 58 mm, 576 = 80 mm).
 */
export function sellosEscPos(keys, anchoPapel = 384) {
  if (!keys?.length) return [];
  const S = 120;
  const porFila = anchoPapel >= 576 ? 4 : 3;
  const gap = 10;
  const filas = Math.ceil(keys.length / porFila);
  const alto = filas * S + (filas - 1) * gap;
  const enFila = Math.min(keys.length, porFila);
  const anchoUsado = enFila * S + (enFila - 1) * gap;
  const l = crearLienzo(anchoUsado, alto);
  keys.forEach((key, i) => {
    const fila = Math.floor(i / porFila);
    const col = i % porFila;
    const enEstaFila = Math.min(porFila, keys.length - fila * porFila);
    const offset = Math.round((anchoUsado - (enEstaFila * S + (enEstaFila - 1) * gap)) / 2);
    dibujarSello(l, key, offset + col * (S + gap), fila * (S + gap), S);
  });
  return lienzoAEscPos(l);
}
