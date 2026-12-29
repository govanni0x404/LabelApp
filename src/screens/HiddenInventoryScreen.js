import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { guardarInventario } from '../utils/storage';
import { formatDate } from '../utils/dates';
import { limpiarTexto } from '../utils/escpos';
import useConfirmarSalida from '../utils/useConfirmarSalida';
import { colors, radius } from '../theme';

const CAMPOS = [
  { key: 'titulo', label: 'Encabezado', placeholder: 'INVENTARIO' },
  { key: 'grupo', label: 'Grupo / Codigo', placeholder: 'Ej: ACC-01' },
  { key: 'serial', label: 'N. serie', placeholder: 'Ej: S-000245' },
  { key: 'descripcion', label: 'Descripcion', placeholder: 'Ej: Teclado Logitech' },
  { key: 'ubicacion', label: 'Ubicacion', placeholder: 'Ej: Bodega A - Estante 2' },
  { key: 'cantidad', label: 'Cantidad', placeholder: 'Ej: 12', numeric: true },
  { key: 'fecha', label: 'Fecha', placeholder: 'DD/MM/AAAA' },
  { key: 'footer', label: 'Pie', placeholder: 'CONTROL INTERNO' },
];

const formVacio = () => ({
  titulo: 'INVENTARIO',
  grupo: '',
  serial: '',
  descripcion: '',
  ubicacion: '',
  cantidad: '1',
  fecha: formatDate(new Date()),
  footer: 'CONTROL INTERNO',
});

