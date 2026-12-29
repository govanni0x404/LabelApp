import { useCallback, useState } from 'react';
import { View, Text, SectionList, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import {
  getPapelera, restaurarEtiqueta, restaurarPlantilla, borrarEtiquetaDefinitivo, borrarPlantillaDefinitivo,
} from '../utils/storage';
import { formatDate } from '../utils/dates';
import { colors, radius, shadow } from '../theme';

const ACCIONES = {
  etiquetas: { restaurar: restaurarEtiqueta, borrar: borrarEtiquetaDefinitivo, aviso: 'Su QR impreso tampoco se podrá abrir.' },
  plantillas: { restaurar: restaurarPlantilla, borrar: borrarPlantillaDefinitivo, aviso: '' },
};

export default function TrashScreen() {
  const [papelera, setPapelera] = useState(null);
  const insets = useSafeAreaInsets();

  const cargar = useCallback(async () => {
    try {
      setPapelera(await getPapelera());
    } catch {
      Alert.alert('Error', 'No se pudo leer la papelera.');
    }
  }, []);

  useFocusEffect(useCallback(() => {
    cargar();
  }, [cargar]));

  const hacer = async (accion, id) => {
    try {
      await accion(id);
    } catch {
      Alert.alert('Error', 'No se pudo completar la acción.');
    }
    await cargar();
  };

  const confirmarBorrado = (tipo, id) => {
    const { borrar, aviso } = ACCIONES[tipo];
    Alert.alert('Borrar para siempre', `Esto no se puede deshacer. ${aviso}`.trim(), [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => hacer(borrar, id) },
    ]);
  };

  const secciones = [
    { tipo: 'etiquetas', title: 'Etiquetas', data: papelera?.etiquetas ?? [] },
    { tipo: 'plantillas', title: 'Plantillas', data: papelera?.plantillas ?? [] },
  ].filter(s => s.data.length);

  return (
    <SectionList
      style={styles.container}
      contentContainerStyle={{ padding: 12, paddingBottom: 16 + insets.bottom }}
      sections={secciones}
      keyExtractor={item => item.id}
      stickySectionHeadersEnabled={false}
      ListEmptyComponent={papelera ? (
        <View style={styles.emptyBox}>
          <Ionicons name="trash-outline" size={48} color={colors.textSoft} />
          <Text style={styles.empty}>La papelera está vacía</Text>
        </View>
      ) : null}
      renderSectionHeader={({ section }) => <Text style={styles.seccion}>{section.title}</Text>}
      renderItem={({ item, section }) => (
        <View style={styles.card}>
          <View style={{ flex: 1 }}>
            <Text style={styles.titulo} numberOfLines={1}>{item.titulo || item.nombre || 'Sin título'}</Text>
            <Text style={styles.detalle} numberOfLines={2}>
              {[section.tipo === 'etiquetas' ? item.nombre : item.data?.nombre,
                item.eliminadoEn ? `Borrada el ${formatDate(new Date(item.eliminadoEn))}` : null].filter(Boolean).join('\n')}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.btnRecuperar}
            onPress={() => hacer(ACCIONES[section.tipo].restaurar, item.id)}
          >
            <Text style={styles.btnRecuperarText}>Recuperar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.btnBorrar}
            onPress={() => confirmarBorrado(section.tipo, item.id)}
            accessibilityLabel="Borrar para siempre"
          >
            <Ionicons name="close-circle-outline" size={22} color={colors.danger} />
          </TouchableOpacity>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  seccion: { fontSize: 13, fontWeight: '800', color: colors.textMuted, marginBottom: 8, marginTop: 4 },
  emptyBox: { alignItems: 'center', marginTop: 60, gap: 10 },
  empty: { textAlign: 'center', color: colors.textSoft, fontSize: 15 },
  card: {
    backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, marginBottom: 10,
    flexDirection: 'row', alignItems: 'center', gap: 10, ...shadow,
  },
  titulo: { fontSize: 16, fontWeight: '700', color: colors.text },
  detalle: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
  btnRecuperar: { backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingVertical: 7, paddingHorizontal: 14 },
  btnRecuperarText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  btnBorrar: { padding: 6 },
});
