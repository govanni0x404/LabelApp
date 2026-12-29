import { useCallback, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput, ScrollView, Switch, Alert, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getSettings, saveSettings } from '../utils/storage';
import useConfirmarSalida from '../utils/useConfirmarSalida';
import BackupSection from '../components/BackupSection';
import VersionLabel from '../components/VersionLabel';
import { validacionActiva, getLicencia, borrarLicencia } from '../utils/intranet';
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

// Interruptores de la información nutricional (se pueden apagar partes que no quieras en la etiqueta).
const NUTRI_OPCIONES = [
  { key: 'por100', label: 'Columna "por 100 g/ml"' },
  { key: 'porPorcion', label: 'Columna "por porción"' },
  { key: 'grasasDetalle', label: 'Grasas detalladas y colesterol' },
  { key: 'fibra', label: 'Fibra dietética' },
  { key: 'sellos', label: 'Sellos "ALTO EN"' },
  { key: 'ingredientes', label: 'Ingredientes' },
  { key: 'alergenos', label: 'Alérgenos (Contiene)' },
];

function SwitchRow({ label, hint, value, onChange, disabled }) {
  return (
    <View style={[styles.switchRow, disabled && { opacity: 0.45 }]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.switchLabel}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor={colors.white}
      />
    </View>
  );
}

