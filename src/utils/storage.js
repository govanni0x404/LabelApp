import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSupabaseConfigured, supabase } from './supabase';
import { scheduleExpiryNotification, cancelNotification } from './notifications';
import { NUTRICION_CONFIG_DEFECTO } from './nutrition';

const KEY_ANTIGUA = 'etiquetas_v1'; // hasta la 1.4.1: todas las etiquetas juntas
const ETIQUETA_PREFIX = 'etiqueta:'; // desde la 1.4.2: cada etiqueta por separado
const INVENTARIO_PREFIX = 'inventario:';
const PRINTER_KEY = 'printer_v1';
const TEMPLATES_KEY = 'plantillas_v1';
const SETTINGS_KEY = 'settings_v1';

const DEFAULT_SETTINGS = {
  paperSize: '58',
  lineWidth: 32,
  autoExpiryDays: 0,
  defaultCopies: 1,
  printDelayMs: 150,
  nutricion: NUTRICION_CONFIG_DEFECTO,
  fields: {
    titulo: { label: 'Título', enabled: true, required: true },
    nombre: { label: 'Nombre', enabled: true, required: true },
    descripcion: { label: 'Descripción', enabled: true, required: false },
    items: { label: 'Items', enabled: true, required: false },
    precio: { label: 'Precio', enabled: true, required: false },
    cantidad: { label: 'Cantidad', enabled: true, required: true },
    fechaCreacion: { label: 'Fecha de creación', enabled: true, required: true },
    fechaVencimiento: { label: 'Fecha de vencimiento', enabled: true, required: true },
  },
};

function normalizeLabel(item) {
  if (!item || typeof item !== 'object') return null;
  const vigente = item.vigente === false ? false : true;
  return {
    ...item,
    vigente,
    eliminadoEn: item.eliminadoEn ?? null,
  };
}

function normalizeTemplate(item) {
  if (!item || typeof item !== 'object') return null;
  const vigente = item.vigente === false ? false : true;
  return {
    ...item,
    vigente,
    eliminadoEn: item.eliminadoEn ?? null,
  };
}

async function getSupabaseUserId() {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data } = await supabase.auth.getUser();
    if (data?.user?.id) return data.user.id;
    const signed = await supabase.auth.signInAnonymously();
    return signed?.data?.user?.id ?? null;
  } catch {
    return null;
  }
}

function toIso(value) {
  if (!value) return null;
  try {
    const d = new Date(value);
    const t = d.getTime();
    if (Number.isNaN(t)) return null;
    return d.toISOString();
  } catch {
    return null;
  }
}

async function upsertLabelRemote(label) {
  const userId = await getSupabaseUserId();
  if (!userId) return;
  const row = {
    id: String(label.id),
    user_id: userId,
    data: label,
    vigente: label.vigente !== false,
    creado_en: toIso(label.creadoEn) ?? new Date().toISOString(),
    eliminado_en: toIso(label.eliminadoEn),
    actualizado_en: new Date().toISOString(),
  };
  try {
    await supabase.from('labels').upsert(row, { onConflict: 'id' });
  } catch {}
}

async function upsertTemplateRemote(tpl) {
  const userId = await getSupabaseUserId();
  if (!userId) return;
  const row = {
    id: String(tpl.id),
    user_id: userId,
    nombre: tpl.nombre ?? null,
    data: tpl.data ?? null,
    vigente: tpl.vigente !== false,
    creado_en: toIso(tpl.creadoEn) ?? new Date().toISOString(),
    eliminado_en: toIso(tpl.eliminadoEn),
    actualizado_en: new Date().toISOString(),
  };
  try {
    await supabase.from('templates').upsert(row, { onConflict: 'id' });
  } catch {}
}

// Lee JSON guardado sin que la app se caiga si el dato está dañado.
async function readJson(key, fallback) {
  try {
    const data = await AsyncStorage.getItem(key);
    return data ? JSON.parse(data) : fallback;
  } catch {
    return fallback;
  }
}

