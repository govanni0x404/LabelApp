import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { getPrinter } from '../utils/storage';
import { connectPrinter, isPrinterConnected, printTestPage } from '../utils/printer';
import VersionLabel from '../components/VersionLabel';
import { colors, radius, shadow } from '../theme';

const OPCIONES = [
  { icon: 'add-circle-outline', label: 'Nueva etiqueta', hint: 'Crear e imprimir', ruta: 'LabelForm', color: colors.primary },
  { icon: 'time-outline', label: 'Historial', hint: 'Etiquetas guardadas', ruta: 'History', color: colors.sky },
  { icon: 'albums-outline', label: 'Plantillas', hint: 'Reutiliza diseños', ruta: 'Templates', color: colors.violet },
  { icon: 'qr-code-outline', label: 'Escanear QR', hint: 'Abrir una etiqueta', ruta: 'ScanQR', color: colors.amber },
];

export default function HomeScreen({ navigation }) {
  const [printer, setPrinter] = useState(null);
  const [checking, setChecking] = useState(false);
  const [printerOk, setPrinterOk] = useState(null);
  const insets = useSafeAreaInsets();
  const secretTapRef = useRef({ count: 0, timeout: null });

  // Al volver al inicio se revisa si la impresora sigue conectada DE VERDAD (sin reconectar).
  useFocusEffect(useCallback(() => {
    let cancelled = false;
    (async () => {
      const p = await getPrinter();
      if (cancelled) return;
      setPrinter(p);
      const conectada = p?.id ? await isPrinterConnected(p.id) : false;
      if (!cancelled) setPrinterOk(conectada ? true : null);
    })();
    // Si se apaga estando en el inicio, el estado también se actualiza
    const timer = setInterval(async () => {
      const p = await getPrinter();
      const conectada = p?.id ? await isPrinterConnected(p.id) : false;
      if (!cancelled && !conectada) setPrinterOk(prev => (prev === true ? null : prev));
    }, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []));

  useEffect(() => () => {
    if (secretTapRef.current.timeout) clearTimeout(secretTapRef.current.timeout);
  }, []);

  const handleReconnect = async () => {
    if (!printer?.id) {
      navigation.navigate('Printer');
      return;
    }
    setChecking(true);
    let device = null;
    try {
      device = await connectPrinter(printer.id);
      setPrinterOk(true);
      // Si ya estaba conectada, el botón dice "Probar": imprime la página de prueba
      if (printerOk === true) await printTestPage(device, printer.name ?? printer.id);
    } catch (e) {
      setPrinterOk(false);
      Alert.alert('Error', device
        ? (e?.message ?? 'No se pudo imprimir la prueba.')
        : 'No se pudo conectar. Asegúrate de que la impresora esté encendida.');
    } finally {
      setChecking(false);
    }
  };

  // 5 toques seguidos sobre el saludo abren la sección privada de inventario.
  const handleSecretOpen = () => {
    const ref = secretTapRef.current;
    if (ref.timeout) clearTimeout(ref.timeout);
    ref.count += 1;
    ref.timeout = setTimeout(() => {
      ref.count = 0;
      ref.timeout = null;
    }, 2200);

    if (ref.count >= 5) {
      clearTimeout(ref.timeout);
      secretTapRef.current = { count: 0, timeout: null };
      navigation.navigate('HiddenInventory');
    }
  };

  const estado = printerOk === true ? 'ok' : printerOk === false ? 'bad' : printer?.id ? 'saved' : 'none';
  const estadoInfo = {
    ok: { icon: 'checkmark-circle', color: colors.success, text: 'Conectada' },
    bad: { icon: 'alert-circle', color: colors.danger, text: 'Sin conexión' },
    saved: { icon: 'print', color: colors.primary, text: 'Sin conectar' },
    none: { icon: 'print-outline', color: colors.textSoft, text: 'No configurada' },
  }[estado];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: 16 + insets.bottom }]}
      showsVerticalScrollIndicator={false}
    >
      <TouchableOpacity activeOpacity={1} onPress={handleSecretOpen}>
        <Text style={styles.bienvenida}>¿Qué deseas hacer?</Text>
        <Text style={styles.sub}>Elige una opción para comenzar</Text>
      </TouchableOpacity>

      {/* Tarjeta de la impresora */}
      <View style={[styles.printerBox, estado === 'ok' && styles.printerOk, estado === 'bad' && styles.printerBad]}>
        <View style={[styles.printerIcon, { backgroundColor: `${estadoInfo.color}1a` }]}>
          <Ionicons name={estadoInfo.icon} size={24} color={estadoInfo.color} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.printerTitleRow}>
            <Text style={styles.printerTitle}>Impresora</Text>
            <View style={[styles.estadoPill, { backgroundColor: `${estadoInfo.color}1a` }]}>
              <Text style={[styles.estadoText, { color: estadoInfo.color }]}>{estadoInfo.text}</Text>
            </View>
          </View>
          <Text style={styles.printerText} numberOfLines={1}>
            {printer?.id ? (printer.name ?? printer.id) : 'Toca "Configurar" para elegir una'}
          </Text>
        </View>
        <TouchableOpacity style={styles.printerBtn} onPress={handleReconnect} disabled={checking}>
          {checking
            ? <ActivityIndicator size="small" color={colors.primary} />
            : <Text style={styles.printerBtnText}>{!printer?.id ? 'Configurar' : printerOk === true ? 'Probar' : 'Conectar'}</Text>}
        </TouchableOpacity>
      </View>

      {/* Opciones principales en cuadrícula */}
      <View style={styles.grid}>
        {OPCIONES.map(op => (
          <TouchableOpacity
            key={op.ruta}
            style={styles.tile}
            activeOpacity={0.85}
            onPress={() => navigation.navigate(op.ruta)}
          >
            <View style={[styles.tileIcon, { backgroundColor: `${op.color}1a` }]}>
              <Ionicons name={op.icon} size={28} color={op.color} />
            </View>
            <Text style={styles.tileLabel}>{op.label}</Text>
            <Text style={styles.tileHint}>{op.hint}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.rowBtn} activeOpacity={0.85} onPress={() => navigation.navigate('Printer')}>
        <View style={[styles.tileIcon, styles.rowIcon, { backgroundColor: `${colors.emerald}1a` }]}>
          <Ionicons name="bluetooth" size={22} color={colors.emerald} />
        </View>
        <Text style={styles.rowLabel}>Impresoras Bluetooth</Text>
        <Ionicons name="chevron-forward" size={20} color={colors.textSoft} />
      </TouchableOpacity>

      <View style={{ flex: 1 }} />
      <VersionLabel />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, flexGrow: 1 },
  bienvenida: { fontSize: 24, fontWeight: '800', color: colors.text },
  sub: { fontSize: 14, color: colors.textMuted, marginTop: 2, marginBottom: 18 },

  printerBox: {
    backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, marginBottom: 18,
    flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.border,
  },
  printerOk: { borderColor: colors.success, backgroundColor: '#ecfdf5' },
  printerBad: { borderColor: colors.danger, backgroundColor: '#fef2f2' },
  printerIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  printerTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  printerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  estadoPill: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  estadoText: { fontSize: 11, fontWeight: '800' },
  printerText: { marginTop: 2, fontSize: 13, color: colors.textMuted },
  printerBtn: {
    backgroundColor: colors.primarySoft, paddingVertical: 8, paddingHorizontal: 12,
    borderRadius: radius.pill, minWidth: 92, alignItems: 'center',
  },
  printerBtnText: { fontWeight: '700', color: colors.primary, fontSize: 13 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  tile: {
    width: '48%', backgroundColor: colors.card, borderRadius: radius.lg, padding: 16,
    marginBottom: 14, ...shadow,
  },
  tileIcon: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  tileLabel: { fontSize: 16, fontWeight: '700', color: colors.text },
  tileHint: { fontSize: 12, color: colors.textMuted, marginTop: 2 },

  rowBtn: {
    backgroundColor: colors.card, borderRadius: radius.lg, padding: 14,
    flexDirection: 'row', alignItems: 'center', gap: 12, ...shadow,
  },
  rowIcon: { width: 42, height: 42, marginBottom: 0 },
  rowLabel: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
});
