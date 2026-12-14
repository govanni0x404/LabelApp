import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView, Platform
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { saveLabel, updateLabel, saveTemplate, updateTemplate, getSettings } from '../utils/storage';
import { formatDate, parseDateString, addDays } from '../utils/dates';
import { colors, radius, shadow } from '../theme';

const DateTimePicker = Platform.OS === 'web'
  ? null
  : require('@react-native-community/datetimepicker').default;

const CAMPOS = [
  { key: 'titulo',           label: 'Título',                  placeholder: 'Ej: Producto A', required: true },
  { key: 'nombre',           label: 'Nombre',                  placeholder: 'Ej: Leche entera', required: true },
  { key: 'descripcion',      label: 'Descripción',             placeholder: 'Descripción general', multi: true, required: false },
  { key: 'items',            label: 'Items (separados por ,)', placeholder: 'Ej: Item 1, Item 2', required: false },
  { key: 'precio',           label: 'Precio',                  placeholder: 'Ej: 1990', numeric: true, required: false },
  { key: 'cantidad',         label: 'Cantidad',                placeholder: 'Ej: 10', numeric: true, required: true },
  { key: 'fechaCreacion',    label: 'Fecha de creación',       placeholder: 'DD/MM/AAAA', required: true },
  { key: 'fechaVencimiento', label: 'Fecha de vencimiento',    placeholder: 'DD/MM/AAAA', required: true },
];

const EMPTY_FORM = {
  titulo: '', nombre: '', descripcion: '', items: '',
  precio: '', cantidad: '', fechaCreacion: '', fechaVencimiento: '',
};

// Copia solo los campos del formulario desde una etiqueta/plantilla.
function pickForm(src, hoy) {
  const out = {};
  Object.keys(EMPTY_FORM).forEach(k => { out[k] = String(src?.[k] ?? ''); });
  if (!out.fechaCreacion) out.fechaCreacion = hoy;
  return out;
}