// Lee una lista guardada. Si la lectura FALLA se lanza el error (no se devuelve una lista vacía):
// así nunca se escribe encima de datos que sí existen.
async function readLista(key) {
  const data = await AsyncStorage.getItem(key);
  if (!data) return [];
  try {
    const parsed = JSON.parse(data);
    if (Array.isArray(parsed)) return parsed;
  } catch {}
  // Dato dañado: se guarda una copia aparte antes de seguir con una lista vacía.
  await AsyncStorage.setItem(`${key}_danado_${Date.now()}`, data);
  await AsyncStorage.removeItem(key);
  return [];
}

const claveEtiqueta = (id) => `${ETIQUETA_PREFIX}${id}`;

async function guardarEtiqueta(label) {
  await AsyncStorage.setItem(claveEtiqueta(label.id), JSON.stringify(label));
}

// Pasa las etiquetas del formato antiguo (todas en un solo dato, que Android no puede leer
// si supera 2 MB) al nuevo. El dato antiguo se borra solo después de copiar todo.
let migracion = null;
function migrarEtiquetas() {
  migracion ??= (async () => {
    const antiguas = (await readLista(KEY_ANTIGUA)).map(normalizeLabel).filter(l => l?.id);
    if (antiguas.length) {
      const existentes = new Set(await AsyncStorage.getAllKeys());
      const nuevas = antiguas.filter(l => !existentes.has(claveEtiqueta(l.id)));
      if (nuevas.length) {
        await AsyncStorage.multiSet(nuevas.map(l => [claveEtiqueta(l.id), JSON.stringify(l)]));
      }
    }
    await AsyncStorage.removeItem(KEY_ANTIGUA);
  })().catch(e => {
    migracion = null; // se reintenta la próxima vez
    throw e;
  });
  return migracion;
}

function leerEtiqueta(raw) {
  try {
    return raw ? normalizeLabel(JSON.parse(raw)) : null;
  } catch {
    return null; // una etiqueta dañada no afecta a las demás
  }
}

async function getLabelRaw(id) {
  await migrarEtiquetas();
  return leerEtiqueta(await AsyncStorage.getItem(claveEtiqueta(id)));
}

/** Todas las etiquetas (también las borradas), de la más antigua a la más nueva. */
async function getLabelsRaw() {
  await migrarEtiquetas();
  const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(ETIQUETA_PREFIX));
  if (!keys.length) return [];
  const pares = await AsyncStorage.multiGet(keys);
  return pares
    .map(([, raw]) => leerEtiqueta(raw))
    .filter(Boolean)
    .sort((a, b) => String(a.creadoEn ?? '').localeCompare(String(b.creadoEn ?? '')));
}

export async function getLabels() {
  const labels = await getLabelsRaw();
  return labels.filter(l => l.vigente !== false);
}

export async function getLabelById(id) {
  if (!id) return null;
  const local = await getLabelRaw(id);
  if (local) return local;

  const userId = await getSupabaseUserId();
  if (!userId) return null;
  try {
    const { data, error } = await supabase
      .from('labels')
      .select('data')
      .eq('id', String(id))
      .eq('user_id', userId)
      .maybeSingle();
    if (error) return null;
    const remoteLabel = normalizeLabel(data?.data ?? null);
    if (!remoteLabel) return null;
    await guardarEtiqueta(remoteLabel);
    return remoteLabel;
  } catch {
    return null;
  }
}

export async function saveLabel(label) {
  await migrarEtiquetas();
  const nueva = {
    ...label,
    id:        Date.now().toString(),
    creadoEn:  new Date().toISOString(),
    notifId:   null,
    vigente:   true,
    eliminadoEn: null,
  };
  const notifId = await scheduleExpiryNotification(nueva);
  if (notifId) nueva.notifId = notifId;
  await guardarEtiqueta(nueva);
  await upsertLabelRemote(nueva);
  return nueva;
}