export default function HiddenInventoryScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState(formVacio);
  const [idGuardado, setIdGuardado] = useState(null); // etiqueta que se está editando (null = nueva)
  const [tocado, setTocado] = useState(false);
  useConfirmarSalida(tocado);
  const tocadoRef = useRef(false);
  useEffect(() => {
    tocadoRef.current = tocado;
  }, [tocado]);

  // Viene de "Inventario guardado": abrir para editar, o copiar como nueva con fecha de hoy
  const abrir = route.params?.abrir ?? null;
  useEffect(() => {
    if (!abrir?.item) return;
    const datos = formVacio();
    Object.keys(datos).forEach(k => { datos[k] = String(abrir.item[k] ?? ''); });
    if (abrir.copia) datos.fecha = formVacio().fecha;
    const cargar = () => {
      setForm(datos);
      setIdGuardado(abrir.copia ? null : abrir.item.id);
      setTocado(false);
    };
    if (!tocadoRef.current) {
      cargar();
      return;
    }
    Alert.alert('Cambios sin guardar', '¿Reemplazar lo que estabas escribiendo por la etiqueta guardada?', [
      { text: 'Seguir con lo mío', style: 'cancel' },
      { text: 'Reemplazar', style: 'destructive', onPress: cargar },
    ]);
  }, [abrir]);

  const preview = useMemo(() => ({
    tipo: 'inventory50',
    titulo: limpiarTexto(form.titulo || 'INVENTARIO').slice(0, 18),
    grupo: limpiarTexto(form.grupo).slice(0, 18),
    serial: limpiarTexto(form.serial).slice(0, 18),
    descripcion: limpiarTexto(form.descripcion).slice(0, 28),
    ubicacion: limpiarTexto(form.ubicacion).slice(0, 18),
    cantidad: limpiarTexto(form.cantidad).slice(0, 6),
    fecha: limpiarTexto(form.fecha).slice(0, 10),
    footer: limpiarTexto(form.footer || 'CONTROL INTERNO').slice(0, 22),
  }), [form]);

  const update = (key, value) => {
    setTocado(true);
    setForm(prev => ({ ...prev, [key]: value }));
  };

  // Guarda (nueva o cambios) y pasa a imprimir
  const handlePrint = async () => {
    if (!preview.grupo && !preview.serial && !preview.descripcion) {
      Alert.alert('Datos incompletos', 'Agrega al menos grupo, serie o descripcion antes de imprimir.');
      return;
    }
    try {
      const item = await guardarInventario(form, idGuardado);
      setIdGuardado(item.id);
      setTocado(false);
    } catch {
      Alert.alert('Error', 'No se pudo guardar.');
      return;
    }
    navigation.navigate('Printer', {
      etiqueta: preview,
      printMode: 'inventory50',
    });
  };

  const handleClear = () => {
    setForm(formVacio());
    setIdGuardado(null);
    setTocado(false);
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: 36 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Formato adhesivo 50x30</Text>
        <Text style={styles.subtitle}>
          {idGuardado
            ? 'Estás editando una etiqueta guardada. Para empezar otra, toca "Nueva etiqueta" abajo.'
            : 'Al imprimir se guarda sola. Las guardadas están en el reloj de arriba.'}
        </Text>

        <View style={styles.previewCard}>
          <Text style={styles.previewHeader}>{preview.titulo || 'INVENTARIO'}</Text>
          <View style={styles.previewTop}>
            <View style={styles.previewSquare} />
          </View>
          <View style={styles.previewLines}>
            <Text style={styles.previewLine}>Grupo: {preview.grupo || '__________'}</Text>
            <Text style={styles.previewLine}>Serie: {preview.serial || '__________'}</Text>
          </View>
          <Text style={styles.previewDesc}>Descripcion: {preview.descripcion || 'Producto'}</Text>
          <Text style={styles.previewDesc}>Ubicacion: {preview.ubicacion || 'Sin definir'}</Text>
          <View style={styles.previewBottom}>
            <Text style={styles.previewMeta}>Cantidad: {preview.cantidad || '-'}</Text>
            <Text style={styles.previewMeta}>Fecha: {preview.fecha || '--/--/----'}</Text>
          </View>
          <Text style={styles.previewFooter}>{preview.footer || 'CONTROL INTERNO'}</Text>
        </View>

        {CAMPOS.map(field => (
          <View key={field.key} style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            <TextInput
              style={styles.input}
              placeholder={field.placeholder}
              value={form[field.key]}
              onChangeText={value => update(field.key, field.numeric ? value.replace(/\D+/g, '') : value)}
              keyboardType={field.numeric ? 'numeric' : 'default'}
              autoCapitalize="characters"
            />
          </View>
        ))}

        <TouchableOpacity style={styles.primaryBtn} onPress={handlePrint}>
          <Text style={styles.primaryBtnText}>Guardar e imprimir</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.secondaryBtn} onPress={handleClear}>
          <Text style={styles.secondaryBtnText}>{idGuardado ? 'Nueva etiqueta' : 'Limpiar datos'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    color: '#4b5563',
    marginBottom: 16,
  },
  previewCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#d1d5db',
    padding: 14,
    marginBottom: 18,
  },
  previewHeader: {
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 1,
    color: '#111827',
    textAlign: 'left',
    marginBottom: 10,
  },
  previewTop: {
    alignItems: 'flex-start',
  },
  previewSquare: {
    width: 126,
    height: 60,
    borderWidth: 2,
    borderColor: '#374151',
    borderRadius: 4,
    backgroundColor: '#fff',
  },
  previewLines: {
    marginTop: 10,
    gap: 12,
  },
  previewLine: {
    fontSize: 15,
    color: '#111827',
    borderBottomWidth: 1,
    borderBottomColor: '#1f2937',
    paddingBottom: 4,
  },
  previewDesc: {
    marginTop: 10,
    fontSize: 13,
    color: '#374151',
  },
  previewBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    gap: 10,
  },
  previewMeta: {
    fontSize: 12,
    color: '#374151',
    fontWeight: '700',
    flex: 1,
  },
  previewFooter: {
    marginTop: 8,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1,
    color: '#111827',
    textAlign: 'center',
  },
  field: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
    color: '#111827',
  },
  primaryBtn: {
    marginTop: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
  secondaryBtn: {
    marginTop: 10,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    paddingVertical: 15,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '700',
  },
});
