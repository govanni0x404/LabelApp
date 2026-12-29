import { View, Text, TextInput, TouchableOpacity, Switch, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import {
  NUTRICION_CONFIG_DEFECTO, normalizarNutricion, nutrientesVisibles, calcularSellos,
} from '../utils/nutrition';
import SellosPreview from './SellosPreview';
import { colors, radius, shadow } from '../theme';

// Nombres cortos para que quepan 3 por fila en el teléfono
const ETIQUETA_CORTA = {
  energia: 'Energía kcal',
  proteinas: 'Proteínas g',
  grasaTotal: 'Grasa total g',
  grasaSaturada: 'G. saturada g',
  grasaMono: 'G. monoins. g',
  grasaPoli: 'G. poliins. g',
  grasaTrans: 'G. trans g',
  colesterol: 'Colesterol mg',
  carbohidratos: 'H. de C. g',
  azucares: 'Azúcares g',
  fibra: 'Fibra g',
  sodio: 'Sodio mg',
};

/**
 * Sección "Información nutricional" del formulario de etiqueta.
 * value: objeto nutricion de la etiqueta. cfg: settings.nutricion. onChange(nuevoValor).
 */
export default function NutritionForm({ value, cfg: cfgIn, onChange }) {
  const cfg = { ...NUTRICION_CONFIG_DEFECTO, ...(cfgIn ?? {}) };
  const n = normalizarNutricion(value);
  const set = (patch) => onChange({ ...n, ...patch });
  const setValor = (key, v) => set({ valores: { ...n.valores, [key]: v.replace(/[^\d.,]/g, '') } });
  const unidad = n.porcionUnidad === 'ml' ? 'ml' : 'g';
  const sellos = calcularSellos(n);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <Ionicons name="nutrition-outline" size={20} color={colors.emerald} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Información nutricional</Text>
          <Text style={styles.subtitle}>Los campos vacíos no se imprimen</Text>
        </View>
        <Switch
          value={n.activa}
          onValueChange={v => set({ activa: v })}
          trackColor={{ true: colors.emerald, false: colors.border }}
          thumbColor={colors.white}
        />
      </View>

      {n.activa && (
        <>
          <View style={[styles.row, { marginTop: 12 }]}>
            {[['g', 'Sólido · g'], ['ml', 'Líquido · ml']].map(([u, txt]) => (
              <TouchableOpacity
                key={u}
                style={[styles.pill, unidad === u && styles.pillOn]}
                onPress={() => set({ porcionUnidad: u })}
              >
                <Text style={[styles.pillText, unidad === u && styles.pillTextOn]}>{txt}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Porción ({unidad})</Text>
              <TextInput
                style={styles.input}
                value={n.porcionCantidad}
                onChangeText={t => set({ porcionCantidad: t.replace(/[^\d.,]/g, '') })}
                keyboardType="decimal-pad"
                placeholder="30"
                placeholderTextColor={colors.textSoft}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Porc./envase</Text>
              <TextInput
                style={styles.input}
                value={n.porcionesEnvase}
                onChangeText={t => set({ porcionesEnvase: t.replace(/[^\d.,]/g, '') })}
                keyboardType="decimal-pad"
                placeholder="6"
                placeholderTextColor={colors.textSoft}
              />
            </View>
            <View style={{ flex: 1.3 }}>
              <Text style={styles.label}>Medida casera</Text>
              <TextInput
                style={styles.input}
                value={n.medidaCasera}
                onChangeText={t => set({ medidaCasera: t })}
                placeholder="1 taza"
                placeholderTextColor={colors.textSoft}
              />
            </View>
          </View>

          <Text style={styles.section}>Valores por 100 {unidad}</Text>
          <View style={styles.grid}>
            {nutrientesVisibles(cfg).map(def => (
              <View key={def.key} style={styles.gridItem}>
                <Text style={styles.label} numberOfLines={1}>{ETIQUETA_CORTA[def.key] ?? def.label}</Text>
                <TextInput
                  style={styles.input}
                  value={String(n.valores?.[def.key] ?? '')}
                  onChangeText={t => setValor(def.key, t)}
                  keyboardType="decimal-pad"
                  placeholder="—"
                  placeholderTextColor={colors.textSoft}
                />
              </View>
            ))}
          </View>

          {cfg.sellos && (
            <View style={styles.sellosBox}>
              <View style={styles.sellosHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sellosTitle}>Sellos “ALTO EN”</Text>
                  <Text style={styles.hint}>
                    Se calculan solos con los límites del Minsal. Solo van si al producto se le agregó azúcar,
                    sodio o grasas saturadas.
                  </Text>
                </View>
                <Switch
                  value={n.incluirSellos}
                  onValueChange={v => set({ incluirSellos: v })}
                  trackColor={{ true: colors.text, false: colors.border }}
                  thumbColor={colors.white}
                />
              </View>
              {n.incluirSellos && (sellos.length
                ? <SellosPreview sellos={sellos} />
                : <Text style={styles.hint}>Con estos valores no corresponde ningún sello.</Text>)}
            </View>
          )}

          {cfg.ingredientes && (
            <>
              <Text style={styles.label}>Ingredientes</Text>
              <TextInput
                style={[styles.input, styles.multi]}
                value={n.ingredientes}
                onChangeText={t => set({ ingredientes: t })}
                placeholder="Ej: Harina de trigo, avena, miel…"
                placeholderTextColor={colors.textSoft}
                multiline
              />
            </>
          )}

          {cfg.alergenos && (
            <>
              <Text style={styles.label}>Alérgenos (Contiene)</Text>
              <TextInput
                style={styles.input}
                value={n.alergenos}
                onChangeText={t => set({ alergenos: t })}
                placeholder="Ej: gluten, leche, puede contener maní"
                placeholderTextColor={colors.textSoft}
              />
            </>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, marginTop: 12, ...shadow },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerIcon: {
    width: 40, height: 40, borderRadius: 12, backgroundColor: `${colors.emerald}1a`,
    alignItems: 'center', justifyContent: 'center',
  },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  section: { fontSize: 13, fontWeight: '800', color: colors.emerald, marginTop: 14, textTransform: 'uppercase', letterSpacing: 0.5 },
  label: { fontSize: 11, fontWeight: '600', color: colors.textMuted, marginBottom: 4, marginTop: 10 },
  input: {
    backgroundColor: '#f9fafb', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: 10, paddingVertical: 8, fontSize: 15, color: colors.text,
  },
  multi: { minHeight: 56, textAlignVertical: 'top' },
  row: { flexDirection: 'row', gap: 8 },
  pill: {
    flex: 1, alignItems: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.pill, paddingVertical: 9,
  },
  pillOn: { backgroundColor: '#ecfdf5', borderColor: colors.emerald },
  pillText: { fontWeight: '700', color: colors.textMuted },
  pillTextOn: { color: colors.emerald },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  gridItem: { width: '31.5%' },
  sellosBox: { marginTop: 12, backgroundColor: '#f9fafb', borderRadius: radius.md, padding: 12, gap: 10 },
  sellosHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sellosTitle: { fontSize: 14, fontWeight: '800', color: colors.text },
  hint: { fontSize: 12, color: colors.textMuted, marginTop: 2, lineHeight: 16 },
});
