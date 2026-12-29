// Validación de la ApiKey del cliente contra la intranet de DataMaule (api/Conexiones).
// Es la misma consulta que hace Integracion_Maquinas_Pos (core/intranet.py):
//   POST id_sucursal, id_software, apikey, ts, sig = HMAC-SHA256(apikey, "id_sucursal|id_software|ts")
//
// La ApiKey se guarda cifrada en el teléfono (expo-secure-store). De la respuesta solo se guarda
// la sucursal y la fecha: las "conexiones" que manda la intranet NUNCA se guardan en el teléfono.

import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sha256 } from 'js-sha256';
import { INTRANET_CONEXIONES_URL, INTRANET_ID_SOFTWARE, DIAS_SIN_CONEXION } from '../config';

const SecureStore = Platform.OS === 'web' ? null : require('expo-secure-store');

const APIKEY_KEY = 'labelapp_apikey';
const LICENCIA_KEY = 'licencia_v1';
const DIA_MS = 24 * 60 * 60 * 1000;

// Estados (los mismos nombres que en Integracion_Maquinas_Pos)
export const VALIDA = 'valida';
export const NO_COINCIDE = 'no_coincide';
export const PIDE_SUCURSAL = 'pide_sucursal';
export const NO_DISPONIBLE = 'no_disponible';
export const BLOQUEADA = 'bloqueada';

/** ¿Está activada la validación? (se activa al poner el id_software en src/config.js) */
export const validacionActiva = () => INTRANET_ID_SOFTWARE > 0;

// ─── Guardado local ───────────────────────────────────────────────────────────

async function leerApiKey() {
  try {
    if (SecureStore) return (await SecureStore.getItemAsync(APIKEY_KEY)) ?? '';
    return (await AsyncStorage.getItem(APIKEY_KEY)) ?? '';
  } catch {
    return '';
  }
}

async function guardarApiKey(apiKey) {
  if (SecureStore) await SecureStore.setItemAsync(APIKEY_KEY, apiKey);
  else await AsyncStorage.setItem(APIKEY_KEY, apiKey);
}

