import { useMemo, useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet, Alert, TextInput, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { getLabels, deleteLabel, getPrinter, getSettings } from '../utils/storage';
import { connectPrinter, printLabel } from '../utils/printer';
import { getExpiryStatus } from '../utils/dates';
import { colors, radius, shadow } from '../theme';

const BADGE = {
  vencida: { text: 'Vencida', bg: colors.dangerSoft, fg: colors.danger },
  porVencer: { text: 'Por vencer', bg: colors.warningSoft, fg: colors.warning },
};

function ActionBtn({ icon, label, color = colors.textMuted, onPress, loading, disabled }) {
  return (
    <TouchableOpacity style={styles.action} onPress={onPress} disabled={disabled} accessibilityLabel={label}>
      {loading
        ? <ActivityIndicator size="small" color={color} />
        : <Ionicons name={icon} size={20} color={color} />}
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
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
      if (!cancelled) setEtiquetas([...data].reverse());
    });
    getSettings().then(s => {
      if (!cancelled) setSettings(s);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []));

  const handleEliminar = (id) => {
    Alert.alert('Eliminar', 'Se quitará del historial, pero seguirá existiendo para leerla desde el QR. ¿Continuar?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          await deleteLabel(id);
          setEtiquetas(prev => prev.filter(e => e.id !== id));
        },
      },
    ]);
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
    return (etiquetas ?? []).filter(item => {
      if (term) {
        const hay = `${item.titulo ?? ''} ${item.nombre ?? ''}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      if (!soloVencidas && !soloPorVencer) return true;
      const estado = getExpiryStatus(item.fechaVencimiento);
      return (soloVencidas && estado === 'vencida') || (soloPorVencer && estado === 'porVencer');
    });
  }, [etiquetas, q, soloVencidas, soloPorVencer]);

  const hayFiltros = Boolean(q.trim()) || soloVencidas || soloPorVencer;
  const mostrarPrecio = settings?.fields?.precio?.enabled !== false;

  return (
    <View style={styles.container}>
      <View style={styles.searchBox}>
        <View style={styles.searchInputWrap}>
          <Ionicons name="search" size={18} color={colors.textSoft} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Buscar por título o nombre…"
            placeholderTextColor={colors.textSoft}
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {q ? (
            <TouchableOpacity onPress={() => setQ('')} accessibilityLabel="Borrar búsqueda">
              <Ionicons name="close-circle" size={18} color={colors.textSoft} />
            </TouchableOpacity>
          ) : null}
        </View>
        <View style={styles.filters}>
          <TouchableOpacity
            style={[styles.filterBtn, soloVencidas && styles.filterOnDanger]}
            onPress={() => setSoloVencidas(v => !v)}
          >
            <Text style={[styles.filterText, soloVencidas && { color: colors.danger }]}>Vencidas</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterBtn, soloPorVencer && styles.filterOnWarning]}
            onPress={() => setSoloPorVencer(v => !v)}
          >
            <Text style={[styles.filterText, soloPorVencer && { color: colors.warning }]}>Por vencer (7 días)</Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={data}
        keyExtractor={item => item.id}
        contentContainerStyle={{ padding: 12, paddingBottom: 16 + insets.bottom }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="document-text-outline" size={48} color={colors.textSoft} />
            <Text style={styles.empty}>
              {hayFiltros ? 'Ninguna etiqueta coincide con la búsqueda' : 'Aún no hay etiquetas guardadas'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const badge = BADGE[getExpiryStatus(item.fechaVencimiento)];
          return (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitulo} numberOfLines={1}>{item.titulo}</Text>
                  <Text style={styles.cardNombre} numberOfLines={1}>{item.nombre}</Text>
                </View>
                {badge ? (
                  <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.text}</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.metaRow}>
                {mostrarPrecio && item.precio ? (
                  <View style={styles.meta}>
                    <Ionicons name="pricetag-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.cardDetalle}>${item.precio}</Text>
                  </View>
                ) : null}
                {item.fechaVencimiento ? (
                  <View style={styles.meta}>
                    <Ionicons name="calendar-outline" size={14} color={colors.textMuted} />
                    <Text style={styles.cardDetalle}>Vence {item.fechaVencimiento}</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.actions}>
                <ActionBtn
                  icon="create-outline" label="Editar" color={colors.primary}
                  onPress={() => navigation.navigate('LabelForm', { etiqueta: item })}
                />
                <ActionBtn
                  icon="copy-outline" label="Duplicar"
                  onPress={() => navigation.navigate('LabelForm', { prefill: item })}
                />
                <ActionBtn
                  icon="print-outline" label="Imprimir" color={colors.sky}
                  onPress={() => navigation.navigate('Printer', { etiqueta: item })}
                />
                <ActionBtn
                  icon="flash-outline" label="Rápido" color={colors.amber}
                  onPress={() => handleImprimirRapido(item)}
                  loading={imprimiendoId === item.id}
                  disabled={Boolean(imprimiendoId)}
                />
                <ActionBtn
                  icon="trash-outline" label="Borrar" color={colors.danger}
                  onPress={() => handleEliminar(item.id)}
                />
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  searchBox: { paddingHorizontal: 12, paddingTop: 12 },
  searchInputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12,
  },
  searchInput: { flex: 1, paddingVertical: 11, fontSize: 14, color: colors.text },
  filters: { flexDirection: 'row', gap: 8, marginTop: 10 },
  filterBtn: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingVertical: 7, paddingHorizontal: 14,
  },
  filterOnDanger: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
  filterOnWarning: { backgroundColor: colors.warningSoft, borderColor: colors.warning },
  filterText: { color: colors.textMuted, fontWeight: '700', fontSize: 12 },
  emptyBox: { alignItems: 'center', marginTop: 60, gap: 10 },
  empty: { textAlign: 'center', color: colors.textSoft, fontSize: 15 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, marginBottom: 12, ...shadow },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitulo: { fontSize: 16, fontWeight: '700', color: colors.text },
  cardNombre: { fontSize: 14, color: colors.textMuted, marginTop: 2 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardDetalle: { fontSize: 12, color: colors.textMuted },
  actions: {
    flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 10,
    borderTopWidth: 1, borderTopColor: '#f1f2f6',
  },
  action: { alignItems: 'center', minWidth: 52, paddingVertical: 2 },
  actionText: { fontSize: 11, fontWeight: '600', marginTop: 2 },
});
