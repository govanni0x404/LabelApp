import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getPrinter } from '../utils/storage';
import { connectPrinter } from '../utils/printer';

export default function HomeScreen({ navigation }) {
  const [printer, setPrinter] = useState(null);
  const [checking, setChecking] = useState(false);
  const [printerOk, setPrinterOk] = useState(null);
  const insets = useSafeAreaInsets();
  const secretTapRef = useRef({ count: 0, timeout: null });

  useFocusEffect(useCallback(() => {
    setPrinterOk(null);
    getPrinter().then(setPrinter);
  }, []));

  useEffect(() => {
    return () => {
      if (secretTapRef.current.timeout) {
        clearTimeout(secretTapRef.current.timeout);
      }
    };
  }, []);

  const handleReconnect = async () => {
    if (!printer?.id) {
      navigation.navigate('Printer');
      return;
    }
    setChecking(true);
    try {
      await connectPrinter(printer.id);
      setPrinterOk(true);
      Alert.alert('✅ Conectado', `Impresora: ${printer.name ?? 'Impresora'}`);
    } catch {
      setPrinterOk(false);
      Alert.alert('Error', 'No se pudo conectar. Asegúrate de que la impresora esté encendida.');
    } finally {
      setChecking(false);
    }
  };

  const handleSecretOpen = () => {
    if (secretTapRef.current.timeout) {
      clearTimeout(secretTapRef.current.timeout);
    }

    secretTapRef.current.count += 1;
    secretTapRef.current.timeout = setTimeout(() => {
      secretTapRef.current.count = 0;
      secretTapRef.current.timeout = null;
    }, 2200);

    if (secretTapRef.current.count >= 5) {
      clearTimeout(secretTapRef.current.timeout);
      secretTapRef.current = { count: 0, timeout: null };
      navigation.navigate('HiddenInventory');
    }
  };

  const opciones = [
    { emoji: '➕', label: 'Nuevo Diseño', ruta: 'LabelForm', color: '#6366f1' },
    { emoji: '📋', label: 'Historial',      ruta: 'History',   color: '#0ea5e9' },
    { emoji: '🗂️', label: 'Plantillas',     ruta: 'Templates', color: '#8b5cf6' },
    { emoji: '📷', label: 'Escanear QR',    ruta: 'ScanQR',    color: '#f59e0b' },
    { emoji: '🖨️', label: 'Impresoras Bluetooth',     ruta: 'Printer',   color: '#10b981' },
  ];

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: 8 + insets.top, paddingBottom: 32 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity activeOpacity={1} onPress={handleSecretOpen}>
          <Text style={styles.bienvenida}>¿Qué deseas hacer?</Text>
        </TouchableOpacity>

        <View style={[styles.printerBox, printerOk === true && styles.printerOk, printerOk === false && styles.printerBad]}>
          <View style={styles.printerRow}>
            <Text style={styles.printerTitle}>🖨️ Impresora</Text>
            <TouchableOpacity style={styles.printerBtn} onPress={handleReconnect} disabled={checking}>
              {checking
                ? <ActivityIndicator />
                : <Text style={styles.printerBtnText}>{printer?.id ? 'Reconectar' : 'Configurar'}</Text>
              }
            </TouchableOpacity>
          </View>
          <Text style={styles.printerText}>
            {printer?.id ? `Guardada: ${printer.name ?? printer.id}` : 'No hay impresora guardada.'}
          </Text>
        </View>

        {opciones.map(op => (
          <TouchableOpacity
            key={op.ruta}
            style={[styles.card, { borderLeftColor: op.color }]}
            onPress={() => navigation.navigate(op.ruta)}
          >
            <Text style={styles.cardEmoji}>{op.emoji}</Text>
            <Text style={styles.cardLabel}>{op.label}</Text>
            <Text style={styles.cardArrow}>›</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: '#f5f5f5' },
  content:     { padding: 20 },
  bienvenida:  { fontSize: 22, fontWeight: '700', color: '#1f2937', marginBottom: 16 },
  printerBox:  { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 16,
                 borderWidth: 1, borderColor: '#e5e7eb' },
  printerOk:   { borderColor: '#10b981', backgroundColor: '#ecfdf5' },
  printerBad:  { borderColor: '#ef4444', backgroundColor: '#fef2f2' },
  printerRow:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  printerTitle:{ fontSize: 15, fontWeight: '800', color: '#111827' },
  printerText: { marginTop: 6, fontSize: 13, color: '#4b5563' },
  printerBtn:  { backgroundColor: '#e5e7eb', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
  printerBtnText: { fontWeight: '800', color: '#111827' },
  card:        { backgroundColor: '#fff', borderRadius: 12, padding: 20, marginBottom: 14,
                 flexDirection: 'row', alignItems: 'center', borderLeftWidth: 5,
                 shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  cardEmoji:   { fontSize: 28, marginRight: 16 },
  cardLabel:   { flex: 1, fontSize: 17, fontWeight: '600', color: '#374151' },
  cardArrow:   { fontSize: 24, color: '#9ca3af' },
});