export async function updateLabel(id, patch) {
  const current = await getLabelRaw(id);
  if (!current) throw new Error('No se encontró la etiqueta.');
  const next = normalizeLabel({
    ...current,
    ...patch,
    id: current.id,
    creadoEn: current.creadoEn,
    eliminadoEn: patch?.vigente === true ? null : (patch?.eliminadoEn ?? current.eliminadoEn ?? null),
  });

  if (current.notifId) await cancelNotification(current.notifId);
  next.notifId = next.vigente !== false ? await scheduleExpiryNotification(next) : null;

  await guardarEtiqueta(next);
  await upsertLabelRemote(next);
  return next;
}

export async function deleteLabel(id) {
  const current = await getLabelRaw(id);
  if (!current) return;
  if (current.notifId) await cancelNotification(current.notifId);
  const next = normalizeLabel({ ...current, vigente: false, eliminadoEn: new Date().toISOString(), notifId: null });
  await guardarEtiqueta(next);
  await upsertLabelRemote(next);
}

export async function getPrinter() {
  return readJson(PRINTER_KEY, null);
}

export async function savePrinter(printer) {
  await AsyncStorage.setItem(PRINTER_KEY, JSON.stringify(printer));
  return printer;
}

export async function getSettings() {
  const parsed = (await readJson(SETTINGS_KEY, {})) ?? {};
  const merged = {
    ...DEFAULT_SETTINGS,
    ...parsed,
    fields: {
      ...DEFAULT_SETTINGS.fields,
      ...(parsed?.fields ?? {}),
    },
    nutricion: { ...NUTRICION_CONFIG_DEFECTO, ...(parsed?.nutricion ?? {}) },
  };
  if (merged.paperSize === '80' && (!merged.lineWidth || merged.lineWidth < 40)) merged.lineWidth = 48;
  if (merged.paperSize === '58' && (!merged.lineWidth || merged.lineWidth > 40)) merged.lineWidth = 32;
  merged.autoExpiryDays = Math.max(0, Number(merged.autoExpiryDays) || 0);
  merged.defaultCopies = Math.max(1, Number(merged.defaultCopies) || 1);
  merged.printDelayMs = Math.max(0, Number(merged.printDelayMs) || 0);
  return merged;
}

