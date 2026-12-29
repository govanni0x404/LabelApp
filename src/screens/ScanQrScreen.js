import { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, Platform } from 'react-native';
import { Buffer } from 'buffer';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getLabelById } from '../utils/storage';
import { colors, radius } from '../theme';

const QR_PREFIX = 'LBLAPP1:';
const QR_PREFIX_ID = 'LBLAPP2:';

function decodeLabelFromQrString(raw) {
  const text = String(raw ?? '');
  if (text.startsWith(QR_PREFIX_ID)) {
    const id = text.slice(QR_PREFIX_ID.length).trim();
    if (!id) throw new Error('QR inválido.');
    return { type: 'id', id };
  }
  if (text.startsWith(QR_PREFIX)) {
    const b64 = text.slice(QR_PREFIX.length);
    const json = Buffer.from(b64, 'base64').toString('utf8');
    const data = JSON.parse(json);
    if (!data || typeof data !== 'object') throw new Error('QR inválido.');
    return {
      type: 'prefill',
      data: {
        titulo: String(data.titulo ?? ''),
        nombre: String(data.nombre ?? ''),
        descripcion: String(data.descripcion ?? ''),
        items: String(data.items ?? ''),
        precio: String(data.precio ?? ''),
        cantidad: String(data.cantidad ?? ''),
        fechaCreacion: String(data.fechaCreacion ?? ''),
        fechaVencimiento: String(data.fechaVencimiento ?? ''),
      },
    };
  }
  throw new Error('Este QR no corresponde a un diseño de LabelApp.');
}

export default function ScanQrScreen({ navigation }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const insets = useSafeAreaInsets();

  const canUseCamera = useMemo(() => Platform.OS !== 'web', []);

  const handleScan = async ({ data }) => {
    if (scanned) return;
    setScanned(true);
    try {
      const decoded = decodeLabelFromQrString(data);
      if (decoded.type === 'id') {
        const etiqueta = await getLabelById(decoded.id);
        if (!etiqueta) throw new Error('No se encontró el diseño en el historial.');
        navigation.navigate('LabelForm', { etiqueta });
        return;
      }
      navigation.navigate('LabelForm', { prefill: decoded.data });
    } catch (e) {
      Alert.alert('QR inválido', e?.message ?? 'No se pudo leer el QR.', [
        { text: 'Escanear otra vez', onPress: () => setScanned(false) },
        { text: 'Volver', style: 'cancel', onPress: () => navigation.goBack() },
      ]);
    }
  };

  if (!canUseCamera) {
    return (
      <View style={[styles.container, { paddingBottom: 20 + insets.bottom }]}>
        <Text style={styles.title}>Escanear QR</Text>
        <Text style={styles.text}>Esta función no está disponible en Web.</Text>
        <TouchableOpacity style={styles.btn} onPress={() => navigation.goBack()}>
          <Text style={styles.btnText}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!permission) {
    return <View style={[styles.container, { paddingBottom: 20 + insets.bottom }]} />;
  }

  if (!permission.granted) {
    return (
      <View style={[styles.container, { paddingBottom: 20 + insets.bottom }]}>
        <Text style={styles.title}>Permiso de cámara</Text>
        <Text style={styles.text}>Necesitas permitir el uso de la cámara para escanear el QR.</Text>
        <TouchableOpacity style={styles.btn} onPress={requestPermission}>
          <Text style={styles.btnText}>Dar permiso</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={() => navigation.goBack()}>
          <Text style={styles.btnTextSecondary}>Cancelar</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.cameraContainer}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={scanned ? undefined : handleScan}
      />
      <View style={styles.frame} pointerEvents="none" />

      <View style={[styles.overlay, { bottom: 18 + insets.bottom }]}>
        <Text style={styles.overlayTitle}>Apunta al QR del diseño</Text>
        <Text style={styles.overlayText}>Al leerlo, se abrirá el formulario con los datos cargados.</Text>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.btn, styles.btnOverlay]}
            onPress={() => setScanned(false)}
            disabled={!scanned}
          >
            <Text style={styles.btnText}>Escanear otra vez</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.btn, styles.btnSecondary, styles.btnOverlay]} onPress={() => navigation.goBack()}>
            <Text style={styles.btnTextSecondary}>Volver</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 20, justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 10, textAlign: 'center' },
  text: { fontSize: 14, color: colors.textMuted, textAlign: 'center', marginBottom: 18 },
  btn: { backgroundColor: colors.primary, padding: 14, borderRadius: radius.md, alignItems: 'center' },
  btnText: { color: colors.white, fontWeight: '700', fontSize: 15 },
  btnSecondary: { backgroundColor: colors.primarySoft, marginTop: 10 },
  btnTextSecondary: { color: colors.primary, fontWeight: '700', fontSize: 15 },
  frame: {
    position: 'absolute', alignSelf: 'center', top: '22%', width: 240, height: 240,
    borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)', borderRadius: 24,
  },

  cameraContainer: { flex: 1, backgroundColor: '#000' },
  overlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 18,
    backgroundColor: 'rgba(17,24,39,0.75)',
    borderRadius: radius.lg,
    padding: 14,
  },
  overlayTitle: { color: '#fff', fontWeight: '800', fontSize: 16, marginBottom: 6 },
  overlayText: { color: '#e5e7eb', fontSize: 13, marginBottom: 12 },
  actions: {},
  btnOverlay: { width: '100%' },
});