// Sección que se abre y se cierra (acordeón): así la pantalla no queda tan larga.
function Section({ id, icon, title, resumen, abierta, onToggle, children }) {
  const open = abierta === id;
  return (
    <View style={styles.card}>
      <TouchableOpacity style={styles.sectionHead} onPress={() => onToggle(open ? null : id)} activeOpacity={0.7}>
        <View style={styles.sectionIcon}>
          <Ionicons name={icon} size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {resumen ? <Text style={styles.sectionResumen} numberOfLines={1}>{resumen}</Text> : null}
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textSoft} />
      </TouchableOpacity>
      {open ? <View style={styles.sectionBody}>{children}</View> : null}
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

export default function SettingsScreen({ navigation }) {
  const [settings, setSettings] = useState(null);
  const [licencia, setLicencia] = useState(null);
  const [saving, setSaving] = useState(false);
  const [tocado, setTocado] = useState(false); // ¿hay cambios sin guardar?
  useConfirmarSalida(tocado);
  const [abierta, setAbierta] = useState('impresion');
  const insets = useSafeAreaInsets();
  useFocusEffect(useCallback(() => {
    let cancelled = false;
    (async () => {
      const [s, lic] = await Promise.all([getSettings(), getLicencia()]);
      if (cancelled) return;
      setSettings(s);
      setLicencia(lic);
    })();
    return () => {
      cancelled = true;
    };
  }, []));

  const fields = useMemo(() => settings?.fields ?? {}, [settings]);

  const cambiar = (fn) => {
    setTocado(true);
    setSettings(fn);
  };
  const update = (patch) => cambiar(prev => ({ ...(prev ?? {}), ...patch }));
  const updateField = (key, patch) => cambiar(prev => ({
    ...(prev ?? {}),
    fields: { ...((prev ?? {}).fields ?? {}), [key]: { ...(((prev ?? {}).fields ?? {})[key] ?? {}), ...patch } },
  }));

  const nutri = settings?.nutricion ?? {};
  const updateNutri = (patch) => cambiar(prev => ({
    ...(prev ?? {}),
    nutricion: { ...((prev ?? {}).nutricion ?? {}), ...patch },
  }));

  const handleCerrarLicencia = () => {
    Alert.alert('Cambiar ApiKey', 'Se borrará la ApiKey de este teléfono y tendrás que ingresarla de nuevo. ¿Continuar?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          await borrarLicencia();
          navigation.getParent()?.reset({ index: 0, routes: [{ name: 'Login' }] });
        },
      },
    ]);
  };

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
      setTocado(false);
      Alert.alert('Listo', 'Configuración guardada.');
    } catch {
      Alert.alert('Error', 'No se pudo guardar la configuración.');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return (
      <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const nutriActivas = NUTRI_OPCIONES.filter(op => nutri[op.key] !== false).length;
  const camposActivos = FIELD_ORDER.filter(k => isRequiredField(k) || fields[k]?.enabled !== false).length;
  const acordeon = { abierta, onToggle: setAbierta };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Section
          id="impresion" icon="print-outline" title="Impresión" {...acordeon}
          resumen={`Papel ${settings.paperSize} mm · ${settings.defaultCopies || 1} copia(s)`}
        >
          <Text style={styles.label}>Tamaño de papel</Text>
          <View style={styles.row}>
            {['58', '80'].map(mm => (
              <TouchableOpacity
                key={mm}
                style={[styles.pill, settings.paperSize === mm && styles.pillOn]}
                onPress={() => update({ paperSize: mm, lineWidth: mm === '80' ? 48 : 32 })}
              >
                <Text style={[styles.pillText, settings.paperSize === mm && styles.pillTextOn]}>{mm} mm</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={[styles.row, { marginTop: 12 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Copias por defecto</Text>
              <TextInput
                style={styles.input}
                value={String(settings.defaultCopies ?? 1)}
                onChangeText={t => update({ defaultCopies: t.replace(/\D+/g, '') })}
                keyboardType="numeric"
                placeholder="1"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Pausa entre copias (ms)</Text>
              <TextInput
                style={styles.input}
                value={String(settings.printDelayMs ?? 150)}
                onChangeText={t => update({ printDelayMs: t.replace(/\D+/g, '') })}
                keyboardType="numeric"
                placeholder="150"
              />
            </View>
          </View>
        </Section>

        <Section
          id="vencimiento" icon="calendar-outline" title="Vencimiento" {...acordeon}
          resumen={Number(settings.autoExpiryDays) > 0 ? `Se calcula solo: +${settings.autoExpiryDays} días` : 'Se elige a mano'}
        >
          <Text style={styles.label}>Días hasta el vencimiento (automático)</Text>
          <TextInput
            style={styles.input}
            value={String(settings.autoExpiryDays ?? 0)}
            onChangeText={t => update({ autoExpiryDays: t.replace(/\D+/g, '') })}
            keyboardType="numeric"
            placeholder="0"
          />
          <Text style={styles.hint}>Con 0 no se calcula: eliges la fecha en cada etiqueta.</Text>
        </Section>

        <Section
          id="nutricion" icon="nutrition-outline" title="Información nutricional" {...acordeon}
          resumen={nutri.enabled ? `Activada · ${nutriActivas} de ${NUTRI_OPCIONES.length} partes` : 'Desactivada'}
        >
          <SwitchRow
            label="Usar información nutricional"
            hint="Agrega la sección nutricional al crear etiquetas."
            value={nutri.enabled === true}
            onChange={v => updateNutri({ enabled: v })}
          />
          <View style={styles.divider} />
          {NUTRI_OPCIONES.map(op => (
            <SwitchRow
              key={op.key}
              label={op.label}
              value={nutri[op.key] !== false}
              onChange={v => updateNutri({ [op.key]: v })}
              disabled={nutri.enabled !== true}
            />
          ))}
          <View style={styles.divider} />
          <SwitchRow
            label="Tabla con letra chica"
            hint="Etiqueta más corta. Primero imprime la página de prueba: si la línea de letra chica se ve más pequeña, tu impresora la soporta."
            value={nutri.letraChica === true}
            onChange={v => updateNutri({ letraChica: v })}
            disabled={nutri.enabled !== true}
          />
        </Section>

        <Section
          id="campos" icon="list-outline" title="Campos de la etiqueta" {...acordeon}
          resumen={`${camposActivos} de ${FIELD_ORDER.length} activos`}
        >
          <Text style={[styles.hint, { marginTop: 0, marginBottom: 8 }]}>
            Escribe el nombre que quieres que salga impreso. Los que tienen candado son obligatorios.
          </Text>
          {FIELD_ORDER.map(key => {
            const f = fields[key] ?? {};
            const required = isRequiredField(key);
            const enabled = required || f.enabled !== false;
            return (
              <View key={key} style={[styles.fieldRow, !enabled && { opacity: 0.5 }]}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={String(f.label ?? '')}
                  onChangeText={t => updateField(key, { label: t })}
                  placeholder={FIELD_NAMES[key]}
                />
                <View style={styles.fieldRight}>
                  {required
                    ? <Ionicons name="lock-closed" size={18} color={colors.textSoft} />
                    : (
                      <Switch
                        value={enabled}
                        onValueChange={v => updateField(key, { enabled: v })}
                        trackColor={{ true: colors.primary, false: colors.border }}
                        thumbColor={colors.white}
                      />
                    )}
                </View>
              </View>
            );
          })}
        </Section>

        <Section
          id="respaldo" icon="cloud-upload-outline" title="Respaldo" {...acordeon}
          resumen="Guarda o recupera tus etiquetas"
        >
          <BackupSection
            onCargado={async (r) => {
              if (!r.configuracion) return;
              setSettings(await getSettings());
              setTocado(false);
            }}
          />
        </Section>

        {validacionActiva() && (
          <Section
            id="licencia" icon="key-outline" title="Licencia DataMaule" {...acordeon}
            resumen={licencia?.pista ? `ApiKey ${licencia.pista}` : 'ApiKey guardada'}
          >
            <Text style={styles.licText}>ApiKey: {licencia?.pista || 'guardada'}</Text>
            {licencia?.idSucursal ? <Text style={styles.licText}>Sucursal: {licencia.idSucursal}</Text> : null}
            <Text style={styles.licText}>
              Última validación: {licencia?.validadaEn ? new Date(licencia.validadaEn).toLocaleString('es-CL') : '—'}
            </Text>
            <TouchableOpacity style={styles.licBtn} onPress={handleCerrarLicencia}>
              <Ionicons name="log-out-outline" size={18} color={colors.danger} />
              <Text style={styles.licBtnText}>Cambiar ApiKey</Text>
            </TouchableOpacity>
          </Section>
        )}

        <VersionLabel style={{ marginTop: 8 }} />
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: 10 + insets.bottom }]}>
        <TouchableOpacity style={[styles.saveBtn, saving && styles.saveBtnDisabled]} onPress={handleSave} disabled={saving}>
          <Ionicons name="save-outline" size={18} color={colors.white} />
          <Text style={styles.saveText}>{saving ? 'Guardando…' : 'Guardar configuración'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 12, paddingBottom: 20, gap: 10 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, ...shadow },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  sectionIcon: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  sectionResumen: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  sectionBody: { paddingHorizontal: 14, paddingBottom: 14, borderTopWidth: 1, borderTopColor: '#f1f2f6', paddingTop: 12 },
  label: { fontSize: 12, fontWeight: '600', color: colors.textMuted, marginBottom: 5 },
  hint: { fontSize: 12, color: colors.textMuted, marginTop: 4, lineHeight: 16 },
  input: {
    backgroundColor: '#f9fafb', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, color: colors.text,
  },
  row: { flexDirection: 'row', gap: 10 },
  pill: {
    flex: 1, alignItems: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.pill, paddingVertical: 9,
  },
  pillOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  pillText: { fontWeight: '700', color: colors.textMuted },
  pillTextOn: { color: colors.primary },
  divider: { height: 1, backgroundColor: '#f1f2f6', marginVertical: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 },
  switchLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  fieldRow: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 8 },
  fieldRight: { width: 52, alignItems: 'center' },
  licText: { fontSize: 14, color: colors.text, marginBottom: 4 },
  licBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 8,
    backgroundColor: colors.dangerSoft, borderRadius: radius.md, paddingVertical: 11,
  },
  licBtnText: { color: colors.danger, fontWeight: '700' },
  footer: { paddingHorizontal: 12, paddingTop: 10, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border },
  saveBtn: {
    backgroundColor: colors.primary, padding: 14, borderRadius: radius.md, alignItems: 'center',
    justifyContent: 'center', flexDirection: 'row', gap: 8,
  },
  saveBtnDisabled: { backgroundColor: '#a5a8c9' },
  saveText: { color: colors.white, fontSize: 15, fontWeight: '700' },
});
