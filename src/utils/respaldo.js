// Respaldo: guarda etiquetas, plantillas, inventario y configuración en un archivo, y lo vuelve a cargar.
// La ApiKey y la impresora NO van en el archivo.

import { datosParaRespaldo, agregarDesdeRespaldo } from './storage';
import { formatDate } from './dates';

const TIPO = 'respaldo-labelapp';
const FORMATO = 1;

export async function crearRespaldo() {
  return JSON.stringify({
    tipo: TIPO, formato: FORMATO, creadoEn: new Date().toISOString(), ...(await datosParaRespaldo()),
  });
}

// ─── Limpieza de lo que viene en el archivo ───────────────────────────────────

const esObjeto = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const texto = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const fechaIso = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);
const CAMPOS = ['titulo', 'nombre', 'descripcion', 'items', 'precio', 'cantidad', 'fechaCreacion', 'fechaVencimiento'];

function limpiarCampos(src) {
  const out = {};
  CAMPOS.forEach(k => { out[k] = texto(src[k]); });
  const n = src.nutricion;
  if (esObjeto(n)) {
    const valores = {};
    Object.entries(esObjeto(n.valores) ? n.valores : {}).forEach(([k, v]) => { valores[k] = texto(v); });
    out.nutricion = {
      activa: n.activa === true,
      incluirSellos: n.incluirSellos !== false,
      porcionUnidad: n.porcionUnidad === 'ml' ? 'ml' : 'g',
      porcionCantidad: texto(n.porcionCantidad),
      porcionesEnvase: texto(n.porcionesEnvase),
      medidaCasera: texto(n.medidaCasera),
      ingredientes: texto(n.ingredientes),
      alergenos: texto(n.alergenos),
      valores,
    };
  }
  return out;
}

function limpiarConfiguracion(c) {
  const fields = {};
  CAMPOS.forEach(k => {
    const f = esObjeto(c.fields) ? c.fields[k] : null;
    if (esObjeto(f)) fields[k] = { label: texto(f.label), enabled: f.enabled !== false };
  });
  const nutricion = {};
  Object.entries(esObjeto(c.nutricion) ? c.nutricion : {}).forEach(([k, v]) => { nutricion[k] = v === true; });
  return {
    paperSize: c.paperSize === '80' ? '80' : '58',
    lineWidth: c.paperSize === '80' ? 48 : 32,
    autoExpiryDays: Number(c.autoExpiryDays) || 0,
    defaultCopies: Number(c.defaultCopies) || 1,
    printDelayMs: Number(c.printDelayMs) || 0,
    fields,
    nutricion,
  };
}

const CAMPOS_INVENTARIO = ['titulo', 'grupo', 'serial', 'descripcion', 'ubicacion', 'cantidad', 'fecha', 'footer'];
function limpiarInventario(src) {
  const out = { id: texto(src.id), actualizadoEn: fechaIso(src.actualizadoEn) };
  CAMPOS_INVENTARIO.forEach(k => { out[k] = texto(src[k]); });
  return out;
}

const base = (src) => ({
  id: texto(src.id),
  creadoEn: fechaIso(src.creadoEn),
  vigente: src.vigente !== false,
  eliminadoEn: fechaIso(src.eliminadoEn),
});

const lista = (v, convertir) => (Array.isArray(v) ? v : []).filter(x => esObjeto(x) && texto(x.id)).map(convertir);

/** Lee el texto del archivo. Lanza un error claro si no es un respaldo de LabelApp. */
export function leerRespaldo(contenido) {
  let d = null;
  try {
    d = JSON.parse(String(contenido).replace(/^\ufeff/, ''));
  } catch {}
  if (!esObjeto(d) || d.tipo !== TIPO) throw new Error('Este archivo no es un respaldo de LabelApp.');
  if (!(Number(d.formato) <= FORMATO)) throw new Error('El respaldo es de una versión más nueva. Actualiza la app primero.');
  return {
    creadoEn: fechaIso(d.creadoEn),
    etiquetas: lista(d.etiquetas, e => ({ ...limpiarCampos(e), ...base(e) })),
    plantillas: lista(d.plantillas, p => ({
      ...base(p), nombre: texto(p.nombre), data: limpiarCampos(esObjeto(p.data) ? p.data : {}),
    })),
    inventario: lista(d.inventario, limpiarInventario), // los respaldos de la 1.5.0 no lo traen
    configuracion: esObjeto(d.configuracion) ? limpiarConfiguracion(d.configuracion) : null,
  };
}

// ─── Archivos del teléfono ────────────────────────────────────────────────────
// Las librerías se cargan al usarlas: no existen en web ni en las pruebas.

/** Crea el archivo y abre "Compartir" para guardarlo en Drive, WhatsApp, correo, etc. */
export async function exportarRespaldo() {
  const { File, Paths } = require('expo-file-system');
  const Sharing = require('expo-sharing');
  const contenido = await crearRespaldo();
  if (!(await Sharing.isAvailableAsync())) throw new Error('Este teléfono no permite compartir archivos.');
  const nombre = `LabelApp-respaldo-${formatDate(new Date()).split('/').reverse().join('-')}.json`;
  const archivo = new File(Paths.cache, nombre);
  archivo.create({ overwrite: true });
  archivo.write(contenido);
  await Sharing.shareAsync(archivo.uri, { mimeType: 'application/json', dialogTitle: 'Guardar respaldo' });
}

/** Deja elegir un archivo y lo lee. Devuelve null si el usuario cancela. */
export async function elegirRespaldo() {
  const { File } = require('expo-file-system');
  const DocumentPicker = require('expo-document-picker');
  // Todos los tipos: algunos teléfonos no reconocen los .json y los muestran en gris
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.[0]) return null;
  const { uri, size } = r.assets[0];
  if (size > 50 * 1024 * 1024) throw new Error('El archivo es demasiado grande para ser un respaldo.');
  return leerRespaldo(await new File(uri).text());
}

/** Agrega lo que falte. Lo que ya está en el teléfono no se toca. */
export const cargarRespaldo = (respaldo) => agregarDesdeRespaldo(respaldo);