export default function LabelFormScreen({ navigation, route }) {
  const etiquetaEditar = route.params?.etiqueta ?? null;
  const prefill = route.params?.prefill ?? null;
  const templateId = route.params?.templateId ?? null;
  const hoy = formatDate(new Date());
  const scrollRef = useRef(null);
  const insets = useSafeAreaInsets();

  const volverAlMenu = () => {
    navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
  };

  const [form, setForm] = useState({ ...EMPTY_FORM, fechaCreacion: hoy });
  const [guardando, setGuardando] = useState(false);
  const [dateField, setDateField] = useState(null);
  const [dateValue, setDateValue] = useState(new Date());
  const [settings, setSettings] = useState(null);

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await getSettings();
        if (cancelled) return;
        setSettings(s);
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, []));

  useEffect(() => {
    if (etiquetaEditar?.id) setForm(pickForm(etiquetaEditar, hoy));
    else if (prefill) setForm(pickForm(prefill, hoy));
  }, [etiquetaEditar, prefill, hoy]);

  const update = (key, val) => setForm(prev => ({ ...prev, [key]: val }));

  const openDatePicker = (key) => {
    const current = parseDateString(form[key]) ?? new Date();
    setDateValue(current);
    setDateField(key);
  };

  const onChangeDate = (event, selected) => {
    const field = dateField;
    if (!field) return;
    const type = event?.type ?? 'set';
    if (type === 'dismissed') {
      setDateField(null);
      return;
    }

    const chosen = selected ?? dateValue;
    setDateValue(chosen);
    // En iOS el selector es una rueda: se queda abierto hasta tocar "Listo".
    if (Platform.OS !== 'ios') setDateField(null);
    update(field, formatDate(chosen));
    const days = Math.max(0, Number(settings?.autoExpiryDays) || 0);
    if (field === 'fechaCreacion' && days > 0) {
      update('fechaVencimiento', formatDate(addDays(chosen, days)));
    }
  };

  useEffect(() => {
    const days = Math.max(0, Number(settings?.autoExpiryDays) || 0);
    if (days <= 0) return;
    const cre = parseDateString(form.fechaCreacion);
    if (!cre) return;
    const venc = parseDateString(form.fechaVencimiento);
    if (venc) return;
    update('fechaVencimiento', formatDate(addDays(cre, days)));
  }, [settings?.autoExpiryDays, form.fechaCreacion, form.fechaVencimiento]);

  const visibleCampos = useMemo(() => {
    return CAMPOS.filter(c => c.required || settings?.fields?.[c.key]?.enabled !== false);
  }, [settings]);

  // Cuando un campo recibe foco, hace scroll hacia él
  const handleFocus = (index) => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: index * 80, animated: true });
    }, 300);
  };

  // Revisa los campos obligatorios. Devuelve true si todo está bien.
  const validar = () => {
    if (!form.titulo.trim() || !form.nombre.trim() || !form.cantidad.trim()) {
      Alert.alert('Campos requeridos', 'Título, Nombre y Cantidad son obligatorios.');
      return false;
    }
    const cre = parseDateString(form.fechaCreacion);
    const venc = parseDateString(form.fechaVencimiento);
    if (!cre || !venc) {
      Alert.alert('Fechas requeridas', 'Fecha de creación y fecha de vencimiento son obligatorias.');
      return false;
    }
    if (venc < cre) {
      Alert.alert('Fechas', 'La fecha de vencimiento no puede ser anterior a la de creación.');
      return false;
    }
    return true;
  };

  const handleGrabar = async () => {
    if (!validar()) return;
    setGuardando(true);
    try {
      if (etiquetaEditar?.id) {
        const etiqueta = await updateLabel(etiquetaEditar.id, form);
        Alert.alert('✅ Actualizado', '¿Deseas imprimir ahora?', [
          { text: 'Imprimir', onPress: () => navigation.navigate('Printer', { etiqueta }) },
          { text: 'Volver', style: 'cancel', onPress: () => navigation.goBack() },
        ]);
      } else {
        const etiqueta = await saveLabel(form);
        Alert.alert('✅ Guardado', '¿Deseas imprimir ahora?', [
          { text: 'Imprimir', onPress: () => navigation.navigate('Printer', { etiqueta }) },
          { text: 'Menú', style: 'cancel', onPress: volverAlMenu },
        ]);
        setForm({ ...EMPTY_FORM, fechaCreacion: hoy });
      }
    } catch {
      Alert.alert('Error', 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  };

  const handleGuardarPlantilla = async () => {
    if (!validar()) return;
    try {
      const nombre = String(form.titulo).trim();
      const data = { ...form };
      if (templateId) {
        Alert.alert('Plantilla', '¿Deseas reemplazar la plantilla actual o crear una nueva?', [
          { text: 'Reemplazar', onPress: async () => {
              try {
                await updateTemplate(templateId, { nombre, data });
                Alert.alert('✅ Plantilla actualizada', 'La plantilla se reemplazó correctamente.');
              } catch {
                Alert.alert('Error', 'No se pudo actualizar la plantilla.');
              }
            }
          },
          { text: 'Crear nueva', onPress: async () => {
              try {
                await saveTemplate({ nombre, data });
                Alert.alert('✅ Plantilla guardada', 'Se creó una nueva plantilla.');
              } catch {
                Alert.alert('Error', 'No se pudo guardar la plantilla.');
              }
            }
          },
          { text: 'Cancelar', style: 'cancel' },
        ]);
        return;
      }
      await saveTemplate({ nombre, data });
      Alert.alert('✅ Plantilla guardada', 'La plantilla se guardó correctamente.');
    } catch {
      Alert.alert('Error', 'No se pudo guardar la plantilla.');
    }
  };

  return (
    // KeyboardAvoidingView empuja el contenido hacia arriba cuando aparece el teclado
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <ScrollView
        ref={scrollRef}
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: 40 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          {visibleCampos.map((c, index) => {
            const isDate = c.key === 'fechaCreacion' || c.key === 'fechaVencimiento';
            return (
              <View key={`${c.key}-${etiquetaEditar?.id ?? 'new'}`} style={styles.campo}>
                <Text style={styles.label}>
                  {(settings?.fields?.[c.key]?.label ?? c.label)}
                  {c.required ? <Text style={styles.required}> *</Text> : null}
                </Text>
                {isDate ? (
                  <TouchableOpacity
                    style={[styles.input, styles.dateInput, dateField === c.key && styles.inputFocus]}
                    onPress={() => openDatePicker(c.key)}
                    activeOpacity={0.8}
                  >
                    <Text style={form[c.key] ? styles.dateText : styles.datePlaceholder}>
                      {form[c.key] || c.placeholder}
                    </Text>
                    <Ionicons name="calendar-outline" size={20} color={colors.primary} />
                  </TouchableOpacity>
                ) : (
                  <TextInput
                    style={[styles.input, c.multi && styles.inputMulti]}
                    placeholder={c.placeholder}
                    placeholderTextColor={colors.textSoft}
                    value={form[c.key]}
                    onChangeText={v => update(c.key, c.numeric ? v.replace(/[^\d.,]/g, '') : v)}
                    keyboardType={c.numeric ? 'numeric' : 'default'}
                    multiline={!!c.multi}
                    onFocus={() => handleFocus(index)}
                    returnKeyType={index === visibleCampos.length - 1 ? 'done' : 'next'}
                  />
                )}
              </View>
            );
          })}
        </View>

        {dateField && DateTimePicker && (
          <View style={styles.pickerBox}>
            <DateTimePicker
              value={dateValue}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={onChangeDate}
              locale="es-CL"
            />
            {Platform.OS === 'ios' && (
              <TouchableOpacity style={styles.pickerDone} onPress={() => setDateField(null)}>
                <Text style={styles.pickerDoneText}>Listo</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <TouchableOpacity style={styles.button} onPress={handleGrabar} disabled={guardando} activeOpacity={0.85}>
          {guardando
            ? <ActivityIndicator color={colors.white} />
            : (
              <>
                <Ionicons name="save-outline" size={20} color={colors.white} />
                <Text style={styles.buttonText}>{etiquetaEditar ? 'Guardar cambios' : 'Grabar etiqueta'}</Text>
              </>
            )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.buttonSecondary]}
          onPress={handleGuardarPlantilla}
          disabled={guardando}
          activeOpacity={0.85}
        >
          <Ionicons name="star-outline" size={20} color={colors.primary} />
          <Text style={styles.buttonTextSecondary}>Guardar como plantilla</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, paddingBottom: 4, ...shadow },
  campo: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '600', color: colors.textMuted, marginBottom: 6 },
  required: { color: colors.danger },
  input: {
    backgroundColor: '#f9fafb', borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: colors.text,
  },
  inputFocus: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  inputMulti: { minHeight: 84, textAlignVertical: 'top' },
  dateInput: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateText: { fontSize: 15, color: colors.text },
  datePlaceholder: { fontSize: 15, color: colors.textSoft },
  pickerBox: { backgroundColor: colors.card, borderRadius: radius.lg, marginTop: 12, ...shadow },
  pickerDone: { alignSelf: 'flex-end', paddingHorizontal: 18, paddingVertical: 12 },
  pickerDoneText: { color: colors.primary, fontWeight: '700', fontSize: 16 },
  button: {
    backgroundColor: colors.primary, paddingVertical: 16, borderRadius: radius.md,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14,
  },
  buttonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  buttonSecondary: { backgroundColor: colors.primarySoft, marginTop: 10 },
  buttonTextSecondary: { color: colors.primary, fontSize: 16, fontWeight: '700' },
});
