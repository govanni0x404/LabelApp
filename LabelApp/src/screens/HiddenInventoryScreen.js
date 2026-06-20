import { useMemo, useState } from 'react';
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

function formatToday() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = String(d.getFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

function cleanText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export default function HiddenInventoryScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState({
    titulo: 'INVENTARIO',
    grupo: '',
    serial: '',
    descripcion: '',
    ubicacion: '',
    cantidad: '1',
    fecha: formatToday(),
    footer: 'CONTROL INTERNO',
  });

  const preview = useMemo(() => ({
    tipo: 'inventory50',
    titulo: cleanText(form.titulo || 'INVENTARIO').slice(0, 18),
    grupo: cleanText(form.grupo).slice(0, 18),
    serial: cleanText(form.serial).slice(0, 18),
    descripcion: cleanText(form.descripcion).slice(0, 28),
    ubicacion: cleanText(form.ubicacion).slice(0, 18),
    cantidad: cleanText(form.cantidad).slice(0, 6),
    fecha: cleanText(form.fecha).slice(0, 10),
    footer: cleanText(form.footer || 'CONTROL INTERNO').slice(0, 22),
  }), [form]);

  const update = (key, value) => {
    setForm(prev => ({ ...prev, [key]: value }));
  };

  const handlePrint = () => {
    if (!preview.grupo && !preview.serial && !preview.descripcion) {
      Alert.alert('Datos incompletos', 'Agrega al menos grupo, serie o descripcion antes de imprimir.');
      return;
    }
    navigation.navigate('Printer', {
      etiqueta: preview,
      printMode: 'inventory50',
    });
  };

  const handleClear = () => {
    setForm({
      titulo: 'INVENTARIO',
      grupo: '',
      serial: '',
      descripcion: '',
      ubicacion: '',
      cantidad: '1',
      fecha: formatToday(),
      footer: 'CONTROL INTERNO',
    });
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
          Seccion privada para etiquetas de inventario con diseno compacto y compatible con impresoras Bluetooth.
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
          <Text style={styles.primaryBtnText}>Ir a imprimir</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.secondaryBtn} onPress={handleClear}>
          <Text style={styles.secondaryBtnText}>Limpiar datos</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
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
  previewDate: {
    marginTop: 6,
    fontSize: 11,
    color: '#6b7280',
    textAlign: 'center',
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
    backgroundColor: '#111827',
    borderRadius: 12,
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
    backgroundColor: '#e5e7eb',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: '#111827',
    fontSize: 15,
    fontWeight: '700',
  },
});
