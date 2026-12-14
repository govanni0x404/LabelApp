import { useCallback, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput, ScrollView, Switch, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getSettings, saveSettings } from '../utils/storage';
import VersionLabel from '../components/VersionLabel';
import { colors, radius, shadow } from '../theme';

const FIELD_NAMES = {
  titulo: 'Título',
  nombre: 'Nombre',
  descripcion: 'Descripción',
  items: 'Items',
  precio: 'Precio',
  cantidad: 'Cantidad',
  fechaCreacion: 'Fecha de creación',
  fechaVencimiento: 'Fecha de vencimiento',
};

function Section({ icon, title }) {
  return (
    <View style={styles.sectionRow}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );
}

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
  return ['titulo', 'nombre', 'cantidad', 'fechaCreacion', 'fechaVencimiento'].includes(key);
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
      <Section icon="print-outline" title="Impresión" />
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

      <Section icon="calendar-outline" title="Vencimiento" />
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

      <Section icon="list-outline" title="Campos" />
      <View style={styles.card}>
        <Text style={[styles.hint, { marginTop: 0, marginBottom: 12 }]}>
          Cambia el nombre que aparece en la etiqueta. Los campos con candado son obligatorios.
        </Text>
        {FIELD_ORDER.map(key => {
          const f = fields[key] ?? {};
          const required = isRequiredField(key);
          const enabled = required ? true : (f.enabled !== false);
          return (
            <View key={key} style={styles.fieldRow}>
              <View style={styles.fieldLeft}>
                <Text style={styles.fieldKey}>
                  {FIELD_NAMES[key]}{required ? '  🔒' : ''}
                </Text>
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
                  trackColor={{ true: colors.primary, false: colors.border }}
                  thumbColor={colors.white}
                />
              </View>
            </View>
          );
        })}
      </View>

      <TouchableOpacity style={[styles.saveBtn, saving && styles.saveBtnDisabled]} onPress={handleSave} disabled={saving}>
        <Ionicons name="save-outline" size={18} color={colors.white} />
        <Text style={styles.saveText}>{saving ? 'Guardando…' : 'Guardar configuración'}</Text>
      </TouchableOpacity>

      <VersionLabel style={{ marginTop: 20 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8, marginTop: 6 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, marginBottom: 16, ...shadow },
  label: { fontSize: 13, fontWeight: '700', color: colors.textMuted, marginBottom: 6 },
  hint: { fontSize: 12, color: colors.textMuted, marginTop: 6 },
  input: {
    backgroundColor: '#f9fafb', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: colors.text,
  },
  row: { flexDirection: 'row', gap: 10 },
  pill: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingVertical: 10, paddingHorizontal: 18,
  },
  pillOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  pillText: { fontWeight: '700', color: colors.text },
  pillTextOn: { color: colors.primary },
  fieldRow: { flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 12 },
  fieldLeft: { flex: 1 },
  fieldKey: { fontSize: 12, color: colors.textMuted, marginBottom: 6, fontWeight: '700' },
  fieldRight: { width: 60, alignItems: 'flex-end' },
  saveBtn: {
    backgroundColor: colors.primary, padding: 15, borderRadius: radius.md, alignItems: 'center',
    justifyContent: 'center', flexDirection: 'row', gap: 8,
  },
  saveBtnDisabled: { backgroundColor: '#a5a8c9' },
  saveText: { color: colors.white, fontSize: 15, fontWeight: '700' },
});
