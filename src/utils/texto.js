/** Texto para buscar: sin tildes ni mayúsculas ("Piñón" → "pinon"). */
export const paraBuscar = (...partes) => partes
  .map(p => String(p ?? ''))
  .join(' ')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .trim();

/** Lista de items guardada como texto: "a, b" + lo que quedó escrito sin agregar → "a, b, c". */
export const separarItems = (texto) => String(texto ?? '').split(',').map(s => s.trim()).filter(Boolean);
export const unirItems = (items, nuevo) => [...separarItems(items), ...separarItems(nuevo)].join(', ');
