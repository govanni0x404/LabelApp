import { View, Text, StyleSheet } from 'react-native';

import {
  NUTRICION_CONFIG_DEFECTO, normalizarNutricion, tieneNutricion, filasTabla,
  calcularSellos, formatNum, textoPorcion, num,
} from '../utils/nutrition';
import SellosPreview from './SellosPreview';
import { colors } from '../theme';

// Vista previa de la información nutricional, igual a lo que se imprime.
export default function NutritionPreview({ nutricion, cfg: cfgIn }) {
  const cfg = { ...NUTRICION_CONFIG_DEFECTO, ...(cfgIn ?? {}) };
  const n = normalizarNutricion(nutricion);
  if (!tieneNutricion(n, cfg)) return null;

  const filas = filasTabla(n, cfg);
  const porcion = textoPorcion(n);
  const mostrarPorcion = cfg.porPorcion && Boolean(num(n.porcionCantidad));
  const mostrar100 = cfg.por100 || !mostrarPorcion;
  const unidad = n.porcionUnidad === 'ml' ? 'ml' : 'g';
  const sellos = cfg.sellos && n.incluirSellos ? calcularSellos(n) : [];

  return (
    <View style={styles.box}>
      {filas.length > 0 && (
        <View style={styles.table}>
          <Text style={styles.title}>INFORMACIÓN NUTRICIONAL</Text>
          {porcion ? <Text style={styles.small}>Porción: {porcion}</Text> : null}
          {num(n.porcionesEnvase) ? (
            <Text style={styles.small}>Porciones por envase: {formatNum(num(n.porcionesEnvase), 'g')}</Text>
          ) : null}
          <View style={[styles.row, styles.headRow]}>
            <Text style={styles.cellLabel} />
            {mostrar100 && <Text style={styles.cellHead}>100 {unidad}</Text>}
            {mostrarPorcion && <Text style={styles.cellHead}>1 porción</Text>}
          </View>
          {filas.map(f => (
            <View key={f.key} style={styles.row}>
              <Text style={[styles.cellLabel, f.sub && { paddingLeft: 10 }]}>{f.label} ({f.unidad})</Text>
              {mostrar100 && <Text style={styles.cell}>{formatNum(f.por100, f.unidad)}</Text>}
              {mostrarPorcion && <Text style={styles.cell}>{formatNum(f.porPorcion, f.unidad)}</Text>}
            </View>
          ))}
        </View>
      )}
      {sellos.length > 0 && <SellosPreview sellos={sellos} size={64} />}
      {cfg.ingredientes && n.ingredientes.trim() ? (
        <Text style={styles.small}><Text style={styles.bold}>Ingredientes: </Text>{n.ingredientes.trim()}</Text>
      ) : null}
      {cfg.alergenos && n.alergenos.trim() ? (
        <Text style={[styles.small, styles.bold]}>CONTIENE: {n.alergenos.trim()}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, marginTop: 4 },
  table: { borderWidth: 1.5, borderColor: colors.text, padding: 8 },
  title: { fontWeight: '900', fontSize: 13, color: colors.text, textAlign: 'center', marginBottom: 4 },
  small: { fontSize: 12, color: colors.text },
  bold: { fontWeight: '800' },
  row: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.textSoft, paddingVertical: 2 },
  headRow: { borderTopWidth: 1.5, borderTopColor: colors.text, marginTop: 4 },
  cellLabel: { flex: 1, fontSize: 12, color: colors.text },
  cellHead: { width: 70, textAlign: 'right', fontSize: 11, fontWeight: '800', color: colors.text },
  cell: { width: 70, textAlign: 'right', fontSize: 12, color: colors.text },
});
