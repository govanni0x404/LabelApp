// Información nutricional (formato chileno, igual que mipdv_web: valores por 100 g/ml y por porción)
// y sellos "ALTO EN" según los límites del Decreto 13/2015 del Minsal (Ley 20.606, etapa final).

// grupo: 'base' siempre disponible, 'grasas' = grasas detalladas, 'fibra' = fibra dietética.
// sub: se imprime con sangría (es parte de la línea anterior).
export const NUTRIENTES = [
  { key: 'energia', label: 'Energía', unidad: 'kcal', corto: 'Energia (kcal)', largo: 'Energia (kcal)', grupo: 'base' },
  { key: 'proteinas', label: 'Proteínas', unidad: 'g', corto: 'Proteinas (g)', largo: 'Proteinas (g)', grupo: 'base' },
  { key: 'grasaTotal', label: 'Grasa total', unidad: 'g', corto: 'Grasa total (g)', largo: 'Grasa total (g)', grupo: 'base' },
  { key: 'grasaSaturada', label: 'Grasa saturada', unidad: 'g', corto: ' G. satur. (g)', largo: ' Grasa saturada (g)', grupo: 'grasas', sub: true },
  { key: 'grasaMono', label: 'Grasa monoinsaturada', unidad: 'g', corto: ' G. monoins. (g)', largo: ' Grasa monoinsat. (g)', grupo: 'grasas', sub: true },
  { key: 'grasaPoli', label: 'Grasa poliinsaturada', unidad: 'g', corto: ' G. poliins. (g)', largo: ' Grasa poliinsat. (g)', grupo: 'grasas', sub: true },
  { key: 'grasaTrans', label: 'Grasa trans', unidad: 'g', corto: ' G. trans (g)', largo: ' Grasa trans (g)', grupo: 'grasas', sub: true },
  { key: 'colesterol', label: 'Colesterol', unidad: 'mg', corto: 'Colesterol (mg)', largo: 'Colesterol (mg)', grupo: 'grasas' },
  { key: 'carbohidratos', label: 'H. de C. disponibles', unidad: 'g', corto: 'H.C. disp. (g)', largo: 'H. de C. disponibles (g)', grupo: 'base' },
  { key: 'azucares', label: 'Azúcares totales', unidad: 'g', corto: ' Azucares (g)', largo: ' Azucares totales (g)', grupo: 'base', sub: true },
  { key: 'fibra', label: 'Fibra dietética', unidad: 'g', corto: 'Fibra diet. (g)', largo: 'Fibra dietetica (g)', grupo: 'fibra' },
  { key: 'sodio', label: 'Sodio', unidad: 'mg', corto: 'Sodio (mg)', largo: 'Sodio (mg)', grupo: 'base' },
];

// Límites por 100 g (sólidos) o 100 ml (líquidos).
const LIMITES = {
  solido: { energia: 275, sodio: 400, azucares: 10, grasaSaturada: 4 },
  liquido: { energia: 70, sodio: 100, azucares: 5, grasaSaturada: 3 },
};

export const SELLOS = [
  { key: 'energia', texto: 'CALORÍAS', textoImpresion: 'CALORIAS' },
  { key: 'azucares', texto: 'AZÚCARES', textoImpresion: 'AZUCARES' },
  { key: 'grasaSaturada', texto: 'GRASAS SATURADAS', textoImpresion: 'GRASAS SATURADAS' },
  { key: 'sodio', texto: 'SODIO', textoImpresion: 'SODIO' },
];

export const NUTRICION_VACIA = {
  activa: false,
  porcionCantidad: '',
  porcionUnidad: 'g',
  medidaCasera: '',
  porcionesEnvase: '',
  valores: {},
  incluirSellos: true,
  ingredientes: '',
  alergenos: '',
};

// Qué partes se muestran/imprimen (se cambian en Configuración).
export const NUTRICION_CONFIG_DEFECTO = {
  enabled: false,
  por100: true,
  porPorcion: true,
  grasasDetalle: true,
  fibra: true,
  sellos: true,
  ingredientes: true,
  alergenos: true,
  letraChica: false, // tabla con letra B (más corta). Solo si la impresora la soporta.
};

/** Une lo guardado en una etiqueta con los valores por defecto. */
export function normalizarNutricion(n) {
  const src = n && typeof n === 'object' ? n : {};
  return {
    ...NUTRICION_VACIA,
    ...src,
    valores: { ...(src.valores ?? {}) },
  };
}

/** "2,5" o "2.5" → 2.5. Vacío o inválido → null. */
export function num(value) {
  const s = String(value ?? '').trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Formato chileno: kcal y mg sin decimales, g con 1 decimal (sin ",0"). */
export function formatNum(value, unidad) {
  if (value === null || value === undefined) return '';
  if (unidad === 'kcal' || unidad === 'mg') return String(Math.round(value));
  const r = Math.round(value * 10) / 10;
  return String(r).replace('.', ',');
}

/** Nutrientes visibles según la configuración. */
export function nutrientesVisibles(cfg) {
  const c = { ...NUTRICION_CONFIG_DEFECTO, ...(cfg ?? {}) };
  return NUTRIENTES.filter(n => n.grupo === 'base'
    || (n.grupo === 'grasas' && c.grasasDetalle)
    || (n.grupo === 'fibra' && c.fibra));
}

/** Filas de la tabla: [{ ...nutriente, por100, porPorcion }] solo con valores escritos. */
export function filasTabla(nutricion, cfg) {
  const n = normalizarNutricion(nutricion);
  const porcion = num(n.porcionCantidad);
  return nutrientesVisibles(cfg)
    .map(def => {
      const base = num(n.valores?.[def.key]);
      if (base === null) return null;
      return {
        ...def,
        por100: base,
        porPorcion: porcion ? (base * porcion) / 100 : null,
      };
    })
    .filter(Boolean);
}

/** Sellos "ALTO EN" que corresponden, según los valores por 100 g/ml. */
export function calcularSellos(nutricion) {
  const n = normalizarNutricion(nutricion);
  const limites = n.porcionUnidad === 'ml' ? LIMITES.liquido : LIMITES.solido;
  return SELLOS.filter(s => {
    const v = num(n.valores?.[s.key]);
    return v !== null && v > limites[s.key];
  });
}

/** ¿Hay algo que imprimir? */
export function tieneNutricion(nutricion, cfg) {
  const c = { ...NUTRICION_CONFIG_DEFECTO, ...(cfg ?? {}) };
  const n = normalizarNutricion(nutricion);
  if (!c.enabled || !n.activa) return false;
  return filasTabla(n, c).length > 0
    || Boolean(c.ingredientes && n.ingredientes.trim())
    || Boolean(c.alergenos && n.alergenos.trim());
}

/** Texto "Porción: 30 g (1 taza)". */
export function textoPorcion(nutricion) {
  const n = normalizarNutricion(nutricion);
  const cant = num(n.porcionCantidad);
  if (!cant) return '';
  const casera = n.medidaCasera.trim() ? ` (${n.medidaCasera.trim()})` : '';
  return `${formatNum(cant, n.porcionUnidad)} ${n.porcionUnidad}${casera}`;
}
