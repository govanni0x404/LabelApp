import { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { getTemplates, deleteTemplate } from '../utils/storage';
import { parseDateString } from '../utils/dates';
import { colors, radius, shadow } from '../theme';

// "Leche entera · dura 7 días" para mostrar bajo el nombre de la plantilla.
function detalle(tpl) {
  const d = tpl?.data ?? {};
  const cre = parseDateString(d.fechaCreacion);
  const venc = parseDateString(d.fechaVencimiento);
  const dias = cre && venc ? Math.round((venc - cre) / 86400000) : null;
  const partes = [];
  if (d.nombre) partes.push(String(d.nombre));
  if (dias !== null && dias >= 0) partes.push(`dura ${dias} día${dias === 1 ? '' : 's'}`);
  if (d.nutricion?.activa) partes.push('nutricional');
  return partes.join(' · ');
}

export default function TemplatesScreen({ navigation }) {
  const [plantillas, setPlantillas] = useState([]);
  const insets = useSafeAreaInsets();

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    getTemplates().then(data => {
      if (!cancelled) setPlantillas([...data].reverse());
    }).catch(() => {
      if (!cancelled) Alert.alert('Error', 'No se pudieron leer las plantillas.');
    });
    return () => {
      cancelled = true;
    };
  }, []));

  const handleEliminar = (id) => {
    Alert.alert('Eliminar', 'Se quitará de la lista, pero quedará guardada como no vigente. ¿Continuar?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteTemplate(id);
            setPlantillas(prev => prev.filter(p => p.id !== id));
          } catch {
            Alert.alert('Error', 'No se pudo eliminar la plantilla.');
          }
        },
      },
    ]);
  };

  const handleUsar = (tpl) => {
    if (!tpl?.data) {
      Alert.alert('Plantilla', 'Esta plantilla no tiene datos.');
      return;
    }
    navigation.navigate('LabelForm', { prefill: tpl.data, templateId: tpl.id });
  };

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={{ padding: 12, paddingBottom: 16 + insets.bottom }}
      data={plantillas}
      keyExtractor={item => item.id}
      ListHeaderComponent={
        <View style={styles.info}>
          <Ionicons name="information-circle-outline" size={20} color={colors.primary} />
          <Text style={styles.infoText}>
            Toca una plantilla para crear una etiqueta nueva con hoy como fecha de creación. Se guardan desde el
            formulario con “Guardar como plantilla”.
          </Text>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.emptyBox}>
          <Ionicons name="albums-outline" size={48} color={colors.textSoft} />
          <Text style={styles.empty}>No hay plantillas guardadas</Text>
        </View>
      }
      renderItem={({ item }) => (
        <TouchableOpacity style={styles.card} onPress={() => handleUsar(item)} activeOpacity={0.85}>
          <View style={styles.cardIcon}>
            <Ionicons name="star" size={20} color={colors.violet} />
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.cardTitulo} numberOfLines={1}>{item.nombre ?? 'Plantilla'}</Text>
            <Text style={styles.cardDetalle} numberOfLines={1}>{detalle(item) || 'Sin datos'}</Text>
          </View>
          <TouchableOpacity style={styles.btnUsar} onPress={() => handleUsar(item)}>
            <Text style={styles.btnUsarText}>Usar</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btnEliminar} onPress={() => handleEliminar(item.id)} accessibilityLabel="Eliminar">
            <Ionicons name="trash-outline" size={20} color={colors.danger} />
          </TouchableOpacity>
        </TouchableOpacity>
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  info: {
    flexDirection: 'row', gap: 8, backgroundColor: colors.primarySoft, borderRadius: radius.md,
    padding: 12, marginBottom: 12,
  },
  infoText: { flex: 1, color: colors.primaryDark, fontSize: 13, lineHeight: 18 },
  emptyBox: { alignItems: 'center', marginTop: 60, gap: 10 },
  empty: { textAlign: 'center', color: colors.textSoft, fontSize: 15 },
  card: {
    backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, marginBottom: 10,
    flexDirection: 'row', alignItems: 'center', gap: 12, ...shadow,
  },
  cardIcon: {
    width: 40, height: 40, borderRadius: 12, backgroundColor: `${colors.violet}1a`,
    alignItems: 'center', justifyContent: 'center',
  },
  cardBody: { flex: 1 },
  cardTitulo: { fontSize: 16, fontWeight: '700', color: colors.text },
  cardDetalle: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
  btnUsar: { backgroundColor: colors.primary, borderRadius: radius.pill, paddingVertical: 7, paddingHorizontal: 14 },
  btnUsarText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  btnEliminar: { padding: 6 },
});