export async function saveSettings(settings) {
  const next = {
    ...DEFAULT_SETTINGS,
    ...(settings ?? {}),
    fields: {
      ...DEFAULT_SETTINGS.fields,
      ...(settings?.fields ?? {}),
    },
    nutricion: { ...NUTRICION_CONFIG_DEFECTO, ...(settings?.nutricion ?? {}) },
  };
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

async function getTemplatesRaw() {
  return (await readLista(TEMPLATES_KEY)).map(normalizeTemplate).filter(Boolean);
}

export async function getTemplates() {
  const templates = await getTemplatesRaw();
  return templates.filter(t => t.vigente !== false);
}

export async function saveTemplate(template) {
  const templates = await getTemplatesRaw();
  const nueva = {
    ...template,
    id: Date.now().toString(),
    creadoEn: new Date().toISOString(),
    vigente: true,
    eliminadoEn: null,
  };
  await AsyncStorage.setItem(TEMPLATES_KEY, JSON.stringify([...templates, nueva]));
  await upsertTemplateRemote(nueva);
  return nueva;
}

export async function deleteTemplate(id) {
  const templates = await getTemplatesRaw();
  const current = templates.find(t => t.id === id) ?? null;
  if (!current) return;
  const next = normalizeTemplate({ ...current, vigente: false, eliminadoEn: new Date().toISOString() });
  const updated = templates.map(t => (t.id !== id ? t : next));
  await AsyncStorage.setItem(TEMPLATES_KEY, JSON.stringify(updated));
  await upsertTemplateRemote(next);
}

export async function updateTemplate(id, patch) {
  const templates = await getTemplatesRaw();
  const current = templates.find(t => t.id === id) ?? null;
  const next = current
    ? normalizeTemplate({
        ...current,
        ...patch,
        id: current.id,
        creadoEn: current.creadoEn,
        eliminadoEn: patch?.vigente === true ? null : (patch?.eliminadoEn ?? current.eliminadoEn ?? null),
      })
    : null;
  const updated = templates.map(t => (t.id !== id ? t : next));
  await AsyncStorage.setItem(TEMPLATES_KEY, JSON.stringify(updated));
  if (next) await upsertTemplateRemote(next);
  return next ?? null;
}

export async function syncFromSupabase() {
  const userId = await getSupabaseUserId();
  if (!userId) return { labels: 0, templates: 0 };

  let labelsAdded = 0;
  let templatesAdded = 0;

  try {
    const [localLabels, localTemplates] = await Promise.all([getLabelsRaw(), getTemplatesRaw()]);
    const localLabelIds = new Set((localLabels ?? []).map(l => l.id));
    const localTemplateIds = new Set((localTemplates ?? []).map(t => t.id));

    const [{ data: remoteLabels }, { data: remoteTemplates }] = await Promise.all([
      supabase.from('labels').select('data').eq('user_id', userId),
      supabase.from('templates').select('id,user_id,nombre,data,vigente,creado_en,eliminado_en,actualizado_en').eq('user_id', userId),
    ]);

    const nuevas = [];
    (remoteLabels ?? []).forEach(row => {
      const item = normalizeLabel(row?.data ?? null);
      if (!item) return;
      if (localLabelIds.has(item.id)) return;
      localLabelIds.add(item.id);
      nuevas.push(item);
      labelsAdded += 1;
    });
    for (const item of nuevas) await guardarEtiqueta(item);

    const mergedTemplates = [...localTemplates];
    (remoteTemplates ?? []).forEach(row => {
      const item = normalizeTemplate({
        id: row?.id,
        nombre: row?.nombre ?? null,
        data: row?.data ?? null,
        vigente: row?.vigente !== false,
        creadoEn: row?.creado_en ?? null,
        eliminadoEn: row?.eliminado_en ?? null,
      });
      if (!item) return;
      if (localTemplateIds.has(item.id)) return;
      localTemplateIds.add(item.id);
      mergedTemplates.push(item);
      templatesAdded += 1;
    });
    await AsyncStorage.setItem(TEMPLATES_KEY, JSON.stringify(mergedTemplates));
  } catch {}

  return { labels: labelsAdded, templates: templatesAdded };
}

// ─── Papelera ─────────────────────────────────────────────────────────────────

const masRecientes = (a, b) => String(b.eliminadoEn ?? '').localeCompare(String(a.eliminadoEn ?? ''));

/** Lo borrado, lo más reciente primero: { etiquetas, plantillas }. */
export async function getPapelera() {
  const [labels, templates] = await Promise.all([getLabelsRaw(), getTemplatesRaw()]);
  return {
    etiquetas: labels.filter(l => l.vigente === false).sort(masRecientes),
    plantillas: templates.filter(t => t.vigente === false).sort(masRecientes),
  };
}

export const restaurarEtiqueta = (id) => updateLabel(id, { vigente: true });
export const restaurarPlantilla = (id) => updateTemplate(id, { vigente: true });

async function borrarRemoto(tabla, id) {
  const userId = await getSupabaseUserId();
  if (!userId) return;
  try {
    await supabase.from(tabla).delete().eq('id', String(id)).eq('user_id', userId);
  } catch {}
}

/** Borra para siempre una etiqueta que ya está en la papelera. */
export async function borrarEtiquetaDefinitivo(id) {
  const current = await getLabelRaw(id);
  if (!current || current.vigente !== false) return;
  await AsyncStorage.removeItem(claveEtiqueta(id));
  await borrarRemoto('labels', id);
}

/** Borra para siempre una plantilla que ya está en la papelera. */
export async function borrarPlantillaDefinitivo(id) {
  const templates = await getTemplatesRaw();
  await AsyncStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates.filter(t => t.id !== id || t.vigente !== false)));
  await borrarRemoto('templates', id);
}

