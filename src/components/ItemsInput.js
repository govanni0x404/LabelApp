import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { separarItems, unirItems } from '../utils/texto';
import { colors, radius } from '../theme';

// Lista de items como "pastillas": se agregan de a uno y se quitan con la ✕.
// value / onChange usan el mismo formato de siempre (texto separado por comas),
// así las etiquetas antiguas se cargan igual.
// nuevo / onNuevo: lo que se está escribiendo. Lo guarda la pantalla para no perderlo si se
// toca "Grabar" sin apretar "+" (en el teléfono ese toque no quita el foco del campo).

export default function ItemsInput({ value, onChange, nuevo, onNuevo, placeholder = 'Ej: Sin gluten' }) {
  const items = separarItems(value);

  const agregar = () => {
    // Se permite pegar varios separados por coma
    if (!separarItems(nuevo).length) return;
    onChange(unirItems(value, nuevo));
    onNuevo('');
  };

  const quitar = (idx) => onChange(items.filter((_, i) => i !== idx).join(', '));

  return (
    <View>
      {items.length > 0 && (
        <View style={styles.chips}>
          {items.map((it, idx) => (
            <View key={`${it}-${idx}`} style={styles.chip}>
              <Text style={styles.chipText} numberOfLines={1}>{it}</Text>
              <TouchableOpacity onPress={() => quitar(idx)} hitSlop={8} accessibilityLabel={`Quitar ${it}`}>
                <Ionicons name="close" size={16} color={colors.primary} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={nuevo}
          onChangeText={onNuevo}
          placeholder={items.length ? 'Agregar otro…' : placeholder}
          placeholderTextColor={colors.textSoft}
          onSubmitEditing={agregar}
          onBlur={agregar}
          returnKeyType="done"
          blurOnSubmit={false}
        />
        <TouchableOpacity
          style={[styles.addBtn, !nuevo.trim() && { opacity: 0.4 }]}
          onPress={agregar}
          disabled={!nuevo.trim()}
          accessibilityLabel="Agregar"
        >
          <Ionicons name="add" size={22} color={colors.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%',
    backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingLeft: 12, paddingRight: 8, paddingVertical: 6,
  },
  chipText: { color: colors.primaryDark, fontWeight: '600', fontSize: 13, flexShrink: 1 },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1, backgroundColor: '#f9fafb', borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: colors.text,
  },
  addBtn: {
    width: 44, borderRadius: radius.md, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
});
