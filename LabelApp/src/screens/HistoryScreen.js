import { useMemo, useState, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity,
         StyleSheet, Alert, TextInput, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getLabels, deleteLabel, getPrinter, getSettings } from '../utils/storage';
import { connectPrinter, printLabel } from '../utils/printer';

function parseDateString(value) {
  if (!value) return null;
  const parts = String(value).split(/\D+/).filter(Boolean).map(n => Number(n));
  if (parts.length !== 3) return null;

  let day = parts[0];
  let month = parts[1];
  let year = parts[2];

  if (String(parts[0]).length === 4) {
    year = parts[0];
    month = parts[1];
    day = parts[2];
  }

  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export default function HistoryScreen({ navigation }) {
  const [etiquetas, setEtiquetas] = useState([]);
  const [q, setQ] = useState('');
  const [soloVencidas, setSoloVencidas] = useState(false);
  const [soloPorVencer, setSoloPorVencer] = useState(false);
  const [imprimiendoId, setImprimiendoId] = useState(null);
  const [settings, setSettings] = useState(null);
  const insets = useSafeAreaInsets();

  // Se ejecuta cada vez que entras a esta pantalla
  useFocusEffect(useCallback(() => {
    let cancelled = false;
    getLabels().then(data => {
      if (cancelled) return;
      setEtiquetas([...data].reverse());
    });
    getSettings().then(s => {
      if (cancelled) return;
      setSettings(s);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []));

  const handleEliminar = (id) => {
    Alert.alert('Eliminar', 'Se quitará del historial, pero seguirá existiendo para leerla desde el QR. ¿Continuar?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: async () => {
          await deleteLabel(id);
          setEtiquetas(prev => prev.filter(e => e.id !== id));
        }
      },
    ]);
  };

  const handleDuplicar = (item) => {
    navigation.navigate('LabelForm', { prefill: item });
  };

  const handleImprimirRapido = async (item) => {
    if (imprimiendoId) return;
    setImprimiendoId(item.id);
    try {
      const saved = await getPrinter();
      if (!saved?.id) {
        Alert.alert('Sin impresora', 'Primero guarda una impresora en la sección de impresoras.');
        return;
      }
      const device = await connectPrinter(saved.id);
      await printLabel(device, item, { copies: 1 });
      Alert.alert('✅ Enviado', 'La etiqueta fue enviada a la impresora.');
    } catch (e) {
      Alert.alert('Error al imprimir', e?.message ?? 'No se pudo imprimir.');
    } finally {
      setImprimiendoId(null);
    }
  };

  const data = useMemo(() => {
    const term = String(q ?? '').trim().toLowerCase();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const limit = new Date(today);
    limit.setDate(limit.getDate() + 7);

    return (etiquetas ?? []).filter(item => {
      if (term) {
        const hay = `${item.titulo ?? ''} ${item.nombre ?? ''}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }

      const venc = parseDateString(item.fechaVencimiento);
      const isVencida = venc ? venc.getTime() < today.getTime() : false;
      const isPorVencer = venc ? (venc.getTime() >= today.getTime() && venc.getTime() <= limit.getTime()) : false;

      if (!soloVencidas && !soloPorVencer) return true;
      if (soloVencidas && soloPorVencer) return isVencida || isPorVencer;
      if (soloVencidas) return isVencida;
      return isPorVencer;
    });
  }, [etiquetas, q, soloVencidas, soloPorVencer]);

  return (
    <View style={[styles.container, { paddingBottom: 12 + insets.bottom }]}>
      <View style={styles.searchBox}>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Buscar por título o nombre…"
          style={styles.searchInput}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <View style={styles.filters}>
          <TouchableOpacity
            style={[styles.filterBtn, soloVencidas && styles.filterOn]}
            onPress={() => setSoloVencidas(v => !v)}
          >
            <Text style={[styles.filterText, soloVencidas && styles.filterTextOn]}>Vencidas</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterBtn, soloPorVencer && styles.filterOn]}
            onPress={() => setSoloPorVencer(v => !v)}
          >
            <Text style={[styles.filterText, soloPorVencer && styles.filterTextOn]}>Por vencer</Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={data}
        keyExtractor={item => item.id}
        ListEmptyComponent={<Text style={styles.empty}>No hay etiquetas guardadas</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitulo}>{item.titulo}</Text>
              <Text style={styles.cardNombre}>{item.nombre}</Text>
              {(settings?.fields?.precio?.enabled !== false) && item.precio ? <Text style={styles.cardDetalle}>💲 {item.precio}</Text> : null}
              {item.fechaVencimiento
                ? <Text style={styles.cardDetalle}>📅 Vence: {item.fechaVencimiento}</Text>
                : null}
            </View>
            <View style={styles.cardActions}>
              <TouchableOpacity
                style={styles.btnEditar}
                onPress={() => navigation.navigate('LabelForm', { etiqueta: item })}
              >
                <Text style={styles.btnEditarText}>✏️</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnDuplicar}
                onPress={() => handleDuplicar(item)}
              >
                <Text style={styles.btnDuplicarText}>📄</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnImprimir}
                onPress={() => navigation.navigate('Printer', { etiqueta: item })}
              >
                <Text style={styles.btnImprimirText}>🖨️</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnQuick}
                onPress={() => handleImprimirRapido(item)}
                disabled={imprimiendoId === item.id}
              >
                {imprimiendoId === item.id
                  ? <ActivityIndicator size="small" />
                  : <Text style={styles.btnQuickText}>⚡</Text>
                }
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btnEliminar}
                onPress={() => handleEliminar(item.id)}
              >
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
  container:       { flex: 1, backgroundColor: '#f5f5f5', padding: 12 },
  searchBox:       { marginBottom: 10 },
  searchInput:     { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10,
                     paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#111827' },
  filters:         { flexDirection: 'row', gap: 10, marginTop: 10 },
  filterBtn:       { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 999,
                     paddingVertical: 8, paddingHorizontal: 12 },
  filterOn:        { backgroundColor: '#eef2ff', borderColor: '#6366f1' },
  filterText:      { color: '#374151', fontWeight: '700', fontSize: 12 },
  filterTextOn:    { color: '#4f46e5' },
  empty:           { textAlign: 'center', color: '#9ca3af', marginTop: 60, fontSize: 15 },
  card:            { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10,
                     flexDirection: 'row', alignItems: 'center',
                     shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  cardBody:        { flex: 1 },
  cardTitulo:      { fontSize: 16, fontWeight: '700', color: '#1f2937' },
  cardNombre:      { fontSize: 14, color: '#4b5563', marginTop: 2 },
  cardDetalle:     { fontSize: 12, color: '#6b7280', marginTop: 3 },
  cardActions:     { flexDirection: 'row', gap: 8 },
  btnEditar:       { padding: 8 },
  btnEditarText:   { fontSize: 20 },
  btnDuplicar:     { padding: 8 },
  btnDuplicarText: { fontSize: 20 },
  btnImprimir:     { padding: 8 },
  btnImprimirText: { fontSize: 20 },
  btnQuick:        { padding: 8, minWidth: 32, alignItems: 'center' },
  btnQuickText:    { fontSize: 20 },
  btnEliminar:     { padding: 8 },
  btnEliminarText: { fontSize: 20 },
});
