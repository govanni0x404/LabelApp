import { useCallback, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput, ScrollView, Switch, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSettings, saveSettings } from '../utils/storage';

const FIELD_ORDER = [
  'titulo',
  'nombre',
  'descripcion',
  'items',
  'precio',
  'cantidad',
  'fechaCreacion',
  'fechaVencimiento',
];

function isRequiredField(key) {
  return ['titulo', 'nombre', 'precio', 'cantidad', 'fechaCreacion', 'fechaVencimiento'].includes(key);
}

export default function SettingsScreen() {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const insets = useSafeAreaInsets();
  useFocusEffect(useCallback(() => {
    let cancelled = false;
    (async () => {
      const s = await getSettings();
      if (cancelled) return;
      setSettings(s);
    })();
    return () => {
      cancelled = true;
    };
  }, []));

  const fields = useMemo(() => settings?.fields ?? {}, [settings]);

  const update = (patch) => setSettings(prev => ({ ...(prev ?? {}), ...patch }));
  const updateField = (key, patch) => setSettings(prev => ({
    ...(prev ?? {}),
    fields: { ...((prev ?? {}).fields ?? {}), [key]: { ...(((prev ?? {}).fields ?? {})[key] ?? {}), ...patch } },
  }));

  const handleSave = async () => {
    if (!settings || saving) return;
    setSaving(true);
    try {
      const normalized = {
        ...settings,
        autoExpiryDays: Math.max(0, Number(settings.autoExpiryDays) || 0),
        defaultCopies: Math.max(1, Number(settings.defaultCopies) || 1),
        printDelayMs: Math.max(0, Number(settings.printDelayMs) || 0),
        paperSize: settings.paperSize === '80' ? '80' : '58',
        lineWidth: settings.paperSize === '80' ? 48 : 32,
      };
      const saved = await saveSettings(normalized);
      setSettings(saved);
      Alert.alert('Listo', 'Configuración guardada.');
    } catch {
      Alert.alert('Error', 'No se pudo guardar la configuración.');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
          <View style={styles.card}>
            <Text style={styles.label}>Cargando…</Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
      <Text style={styles.sectionTitle}>Impresión</Text>
      <View style={styles.card}>
        <Text style={styles.label}>Tamaño de papel</Text>
        <View style={styles.row}>
          <TouchableOpacity
            style={[styles.pill, settings.paperSize === '58' && styles.pillOn]}
            onPress={() => update({ paperSize: '58', lineWidth: 32 })}
          >
            <Text style={[styles.pillText, settings.paperSize === '58' && styles.pillTextOn]}>58mm</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.pill, settings.paperSize === '80' && styles.pillOn]}
            onPress={() => update({ paperSize: '80', lineWidth: 48 })}
          >
            <Text style={[styles.pillText, settings.paperSize === '80' && styles.pillTextOn]}>80mm</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.label, { marginTop: 12 }]}>Copias por defecto</Text>
        <TextInput
          style={styles.input}
          value={String(settings.defaultCopies ?? 1)}
          onChangeText={t => update({ defaultCopies: t.replace(/\D+/g, '') })}
          keyboardType="numeric"
          placeholder="1"
        />

        <Text style={[styles.label, { marginTop: 12 }]}>Pausa entre copias (ms)</Text>
        <TextInput
          style={styles.input}
          value={String(settings.printDelayMs ?? 150)}
          onChangeText={t => update({ printDelayMs: t.replace(/\D+/g, '') })}
          keyboardType="numeric"
          placeholder="150"
        />
      </View>

      <Text style={styles.sectionTitle}>Vencimiento</Text>
      <View style={styles.card}>
        <Text style={styles.label}>Auto-calcular vencimiento (días)</Text>
        <TextInput
          style={styles.input}
          value={String(settings.autoExpiryDays ?? 0)}
          onChangeText={t => update({ autoExpiryDays: t.replace(/\D+/g, '') })}
          keyboardType="numeric"
          placeholder="0"
        />
        <Text style={styles.hint}>Si es 0, no se auto-calcula.</Text>
      </View>

      <Text style={styles.sectionTitle}>Campos</Text>
      <View style={styles.card}>
        {FIELD_ORDER.map(key => {
          const f = fields[key] ?? {};
          const required = isRequiredField(key);
          const enabled = required ? true : (f.enabled !== false);
          return (
            <View key={key} style={styles.fieldRow}>
              <View style={styles.fieldLeft}>
                <Text style={styles.fieldKey}>{key}</Text>
                <TextInput
                  style={styles.input}
                  value={String(f.label ?? '')}
                  onChangeText={t => updateField(key, { label: t })}
                  placeholder="Nombre del campo"
                />
              </View>
              <View style={styles.fieldRight}>
                <Switch
                  value={enabled}
                  onValueChange={(v) => updateField(key, { enabled: v })}
                  disabled={required}
                />
              </View>
            </View>
          );
        })}
      </View>

      <TouchableOpacity style={[styles.saveBtn, saving && styles.saveBtnDisabled]} onPress={handleSave} disabled={saving}>
        <Text style={styles.saveText}>{saving ? 'Guardando…' : 'Guardar configuración'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: '#111827', marginBottom: 10, marginTop: 6 },
  card: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', padding: 12, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '800', color: '#374151', marginBottom: 6 },
  hint: { fontSize: 12, color: '#6b7280', marginTop: 6 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#111827' },
  row: { flexDirection: 'row', gap: 10 },
  pill: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 999, paddingVertical: 10, paddingHorizontal: 14 },
  pillOn: { backgroundColor: '#eef2ff', borderColor: '#6366f1' },
  pillText: { fontWeight: '900', color: '#111827' },
  pillTextOn: { color: '#4f46e5' },
  fieldRow: { flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 12 },
  fieldLeft: { flex: 1 },
  fieldKey: { fontSize: 12, color: '#6b7280', marginBottom: 6, fontWeight: '800' },
  fieldRight: { width: 60, alignItems: 'flex-end' },
  saveBtn: { backgroundColor: '#111827', padding: 14, borderRadius: 12, alignItems: 'center' },
  saveBtnDisabled: { backgroundColor: '#6b7280' },
  saveText: { color: '#fff', fontSize: 15, fontWeight: '900' },
});
