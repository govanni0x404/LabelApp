import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView, Platform
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { saveLabel, updateLabel, saveTemplate, updateTemplate, getSettings } from '../utils/storage';

const DateTimePicker = Platform.OS === 'web'
  ? null
  : require('@react-native-community/datetimepicker').default;

const CAMPOS = [
  { key: 'titulo',           label: 'Título',                  placeholder: 'Ej: Producto A', required: true },
  { key: 'nombre',           label: 'Nombre',                  placeholder: 'Ej: Leche entera', required: true },
  { key: 'descripcion',      label: 'Descripción',             placeholder: 'Descripción general', multi: true, required: false },
  { key: 'items',            label: 'Items (separados por ,)', placeholder: 'Ej: Item 1, Item 2', required: false },
  { key: 'precio',           label: 'Precio',                  placeholder: 'Ej: 1990', numeric: true, required: true },
  { key: 'cantidad',         label: 'Cantidad',                placeholder: 'Ej: 10', numeric: true, required: true },
  { key: 'fechaCreacion',    label: 'Fecha de creación',       placeholder: 'DD/MM/AAAA', required: true },
  { key: 'fechaVencimiento', label: 'Fecha de vencimiento',    placeholder: 'DD/MM/AAAA', required: true },
];

function formatDate(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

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

  const [form, setForm] = useState({
    titulo: '', nombre: '', descripcion: '', items: '',
    precio: '', cantidad: '', fechaCreacion: hoy, fechaVencimiento: '',
  });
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
    if (etiquetaEditar?.id) {
      setForm({
        titulo: String(etiquetaEditar.titulo ?? ''),
        nombre: String(etiquetaEditar.nombre ?? ''),
        descripcion: String(etiquetaEditar.descripcion ?? ''),
        items: String(etiquetaEditar.items ?? ''),
        precio: String(etiquetaEditar.precio ?? ''),
        cantidad: String(etiquetaEditar.cantidad ?? ''),
        fechaCreacion: String(etiquetaEditar.fechaCreacion ?? hoy),
        fechaVencimiento: String(etiquetaEditar.fechaVencimiento ?? ''),
      });
      return;
    }
    if (!prefill) return;
    setForm({
      titulo: String(prefill.titulo ?? ''),
      nombre: String(prefill.nombre ?? ''),
      descripcion: String(prefill.descripcion ?? ''),
      items: String(prefill.items ?? ''),
      precio: String(prefill.precio ?? ''),
      cantidad: String(prefill.cantidad ?? ''),
      fechaCreacion: String(prefill.fechaCreacion ?? hoy),
      fechaVencimiento: String(prefill.fechaVencimiento ?? ''),
    });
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
    setDateField(null);
    update(field, formatDate(chosen));
    const days = Math.max(0, Number(settings?.autoExpiryDays) || 0);
    if (field === 'fechaCreacion' && days > 0) {
      const v = new Date(chosen);
      v.setDate(v.getDate() + days);
      update('fechaVencimiento', formatDate(v));
    }
  };

  useEffect(() => {
    const days = Math.max(0, Number(settings?.autoExpiryDays) || 0);
    if (days <= 0) return;
    const cre = parseDateString(form.fechaCreacion);
    if (!cre) return;
    const venc = parseDateString(form.fechaVencimiento);
    if (venc) return;
    const v = new Date(cre);
    v.setDate(v.getDate() + days);
    update('fechaVencimiento', formatDate(v));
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

  const handleGrabar = async () => {
    if (!form.titulo.trim() || !form.nombre.trim() || !form.precio.trim() || !form.cantidad.trim()) {
      Alert.alert('Campos requeridos', 'Título, Nombre, Precio y Cantidad son obligatorios.');
      return;
    }
    if (!parseDateString(form.fechaCreacion) || !parseDateString(form.fechaVencimiento)) {
      Alert.alert('Fechas requeridas', 'Fecha de creación y fecha de vencimiento son obligatorias.');
      return;
    }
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
        setForm({ titulo: '', nombre: '', descripcion: '', items: '',
                  precio: '', cantidad: '', fechaCreacion: hoy, fechaVencimiento: '' });
      }
    } catch {
      Alert.alert('Error', 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  };

  const handleGuardarPlantilla = async () => {
    if (!form.titulo.trim() || !form.nombre.trim() || !form.precio.trim() || !form.cantidad.trim()) {
      Alert.alert('Campos requeridos', 'Título, Nombre, Precio y Cantidad son obligatorios.');
      return;
    }
    if (!parseDateString(form.fechaCreacion) || !parseDateString(form.fechaVencimiento)) {
      Alert.alert('Fechas requeridas', 'Fecha de creación y fecha de vencimiento son obligatorias.');
      return;
    }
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
        {visibleCampos.map((c, index) => (
          <View key={`${c.key}-${etiquetaEditar?.id ?? 'new'}`} style={styles.campo}>
            <Text style={styles.label}>
              {(settings?.fields?.[c.key]?.label ?? c.label)}{c.required ? ' *' : ''}
            </Text>
            {c.key === 'fechaCreacion' || c.key === 'fechaVencimiento' ? (
              <TouchableOpacity
                style={[styles.input, styles.dateInput]}
                onPress={() => openDatePicker(c.key)}
                activeOpacity={0.8}
              >
                <Text style={form[c.key] ? styles.dateText : styles.datePlaceholder}>
                  {form[c.key] || c.placeholder}
                </Text>
              </TouchableOpacity>
            ) : (
              <TextInput
                style={[styles.input, c.multi && styles.inputMulti]}
                placeholder={c.placeholder}
                value={form[c.key]}
                onChangeText={v => update(c.key, v)}
                keyboardType={c.numeric ? 'numeric' : 'default'}
                multiline={!!c.multi}
                onFocus={() => handleFocus(index)}
                returnKeyType={index === visibleCampos.length - 1 ? 'done' : 'next'}
              />
            )}
          </View>
        ))}

        {dateField && DateTimePicker && (
          <DateTimePicker
            value={dateValue}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={onChangeDate}
            locale="es-CL"
          />
        )}

        <TouchableOpacity style={styles.button} onPress={handleGrabar} disabled={guardando}>
          {guardando
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.buttonText}>{etiquetaEditar ? '💾 Guardar cambios' : '💾 Grabar etiqueta'}</Text>
          }
        </TouchableOpacity>

        <TouchableOpacity style={[styles.button, styles.buttonSecondary]} onPress={handleGuardarPlantilla} disabled={guardando}>
          <Text style={styles.buttonTextSecondary}>⭐ Guardar como plantilla</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: '#f5f5f5' },
  content:    { padding: 16 },
  campo:      { marginBottom: 14 },
  label:      { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 5 },
  input:      { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e7eb',
                borderRadius: 8, padding: 12, fontSize: 15, color: '#111827' },
  inputMulti: { minHeight: 80, textAlignVertical: 'top' },
  dateInput:  { justifyContent: 'center' },
  dateText:   { fontSize: 15, color: '#111827' },
  datePlaceholder: { fontSize: 15, color: '#9ca3af' },
  button:     { backgroundColor: '#6366f1', padding: 16, borderRadius: 10,
                alignItems: 'center', marginTop: 10 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  buttonSecondary: { backgroundColor: '#e5e7eb' },
  buttonTextSecondary: { color: '#111827', fontSize: 16, fontWeight: '700' },
});
