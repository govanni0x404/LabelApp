import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSupabaseConfigured, supabase } from './supabase';

const KEY = 'etiquetas_v1';
const PRINTER_KEY = 'printer_v1';
const TEMPLATES_KEY = 'plantillas_v1';
const SETTINGS_KEY = 'settings_v1';

const DEFAULT_SETTINGS = {
  paperSize: '58',
  lineWidth: 32,
  autoExpiryDays: 0,
  defaultCopies: 1,
  printDelayMs: 150,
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

function parseDateString(value) {
  if (!value) return null;
  const parts = String(value).split(/\D+/).filter(Boolean).map(n => Number(n));
  if (parts.length !== 3) return null;

  let day = parts[0];
  let month = parts[1];
  let year = parts[2];

  if (String(parts[0]).length === 4) {
    year = parts[0];
    month = parts[1];
    day = parts[2];
  }

  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

async function cancelNotification(notificationId) {
  if (!notificationId) return;
  try {
    const Notifications = require('expo-notifications');
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {}
}

async function scheduleExpiryNotification(label) {
  try {
    const Notifications = require('expo-notifications');
    const venc = parseDateString(label?.fechaVencimiento);
    if (!venc) return null;

    const when = new Date(venc);
    when.setDate(when.getDate() - 1);
    when.setHours(9, 0, 0, 0);

    if (when.getTime() <= Date.now()) return null;

    const title = 'Etiqueta por vencer';
    const body = `${String(label?.titulo ?? 'Sin título')} - vence ${String(label?.fechaVencimiento ?? '')}`;
    const id = await Notifications.scheduleNotificationAsync({
      content: { title, body, data: { labelId: label?.id ?? null } },
      trigger: when,
    });
    return id;
  } catch {
    return null;
  }
}

async function getLabelsRaw() {
  const data = await AsyncStorage.getItem(KEY);
  const parsed = data ? JSON.parse(data) : [];
  if (!Array.isArray(parsed)) return [];
  return parsed.map(normalizeLabel).filter(Boolean);
}

export async function getLabels() {
  const labels = await getLabelsRaw();
  return labels.filter(l => l.vigente !== false);
}

export async function getLabelById(id) {
  if (!id) return null;
  const labels = await getLabelsRaw();
  const local = labels.find(l => l.id === id) ?? null;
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
    await AsyncStorage.setItem(KEY, JSON.stringify([...labels, remoteLabel]));
    return remoteLabel;
  } catch {
    return null;
  }
}

export async function saveLabel(label) {
  const labels = await getLabelsRaw();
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
  await AsyncStorage.setItem(KEY, JSON.stringify([...labels, nueva]));
  await upsertLabelRemote(nueva);
  return nueva;
}

export async function updateLabel(id, patch) {
  const labels = await getLabelsRaw();
  const current = labels.find(l => l.id === id) ?? null;
  const next = current
    ? normalizeLabel({
        ...current,
        ...patch,
        id: current.id,
        creadoEn: current.creadoEn,
        eliminadoEn: patch?.vigente === true ? null : (patch?.eliminadoEn ?? current.eliminadoEn ?? null),
      })
    : null;

  if (current?.notifId) await cancelNotification(current.notifId);
  const notifId = (next && next.vigente !== false) ? await scheduleExpiryNotification(next) : null;
  if (next) next.notifId = notifId;

  const updated = labels.map(l => (l.id !== id ? l : next));
  await AsyncStorage.setItem(KEY, JSON.stringify(updated));
  if (next) await upsertLabelRemote(next);
  return next ?? null;
}

export async function deleteLabel(id) {
  const labels = await getLabelsRaw();
  const current = labels.find(l => l.id === id) ?? null;
  if (current?.notifId) await cancelNotification(current.notifId);
  const next = current
    ? normalizeLabel({ ...current, vigente: false, eliminadoEn: new Date().toISOString(), notifId: null })
    : null;

  if (!next) return;
  const updated = labels.map(l => (l.id !== id ? l : next));
  await AsyncStorage.setItem(KEY, JSON.stringify(updated));
  await upsertLabelRemote(next);
}

export async function getPrinter() {
  const data = await AsyncStorage.getItem(PRINTER_KEY);
  return data ? JSON.parse(data) : null;
}

export async function savePrinter(printer) {
  await AsyncStorage.setItem(PRINTER_KEY, JSON.stringify(printer));
  return printer;
}

export async function getSettings() {
  const data = await AsyncStorage.getItem(SETTINGS_KEY);
  const parsed = data ? JSON.parse(data) : {};
  const merged = {
    ...DEFAULT_SETTINGS,
    ...parsed,
    fields: {
      ...DEFAULT_SETTINGS.fields,
      ...(parsed?.fields ?? {}),
    },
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
  };
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

async function getTemplatesRaw() {
  const data = await AsyncStorage.getItem(TEMPLATES_KEY);
  const parsed = data ? JSON.parse(data) : [];
  if (!Array.isArray(parsed)) return [];
  return parsed.map(normalizeTemplate).filter(Boolean);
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

    const mergedLabels = [...localLabels];
    (remoteLabels ?? []).forEach(row => {
      const item = normalizeLabel(row?.data ?? null);
      if (!item) return;
      if (localLabelIds.has(item.id)) return;
      localLabelIds.add(item.id);
      mergedLabels.push(item);
      labelsAdded += 1;
    });
    await AsyncStorage.setItem(KEY, JSON.stringify(mergedLabels));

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