/** Datos de la licencia guardada: { idSucursal, validadaEn, pista } o null. */
export async function getLicencia() {
  try {
    const raw = await AsyncStorage.getItem(LICENCIA_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Borra la ApiKey y la licencia (botón "Cerrar sesión / cambiar ApiKey"). */
export async function borrarLicencia() {
  try {
    if (SecureStore) await SecureStore.deleteItemAsync(APIKEY_KEY);
    else await AsyncStorage.removeItem(APIKEY_KEY);
  } catch {}
  await AsyncStorage.removeItem(LICENCIA_KEY);
}

const pistaDe = (apiKey) => (apiKey.length > 8 ? `…${apiKey.slice(-4)}` : '');

// ─── Consulta a la intranet ───────────────────────────────────────────────────

function leerJsonTolerante(texto) {
  // Igual que la versión Python: tolera avisos de PHP antes del JSON.
  const inicio = String(texto ?? '').indexOf('{');
  if (inicio < 0) return null;
  try {
    return JSON.parse(texto.slice(inicio));
  } catch {
    return null;
  }
}

/**
 * Consulta api/Conexiones. Devuelve { estado, mensaje, idSucursal?, sinRespuesta? }.
 * sinRespuesta = true cuando la intranet no contestó o falló de su lado: solo entonces
 * se permite usar la última validación guardada.
 */
export async function consultarConexiones(apiKey, idSucursal = 0, timeoutMs = 12000) {
  const key = String(apiKey ?? '').trim();
  const suc = Math.max(0, Number(idSucursal) || 0);
  if (!key || !validacionActiva()) return { estado: NO_COINCIDE, mensaje: 'Falta la ApiKey.' };

  const ts = Math.floor(Date.now() / 1000);
  const sig = sha256.hmac(key, `${suc}|${INTRANET_ID_SOFTWARE}|${ts}`);
  const body = new URLSearchParams({
    id_sucursal: String(suc),
    id_software: String(INTRANET_ID_SOFTWARE),
    apikey: key,
    ts: String(ts),
    sig,
  }).toString();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let status = 0;
  let data = null;
  try {
    const resp = await fetch(INTRANET_CONEXIONES_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: controller.signal,
    });
    status = resp.status;
    data = leerJsonTolerante(await resp.text());
  } catch {
    return { estado: NO_DISPONIBLE, mensaje: 'Sin conexión con la intranet.', sinRespuesta: true };
  } finally {
    clearTimeout(timer);
  }

  const msg = String(data?.mensaje ?? '');
  if (status === 200 && data?.ok && Array.isArray(data?.conexiones) && data.conexiones.length) {
    const sucIntranet = Number(data.id_sucursal) || 0;
    if (suc > 0 && sucIntranet && sucIntranet !== suc) {
      return { estado: NO_COINCIDE, mensaje: `La ApiKey es de la sucursal ${sucIntranet}, no de la ${suc}.` };
    }
    return { estado: VALIDA, mensaje: 'ApiKey válida.', idSucursal: sucIntranet || suc };
  }
  if (status === 404) return { estado: NO_COINCIDE, mensaje: 'La ApiKey no corresponde a una licencia vigente de LabelApp.' };
  if (status === 409) return { estado: PIDE_SUCURSAL, mensaje: 'La ApiKey está en más de una sucursal: indica el número de sucursal.' };
  if (status === 400) return { estado: NO_COINCIDE, mensaje: msg || 'La intranet rechazó los datos enviados.' };
  if (status === 401) return { estado: NO_DISPONIBLE, mensaje: 'Firma rechazada: revisa la fecha y hora del teléfono.', sinRespuesta: true };
  if (status === 403) return { estado: NO_DISPONIBLE, mensaje: 'La intranet no permite consultas desde esta red.', sinRespuesta: true };
  if (status === 429) return { estado: BLOQUEADA, mensaje: msg || 'Demasiados intentos. Espera unos minutos.' };
  return {
    estado: NO_DISPONIBLE,
    mensaje: `La intranet respondió ${status}${msg ? `: ${msg}` : '.'}`,
    sinRespuesta: status >= 500 || status === 0,
  };
}

// ─── Flujo completo ───────────────────────────────────────────────────────────

/**
 * Valida una ApiKey nueva (pantalla de ingreso). Si es válida la guarda.
 * Devuelve { ok, estado, mensaje }.
 */
export async function activarLicencia(apiKey, idSucursal = 0) {
  const key = String(apiKey ?? '').trim();
  const r = await consultarConexiones(key, idSucursal);
  if (r.estado !== VALIDA) return { ok: false, ...r };
  await guardarApiKey(key);
  await AsyncStorage.setItem(LICENCIA_KEY, JSON.stringify({
    idSucursal: r.idSucursal,
    validadaEn: new Date().toISOString(),
    pista: pistaDe(key),
  }));
  return { ok: true, ...r };
}

/**
 * Revisa la licencia guardada al abrir la app.
 * Devuelve { ok, estado, mensaje, sinConexion?, diasRestantes? }.
 *  - Sin ApiKey guardada → ok:false (hay que ingresarla).
 *  - Intranet dice que ya no vale → se borra y ok:false.
 *  - Intranet no responde → ok:true si la última validación tiene menos de DIAS_SIN_CONEXION días.
 */
export async function revisarLicencia() {
  if (!validacionActiva()) return { ok: true, estado: VALIDA, mensaje: '' };

  const apiKey = await leerApiKey();
  const lic = await getLicencia();
  if (!apiKey || !lic) return { ok: false, estado: NO_COINCIDE, mensaje: '' };

  const r = await consultarConexiones(apiKey, lic.idSucursal ?? 0);
  if (r.estado === VALIDA) {
    await AsyncStorage.setItem(LICENCIA_KEY, JSON.stringify({ ...lic, idSucursal: r.idSucursal, validadaEn: new Date().toISOString() }));
    return { ok: true, ...r };
  }

  // Sin respuesta (o freno por muchos intentos): se usa la última validación correcta.
  if (r.sinRespuesta || r.estado === BLOQUEADA) {
    const ultima = new Date(lic.validadaEn).getTime();
    const usados = (Date.now() - ultima) / DIA_MS;
    if (Number.isFinite(usados) && usados >= 0 && usados < DIAS_SIN_CONEXION) {
      return { ok: true, ...r, sinConexion: true, diasRestantes: Math.ceil(DIAS_SIN_CONEXION - usados) };
    }
    return { ok: false, ...r, mensaje: `${r.mensaje} Pasaron más de ${DIAS_SIN_CONEXION} días sin validar: conéctate a internet.` };
  }

  if (r.estado === NO_COINCIDE) await borrarLicencia();
  return { ok: false, ...r };
}
