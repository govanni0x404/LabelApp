import { useCallback, useMemo, useState } from 'react';
import { View, Text, TextInput, FlatList, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { getInventario, borrarInventario } from '../utils/storage';
import { paraBuscar } from '../utils/texto';
import { colors, radius, shadow } from '../theme';

/** Etiquetas de inventario guardadas. Tocar una la abre en el formulario. */
export default function InventoryHistoryScreen({ navigation }) {
  const [lista, setLista] = useState(null);
  const [q, setQ] = useState('');
  const insets = useSafeAreaInsets();

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    getInventario().then(data => {
      if (!cancelled) setLista(data);
    }).catch(() => {
      if (!cancelled) Alert.alert('Error', 'No se pudo leer el inventario.');
    });
    return () => {
      cancelled = true;
    };
  }, []));

  const data = useMemo(() => {
    const term = paraBuscar(q);
    return (lista ?? []).filter(i => paraBuscar(i.titulo, i.grupo, i.serial, i.descripcion, i.ubicacion).includes(term));
  }, [lista, q]);

  const abrir = (item, copia) => navigation.popTo('HiddenInventory', { abrir: { item, copia, vez: Date.now() } });

  const confirmarBorrado = (id) => {
    Alert.alert('Borrar', 'Se borrará para siempre. ¿Continuar?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          try {
            await borrarInventario(id);
            setLista(prev => prev.filter(i => i.id !== id));
          } catch {
            Alert.alert('Error', 'No se pudo borrar.');
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.buscar}>
        <Ionicons name="search" size={18} color={colors.textSoft} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Buscar por grupo, serie, descripción…"
          placeholderTextColor={colors.textSoft}
          style={styles.buscarInput}
          autoCorrect={false}
        />
      </View>
      <FlatList
        data={data}
        keyExtractor={item => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, paddingBottom: 16 + insets.bottom }}
        ListEmptyComponent={lista ? (
          <View style={styles.vacio}>
            <Ionicons name="cube-outline" size={48} color={colors.textSoft} />
            <Text style={styles.vacioText}>
              {q.trim() ? 'Nada coincide con la búsqueda' : 'Aún no hay etiquetas de inventario guardadas'}
            </Text>
          </View>
        ) : null}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => abrir(item, false)} activeOpacity={0.85}>
            <View style={{ flex: 1 }}>
              <Text style={styles.titulo} numberOfLines={1}>{item.descripcion || item.grupo || item.serial}</Text>
              <Text style={styles.detalle} numberOfLines={2}>
                {[item.grupo, item.serial, item.ubicacion, item.cantidad ? `Cant. ${item.cantidad}` : '', item.fecha]
                  .filter(Boolean).join(' · ')}
              </Text>
            </View>
            <TouchableOpacity style={styles.btn} onPress={() => abrir(item, true)} accessibilityLabel="Duplicar">
              <Ionicons name="copy-outline" size={20} color={colors.violet} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.btn} onPress={() => confirmarBorrado(item.id)} accessibilityLabel="Borrar">
              <Ionicons name="trash-outline" size={20} color={colors.danger} />
            </TouchableOpacity>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  buscar: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, margin: 12, marginBottom: 0,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12,
  },
  buscarInput: { flex: 1, paddingVertical: 11, fontSize: 14, color: colors.text },
  vacio: { alignItems: 'center', marginTop: 60, gap: 10 },
  vacioText: { textAlign: 'center', color: colors.textSoft, fontSize: 15 },
  card: {
    backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, marginBottom: 10,
    flexDirection: 'row', alignItems: 'center', gap: 6, ...shadow,
  },
  titulo: { fontSize: 16, fontWeight: '700', color: colors.text },
  detalle: { fontSize: 12, color: colors.textMuted, marginTop: 3, lineHeight: 17 },
  btn: { padding: 8 },
});