// ─── Inventario (etiquetas 50x30) ─────────────────────────────────────────────

/** Etiquetas de inventario guardadas, la última usada primero. */
export async function getInventario() {
  const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(INVENTARIO_PREFIX));
  if (!keys.length) return [];
  return (await AsyncStorage.multiGet(keys))
    .map(([, raw]) => leerEtiqueta(raw))
    .filter(i => i?.id)
    .sort((a, b) => String(b.actualizadoEn ?? '').localeCompare(String(a.actualizadoEn ?? '')));
}

/** Guarda una etiqueta de inventario. Con id reemplaza la que existe; sin id crea una nueva. */
export async function guardarInventario(datos, id = null) {
  const ahora = new Date();
  const item = { ...datos, id: id ?? String(ahora.getTime()), actualizadoEn: ahora.toISOString() };
  await AsyncStorage.setItem(`${INVENTARIO_PREFIX}${item.id}`, JSON.stringify(item));
  return item;
}

export async function borrarInventario(id) {
  await AsyncStorage.removeItem(`${INVENTARIO_PREFIX}${id}`);
}

// ─── Respaldo (el archivo se arma y se lee en respaldo.js) ────────────────────

export async function datosParaRespaldo() {
  const [etiquetas, plantillas, inventario, configuracion] = await Promise.all([
    getLabelsRaw(), getTemplatesRaw(), getInventario(), getSettings(),
  ]);
  return { etiquetas: etiquetas.map(({ notifId, ...l }) => l), plantillas, inventario, configuracion };
}

/**
 * Agrega lo que no exista en este teléfono. La configuración solo se usa si aquí nunca se guardó una.
 * Devuelve { etiquetas, plantillas, inventario, configuracion } con lo que se agregó.
 */
export async function agregarDesdeRespaldo({ etiquetas = [], plantillas = [], inventario = [], configuracion = null }) {
  const vistas = new Set((await getLabelsRaw()).map(l => l.id));
  const nuevas = etiquetas.filter(l => !vistas.has(l.id) && vistas.add(l.id));
  // Primero se guarda todo junto (o todo o nada) y después se programan los avisos
  if (nuevas.length) {
    await AsyncStorage.multiSet(nuevas.map(l => [claveEtiqueta(l.id), JSON.stringify({ ...l, notifId: null })]));
  }

  const actuales = await getTemplatesRaw();
  const idsPlantillas = new Set(actuales.map(t => t.id));
  const nuevasPlantillas = plantillas.filter(t => !idsPlantillas.has(t.id) && idsPlantillas.add(t.id));
  if (nuevasPlantillas.length) {
    await AsyncStorage.setItem(TEMPLATES_KEY, JSON.stringify([...actuales, ...nuevasPlantillas]));
  }

  const idsInventario = new Set((await getInventario()).map(i => i.id));
  const nuevoInventario = inventario.filter(i => !idsInventario.has(i.id) && idsInventario.add(i.id));
  if (nuevoInventario.length) {
    await AsyncStorage.multiSet(nuevoInventario.map(i => [`${INVENTARIO_PREFIX}${i.id}`, JSON.stringify(i)]));
  }

  const usarConfig = Boolean(configuracion) && !(await AsyncStorage.getItem(SETTINGS_KEY));
  if (usarConfig) await saveSettings(configuracion);

  for (const l of nuevas) {
    const notifId = l.vigente !== false ? await scheduleExpiryNotification(l) : null;
    if (notifId) await guardarEtiqueta({ ...l, notifId });
  }
  return { etiquetas: nuevas.length, plantillas: nuevasPlantillas.length, inventario: nuevoInventario.length, configuracion: usarConfig };
}
