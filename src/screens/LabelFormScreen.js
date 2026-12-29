import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView, Platform
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { saveLabel, updateLabel, saveTemplate, updateTemplate, getSettings } from '../utils/storage';
import { formatDate, parseDateString, addDays } from '../utils/dates';
import { normalizarNutricion, valoresInvalidos, NUTRICION_VACIA } from '../utils/nutrition';
import useConfirmarSalida from '../utils/useConfirmarSalida';
import { unirItems } from '../utils/texto';
import NutritionForm from '../components/NutritionForm';
import ItemsInput from '../components/ItemsInput';
import { colors, radius, shadow } from '../theme';

const DateTimePicker = Platform.OS === 'web'
  ? null
  : require('@react-native-community/datetimepicker').default;

const CAMPOS = [
  { key: 'titulo',           label: 'Título',                  placeholder: 'Ej: Producto A', required: true },
  { key: 'nombre',           label: 'Nombre',                  placeholder: 'Ej: Leche entera', required: true },
  { key: 'descripcion',      label: 'Descripción',             placeholder: 'Descripción general', multi: true, required: false },
  { key: 'items',            label: 'Items',                   placeholder: 'Ej: Sin gluten', required: false },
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
// nueva = true (plantilla, duplicado o QR): la fecha de creación pasa a ser HOY y el vencimiento
// se corre manteniendo los mismos días de duración que tenía el original.
function pickForm(src, hoy, nueva = false) {
  const out = {};
  Object.keys(EMPTY_FORM).forEach(k => { out[k] = String(src?.[k] ?? ''); });
  out.nutricion = normalizarNutricion(src?.nutricion);
  if (nueva) {
    const cre = parseDateString(out.fechaCreacion);
    const venc = parseDateString(out.fechaVencimiento);
    const dias = cre && venc ? Math.round((venc - cre) / 86400000) : null;
    out.fechaCreacion = hoy;
    out.fechaVencimiento = dias !== null && dias >= 0 ? formatDate(addDays(parseDateString(hoy), dias)) : '';
  }
  if (!out.fechaCreacion) out.fechaCreacion = hoy;
  return out;
}

const formVacio = () => ({ ...EMPTY_FORM, fechaCreacion: formatDate(new Date()), nutricion: NUTRICION_VACIA });

export default function LabelFormScreen({ navigation, route }) {
  const etiquetaEditar = route.params?.etiqueta ?? null;
  const prefill = route.params?.prefill ?? null;
  const templateId = route.params?.templateId ?? null;
  const insets = useSafeAreaInsets();

  const volverAlMenu = () => {
    navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
  };

  const [form, setForm] = useState(formVacio);
  const [tocado, setTocado] = useState(false); // ¿hay cambios sin guardar?
  useConfirmarSalida(tocado);
  const [itemNuevo, setItemNuevo] = useState(''); // item escrito que aún no se agrega con "+"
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

  // Solo al abrir otra etiqueta o plantilla. No depende de la fecha de hoy: antes, al pasar
  // la medianoche, se volvía a cargar el original y se perdía lo escrito.
  useEffect(() => {
    const hoy = formatDate(new Date());
    if (etiquetaEditar?.id) setForm(pickForm(etiquetaEditar, hoy));
    else if (prefill) setForm(pickForm(prefill, hoy, true));
  }, [etiquetaEditar, prefill]);

  const update = (key, val) => {
    setTocado(true);
    setForm(prev => ({ ...prev, [key]: val }));
  };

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
    setForm(prev => ({ ...prev, fechaVencimiento: formatDate(addDays(cre, days)) }));
  }, [settings?.autoExpiryDays, form.fechaCreacion, form.fechaVencimiento]);

  const visibleCampos = useMemo(() => {
    return CAMPOS.filter(c => c.required || settings?.fields?.[c.key]?.enabled !== false);
  }, [settings]);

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
    if (settings?.nutricion?.enabled && form.nutricion?.activa) {
      const malos = valoresInvalidos(form.nutricion, settings.nutricion);
      if (malos.length) {
        Alert.alert('Información nutricional', `Revisa estos números: ${malos.join(', ')}.`);
        return false;
      }
    }
    return true;
  };

  // Datos a guardar, incluido el item que quedó escrito sin tocar "+".
  const tomarDatos = () => {
    const datos = { ...form, items: unirItems(form.items, itemNuevo) };
    setForm(datos);
    setItemNuevo('');
    return datos;
  };

  const handleGrabar = async () => {
    if (!validar()) return;
    const datos = tomarDatos();
    setGuardando(true);
    try {
      if (etiquetaEditar?.id) {
        const etiqueta = await updateLabel(etiquetaEditar.id, { ...datos, vigente: true }); // si estaba borrada, vuelve al historial
        setTocado(false);
        Alert.alert('✅ Actualizado', '¿Deseas imprimir ahora?', [
          { text: 'Imprimir', onPress: () => navigation.navigate('Printer', { etiqueta }) },
          { text: 'Volver', style: 'cancel', onPress: () => navigation.goBack() },
        ]);
      } else {
        const etiqueta = await saveLabel(datos);
        setTocado(false);
        Alert.alert('✅ Guardado', '¿Deseas imprimir ahora?', [
          { text: 'Imprimir', onPress: () => navigation.navigate('Printer', { etiqueta }) },
          { text: 'Menú', style: 'cancel', onPress: volverAlMenu },
        ]);
        setForm(formVacio());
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
      const data = tomarDatos();
      if (templateId) {
        Alert.alert('Plantilla', '¿Deseas reemplazar la plantilla actual o crear una nueva?', [
          { text: 'Reemplazar', onPress: async () => {
              try {
                await updateTemplate(templateId, { nombre, data });
                setTocado(false);
                Alert.alert('✅ Plantilla actualizada', 'La plantilla se reemplazó correctamente.');
              } catch {
                Alert.alert('Error', 'No se pudo actualizar la plantilla.');
              }
            }
          },
          { text: 'Crear nueva', onPress: async () => {
              try {
                await saveTemplate({ nombre, data });
                setTocado(false);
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
      setTocado(false);
      Alert.alert('✅ Plantilla guardada', 'La plantilla se guardó correctamente.');
    } catch {
      Alert.alert('Error', 'No se pudo guardar la plantilla.');
    }
  };

  const visible = (key) => visibleCampos.some(c => c.key === key);
  const def = (key) => CAMPOS.find(c => c.key === key);

  // Un campo del formulario (texto o fecha). Devuelve null si está desactivado en Configuración.
  const campo = (key, extraStyle) => {
    const c = def(key);
    if (!c || !visible(key)) return null;
    const isDate = key === 'fechaCreacion' || key === 'fechaVencimiento';
    return (
      <View key={key} style={[styles.campo, extraStyle]}>
        <Text style={styles.label} numberOfLines={1}>
          {settings?.fields?.[key]?.label ?? c.label}
          {c.required ? <Text style={styles.required}> *</Text> : null}
        </Text>
        {key === 'items' ? (
          <ItemsInput
            value={form.items}
            onChange={v => update('items', v)}
            nuevo={itemNuevo}
            onNuevo={v => {
              if (v) setTocado(true);
              setItemNuevo(v);
            }}
            placeholder={c.placeholder}
          />
        ) : isDate ? (
          <TouchableOpacity
            style={[styles.input, styles.dateInput, dateField === key && styles.inputFocus]}
            onPress={() => openDatePicker(key)}
            activeOpacity={0.8}
          >
            <Text style={form[key] ? styles.dateText : styles.datePlaceholder}>{form[key] || c.placeholder}</Text>
            <Ionicons name="calendar-outline" size={18} color={colors.primary} />
          </TouchableOpacity>
        ) : (
          <TextInput
            style={[styles.input, c.multi && styles.inputMulti]}
            placeholder={c.placeholder}
            placeholderTextColor={colors.textSoft}
            value={form[key]}
            onChangeText={v => update(key, c.numeric ? v.replace(/[^\d.,]/g, '') : v)}
            keyboardType={c.numeric ? 'numeric' : 'default'}
            multiline={!!c.multi}
          />
        )}
      </View>
    );
  };

  // Dos campos lado a lado (si uno está apagado, el otro usa todo el ancho)
  const par = (a, b) => {
    const A = campo(a, styles.half);
    const B = campo(b, styles.half);
    if (!A && !B) return null;
    return <View style={styles.row}>{A}{B}</View>;
  };

  const hayDetalles = visible('descripcion') || visible('items');

  return (
    // KeyboardAvoidingView empuja el contenido hacia arriba cuando aparece el teclado
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Producto</Text>
          {campo('titulo')}
          {campo('nombre')}
          {par('precio', 'cantidad')}
          {par('fechaCreacion', 'fechaVencimiento')}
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

        {hayDetalles && (
          <View style={[styles.card, { marginTop: 12 }]}>
            <Text style={styles.cardTitle}>Detalles</Text>
            {campo('descripcion')}
            {campo('items')}
          </View>
        )}

        {settings?.nutricion?.enabled ? (
          <NutritionForm
            value={form.nutricion}
            cfg={settings.nutricion}
            onChange={nutricion => update('nutricion', nutricion)}
          />
        ) : null}
      </ScrollView>

      {/* Botones fijos abajo: no hace falta bajar hasta el final para guardar */}
      <View style={[styles.footer, { paddingBottom: 10 + insets.bottom }]}>
        <TouchableOpacity
          style={styles.btnTpl}
          onPress={handleGuardarPlantilla}
          disabled={guardando}
          activeOpacity={0.85}
          accessibilityLabel="Guardar como plantilla"
        >
          <Ionicons name="star-outline" size={20} color={colors.primary} />
          <Text style={styles.btnTplText}>Plantilla</Text>
        </TouchableOpacity>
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
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 12, paddingBottom: 24 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, paddingBottom: 4, ...shadow },
  cardTitle: { fontSize: 13, fontWeight: '800', color: colors.primary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  campo: { marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '600', color: colors.textMuted, marginBottom: 4 },
  required: { color: colors.danger },
  input: {
    backgroundColor: '#f9fafb', borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: colors.text,
  },
  inputFocus: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  inputMulti: { minHeight: 60, textAlignVertical: 'top' },
  dateInput: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateText: { fontSize: 15, color: colors.text },
  datePlaceholder: { fontSize: 15, color: colors.textSoft },
  pickerBox: { backgroundColor: colors.card, borderRadius: radius.lg, marginTop: 12, ...shadow },
  pickerDone: { alignSelf: 'flex-end', paddingHorizontal: 18, paddingVertical: 12 },
  pickerDoneText: { color: colors.primary, fontWeight: '700', fontSize: 16 },
  footer: {
    flexDirection: 'row', gap: 10, paddingHorizontal: 12, paddingTop: 10, backgroundColor: colors.card,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  btnTpl: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14,
    borderRadius: radius.md, backgroundColor: colors.primarySoft,
  },
  btnTplText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  button: {
    flex: 1, backgroundColor: colors.primary, paddingVertical: 14, borderRadius: radius.md,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  buttonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
});
