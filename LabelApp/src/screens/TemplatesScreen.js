import { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTemplates, deleteTemplate } from '../utils/storage';

export default function TemplatesScreen({ navigation }) {
  const [plantillas, setPlantillas] = useState([]);
  const insets = useSafeAreaInsets();

  useFocusEffect(useCallback(() => {
    getTemplates().then(data => setPlantillas([...data].reverse()));
  }, []));

  const handleEliminar = (id) => {
    Alert.alert('Eliminar', 'Se quitará de la lista, pero quedará guardada como no vigente. ¿Continuar?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await deleteTemplate(id);
          setPlantillas(prev => prev.filter(p => p.id !== id));
        },
      },
    ]);
  };

  const handleUsar = (tpl) => {
    const data = tpl?.data ?? null;
    if (!data) {
      Alert.alert('Plantilla', 'Esta plantilla no tiene datos.');
      return;
    }
    navigation.navigate('LabelForm', { prefill: data, templateId: tpl.id });
  };

  return (
    <View style={[styles.container, { paddingBottom: 12 + insets.bottom }]}>
      <Text style={styles.info}>
        Las plantillas te permiten crear etiquetas nuevas sin reescribir todo. Se guardan desde el formulario con “Guardar como plantilla”.
      </Text>

      <FlatList
        data={plantillas}
        keyExtractor={item => item.id}
        ListEmptyComponent={<Text style={styles.empty}>No hay plantillas guardadas</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitulo}>{item.nombre ?? 'Plantilla'}</Text>
              <Text style={styles.cardDetalle}>Creada: {String(item.creadoEn ?? '').slice(0, 10)}</Text>
            </View>
            <View style={styles.cardActions}>
              <TouchableOpacity style={styles.btnUsar} onPress={() => handleUsar(item)}>
                <Text style={styles.btnUsarText}>➕</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnEliminar} onPress={() => handleEliminar(item.id)}>
                <Text style={styles.btnEliminarText}>🗑️</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5', padding: 12 },
  info: { color: '#4b5563', fontSize: 13, marginBottom: 10, lineHeight: 18 },
  empty: { textAlign: 'center', color: '#9ca3af', marginTop: 60, fontSize: 15 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10,
          flexDirection: 'row', alignItems: 'center',
          shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  cardBody: { flex: 1 },
  cardTitulo: { fontSize: 16, fontWeight: '700', color: '#1f2937' },
  cardDetalle: { fontSize: 12, color: '#6b7280', marginTop: 4 },
  cardActions: { flexDirection: 'row', gap: 8 },
  btnUsar: { padding: 8 },
  btnUsarText: { fontSize: 20 },
  btnEliminar: { padding: 8 },
  btnEliminarText: { fontSize: 20 },
});
