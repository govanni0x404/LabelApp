// Funciones de fechas usadas en varias pantallas (antes estaban copiadas 3 veces).

/** Convierte un Date a texto DD/MM/AAAA. */
export function formatDate(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

/** Lee "DD/MM/AAAA" (o "AAAA-MM-DD") y devuelve un Date, o null si no es válida. */
export function parseDateString(value) {
  if (!value) return null;
  const parts = String(value).split(/\D+/).filter(Boolean).map(Number);
  if (parts.length !== 3) return null;

  let [day, month, year] = parts;
  if (String(parts[0]).length === 4) {
    [year, month, day] = parts;
  }

  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  // Evita fechas imposibles como 31/02 (JS las "corre" al mes siguiente).
  if (Number.isNaN(date.getTime()) || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

/** Suma días a una fecha y devuelve una nueva. */
export function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Estado de vencimiento de una etiqueta:
 * 'vencida', 'porVencer' (dentro de `days` días) u 'ok'. null si no tiene fecha.
 */
export function getExpiryStatus(fechaVencimiento, days = 7) {
  const venc = parseDateString(fechaVencimiento);
  if (!venc) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (venc < today) return 'vencida';
  if (venc <= addDays(today, days)) return 'porVencer';
  return 'ok';
}
