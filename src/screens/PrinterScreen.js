import { useCallback, useEffect, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, Image,
  StyleSheet, ActivityIndicator, Alert, ScrollView, TextInput
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import QRCode from 'qrcode';
import { scanPrinters, connectPrinter, isPrinterConnected, printLabel, printInventoryLabel, printTestPage } from '../utils/printer';
import { getPrinter, savePrinter, getSettings } from '../utils/storage';
import { formatPrecio } from '../utils/escpos';
import { Ionicons } from '@expo/vector-icons';
import NutritionPreview from '../components/NutritionPreview';
import { colors, radius, shadow } from '../theme';

// Convierte el texto del campo "Copias" en un número válido (mínimo 1, máximo 99).
const toCopies = (value) => Math.min(99, Math.max(1, Number(String(value ?? '').replace(/\D+/g, '')) || 1));

export default function PrinterScreen({ navigation, route }) {
  const etiqueta = route.params?.etiqueta ?? null;
  const printMode = route.params?.printMode ?? 'default';
  const insets = useSafeAreaInsets();

  const [dispositivos, setDispositivos] = useState([]);
  const [escaneando,   setEscaneando]   = useState(false);
  const [conectado,    setConectado]    = useState(null);
  const [imprimiendo,  setImprimiendo]  = useState(false);
  const [qrUri,        setQrUri]        = useState(null);
  const [settings,     setSettings]     = useState(null);
  const [copies,       setCopies]       = useState('1');
  const [probando,     setProbando]     = useState(false);

  const [guardada,     setGuardada]     = useState(null);
  const [conectando,   setConectando]   = useState(false);
  const ocupada = imprimiendo || probando;

  const volverAlMenu = () => {
    navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (printMode === 'inventory50') { setQrUri(null); return; }
      if (!etiqueta?.id) { setQrUri(null); return; }
      try {
        const uri = await QRCode.toDataURL(`LBLAPP2:${etiqueta.id}`, { errorCorrectionLevel: 'M', margin: 1, scale: 6 });
        if (cancelled) return;
        setQrUri(uri);
      } catch {
        if (cancelled) return;
        setQrUri(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [etiqueta?.id, printMode]);

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await getSettings();
        if (cancelled) return;
        setSettings(s);
        setCopies(String(s?.defaultCopies ?? 1));
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, []));

  // Conecta con la última impresora usada. Devuelve true si quedó conectada.
  const conectarGuardada = useCallback(async () => {
    const saved = await getPrinter();
    setGuardada(saved?.id ? saved : null);
    if (!saved?.id) return false;
    setConectando(true);
    try {
      const dev = await connectPrinter(saved.id);
      setConectado({ ...dev, id: saved.id, name: saved.name ?? dev?.name });
      return true;
    } catch {
      return false;
    } finally {
      setConectando(false);
    }
  }, []);

  // Al abrir la pantalla se intenta conectar una vez.
  useEffect(() => {
    conectarGuardada();
  }, [conectarGuardada]);

  // Mientras la pantalla está abierta, cada 4 segundos se revisa si la impresora sigue conectada.
  const conectadoId = conectado?.id ?? null;
  useFocusEffect(useCallback(() => {
    if (!conectadoId || ocupada) return undefined;
    let cancelled = false;
    const revisar = async () => {
      const sigue = await isPrinterConnected(conectadoId);
      if (!cancelled && !sigue) setConectado(null);
    };
    revisar();
    const timer = setInterval(revisar, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [conectadoId, ocupada]));

  const handleReconectar = async () => {
    if (!(await conectarGuardada())) {
      Alert.alert('Error', 'No se pudo conectar. Asegúrate de que la impresora esté encendida.');
    }
  };

  const iniciarScan = async () => {
    setDispositivos([]);
    setEscaneando(true);
    try {
      await scanPrinters(setDispositivos);
    } catch (e) {
      Alert.alert('Bluetooth', e?.message ?? 'No se pudo acceder a Bluetooth.');
      setDispositivos([]);
    } finally {
      setEscaneando(false);
    }
  };

  const handleConectar = async (device) => {
    try {
      const dev = await connectPrinter(device.id);
      setConectado({ ...dev, id: device.id, name: device.name ?? dev?.name });
      const nueva = { id: device.id, name: device.name ?? dev?.name ?? null };
      setGuardada(nueva);
      await savePrinter(nueva);
      Alert.alert('✅ Conectado', `Impresora: ${device.name}`);
    } catch {
      Alert.alert('Error', 'No se pudo conectar. Asegúrate de que la impresora esté encendida.');
    }
  };

  const handleImprimir = async () => {
    let device = conectado;
    if (!device) {
      const saved = await getPrinter();
      if (saved?.id) {
        try {
          const dev = await connectPrinter(saved.id);
          device = { ...dev, id: saved.id, name: saved.name ?? dev?.name };
          setConectado(device);
        } catch {}
      }
    }
    if (!device) { Alert.alert('Sin impresora', 'Conecta una impresora primero.'); return; }
    if (!etiqueta)  { Alert.alert('Sin etiqueta',  'Navega desde el formulario.'); return; }
    setImprimiendo(true);
    try {
      const n = toCopies(copies);
      if (printMode === 'inventory50') {
        await printInventoryLabel(device, etiqueta, { copies: n });
      } else {
        await printLabel(device, etiqueta, { copies: n });
      }
      Alert.alert('✅ Enviado', 'La etiqueta fue enviada a la impresora.', [
        { text: 'OK', onPress: volverAlMenu },
      ], { cancelable: false });
    } catch (e) {
      Alert.alert('Error al imprimir', e.message);
    } finally {
      setImprimiendo(false);
    }
  };

  const handleProbar = async () => {
    if (!conectado || probando) return;
    setProbando(true);
    try {
      await printTestPage(conectado, conectado.name ?? conectado.id);
    } catch (e) {
      Alert.alert('Error al imprimir', e?.message ?? 'No se pudo imprimir la prueba.');
    } finally {
      setProbando(false);
    }
  };

  return (
    <View style={[styles.container, { paddingBottom: 16 + insets.bottom }]}>

      {/* Estado conexión */}
      <View style={[styles.statusBox, conectado ? styles.statusOn : styles.statusOff]}>
        <Ionicons
          name={conectado ? 'checkmark-circle' : 'ellipse-outline'}
          size={20}
          color={conectado ? colors.success : colors.textSoft}
        />
        <Text style={styles.statusText} numberOfLines={1}>
          {conectado ? `Conectado: ${conectado.name ?? 'Impresora'}` : conectando ? 'Conectando…' : 'Sin impresora conectada'}
        </Text>
        {conectado && etiqueta ? (
          <TouchableOpacity style={styles.btnProbar} onPress={handleProbar} disabled={probando}>
            {probando
              ? <ActivityIndicator size="small" color={colors.success} />
              : <Text style={styles.btnProbarText}>Probar</Text>}
          </TouchableOpacity>
        ) : null}
        {!conectado && guardada ? (
          <TouchableOpacity style={[styles.btnProbar, styles.btnReconectar]} onPress={handleReconectar} disabled={conectando}>
            {conectando
              ? <ActivityIndicator size="small" color={colors.primary} />
              : <Text style={[styles.btnProbarText, { color: colors.primary }]}>Reconectar</Text>}
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Botón escanear */}
      <TouchableOpacity style={styles.btnScan} onPress={iniciarScan} disabled={escaneando}>
        {escaneando
          ? <><ActivityIndicator color={colors.primary} /><Text style={styles.btnScanText}>Buscando…</Text></>
          : <><Ionicons name="bluetooth" size={18} color={colors.primary} /><Text style={styles.btnScanText}>Buscar impresoras Bluetooth</Text></>
        }
      </TouchableOpacity>

      {/* Lista de dispositivos */}
      <FlatList
        data={dispositivos}
        keyExtractor={item => item.id}
        style={styles.lista}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {escaneando ? 'Buscando dispositivos…' : 'Presiona "Buscar" para escanear'}
          </Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.device, conectado?.id === item.id && styles.deviceActivo]}
            onPress={() => handleConectar(item)}
          >
            <Ionicons
              name="print-outline"
              size={22}
              color={conectado?.id === item.id ? colors.primary : colors.textMuted}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.deviceName}>{item.name || 'Dispositivo sin nombre'}</Text>
              <Text style={styles.deviceId}>{item.id}</Text>
            </View>
            {conectado?.id === item.id ? <Ionicons name="checkmark" size={20} color={colors.primary} /> : null}
          </TouchableOpacity>
        )}
      />

      {/* Vista previa */}
      {etiqueta && (
        <>
          <View style={styles.infoEtiqueta}>
            <Text style={styles.infoText}>
              {printMode === 'inventory50' ? 'Vista previa adhesiva 50x30' : 'Vista previa'}
            </Text>
          </View>
          <View style={styles.previewBox}>
            <ScrollView>
              {printMode === 'inventory50' ? (
                <View style={styles.previewSecretCard}>
                  <Text style={styles.previewSecretHeader}>{etiqueta.titulo || 'INVENTARIO'}</Text>
                  <View style={styles.previewSecretTop}>
                    <View style={styles.previewSecretSquare} />
                  </View>
                  <View style={styles.previewSecretLines}>
                    <Text style={styles.previewSecretLine}>Grupo: {etiqueta.grupo || '__________'}</Text>
                    <Text style={styles.previewSecretLine}>Serie: {etiqueta.serial || '__________'}</Text>
                  </View>
                  <Text style={styles.previewDesc}>Descripcion: {etiqueta.descripcion || 'Producto'}</Text>
                  <Text style={styles.previewDesc}>Ubicacion: {etiqueta.ubicacion || 'Sin definir'}</Text>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewMeta}>Cantidad: {etiqueta.cantidad || '-'}</Text>
                    <Text style={styles.previewMeta}>Fecha: {etiqueta.fecha || '--/--/----'}</Text>
                  </View>
                  <Text style={styles.previewSecretFooter}>{etiqueta.footer || 'CONTROL INTERNO'}</Text>
                </View>
              ) : (
                <View style={styles.previewCard}>
                  <Text style={styles.previewTitulo}>{etiqueta.titulo}</Text>
                  <Text style={styles.previewNombre}>{etiqueta.nombre}</Text>

                  {(((settings?.fields?.precio?.enabled !== false) && etiqueta.precio) || ((settings?.fields?.cantidad?.enabled !== false) && etiqueta.cantidad)) ? (
                    <View style={styles.previewRow}>
                      {(settings?.fields?.precio?.enabled !== false) && etiqueta.precio
                        ? <Text style={styles.previewMeta}>{settings?.fields?.precio?.label ?? 'Precio'}: {formatPrecio(etiqueta.precio)}</Text>
                        : null}
                      {(settings?.fields?.cantidad?.enabled !== false) && etiqueta.cantidad
                        ? <Text style={styles.previewMeta}>{settings?.fields?.cantidad?.label ?? 'Cantidad'}: {etiqueta.cantidad}</Text>
                        : null}
                    </View>
                  ) : null}
                  <View style={styles.previewRow}>
                    <Text style={styles.previewMeta}>{settings?.fields?.fechaCreacion?.label ?? 'Fecha de creación'}: {etiqueta.fechaCreacion}</Text>
                    <Text style={styles.previewMeta}>{settings?.fields?.fechaVencimiento?.label ?? 'Fecha de vencimiento'}: {etiqueta.fechaVencimiento}</Text>
                  </View>

                  {(settings?.fields?.descripcion?.enabled !== false) && etiqueta.descripcion
                    ? <Text style={styles.previewDesc}>{etiqueta.descripcion}</Text>
                    : null}

                  {(settings?.fields?.items?.enabled !== false) && etiqueta.items ? (
                    <View>
                      {String(etiqueta.items).split(',').map(s => s.trim()).filter(Boolean).map((s, idx) => (
                        <Text key={`${s}-${idx}`} style={styles.previewItems}>• {s}</Text>
                      ))}
                    </View>
                  ) : null}

                  <NutritionPreview nutricion={etiqueta.nutricion} cfg={settings?.nutricion} />

                  <View style={styles.previewQrBox}>
                    {qrUri
                      ? <Image source={{ uri: qrUri }} style={styles.previewQrImg} resizeMode="contain" />
                      : <Text style={styles.previewQrFallback}>QR</Text>
                    }
                  </View>
                </View>
              )}
            </ScrollView>
          </View>
        </>
      )}

      {etiqueta ? (
        <>
          <View style={styles.copiesRow}>
            <Text style={styles.copiesLabel}>Copias</Text>
            <TouchableOpacity style={styles.copiesBtn} onPress={() => setCopies(String(Math.max(1, toCopies(copies) - 1)))}>
              <Ionicons name="remove" size={20} color={colors.text} />
            </TouchableOpacity>
            <TextInput
              style={styles.copiesInput}
              value={String(copies)}
              onChangeText={t => setCopies(t.replace(/\D+/g, '').slice(0, 2))}
              onBlur={() => setCopies(String(toCopies(copies)))}
              keyboardType="numeric"
            />
            <TouchableOpacity style={styles.copiesBtn} onPress={() => setCopies(String(Math.min(99, toCopies(copies) + 1)))}>
              <Ionicons name="add" size={20} color={colors.text} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.btnPrint, (!conectado || imprimiendo) && styles.btnDisabled]}
            onPress={handleImprimir}
            disabled={!conectado || imprimiendo}
          >
            {imprimiendo
              ? <ActivityIndicator color="#fff" />
              : <><Ionicons name="print" size={20} color={colors.white} /><Text style={styles.btnPrintText}>Imprimir etiqueta</Text></>
            }
          </TouchableOpacity>
        </>
      ) : (
        <TouchableOpacity
          style={[styles.btnPrint, (!conectado || probando) && styles.btnDisabled]}
          onPress={handleProbar}
          disabled={!conectado || probando}
        >
          {probando
            ? <ActivityIndicator color="#fff" />
            : <><Ionicons name="document-text-outline" size={20} color={colors.white} /><Text style={styles.btnPrintText}>Imprimir página de prueba</Text></>
          }
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: colors.bg, padding: 16 },
  statusBox:     { padding: 12, borderRadius: radius.md, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1 },
  statusOn:      { backgroundColor: '#ecfdf5', borderColor: colors.success },
  statusOff:     { backgroundColor: colors.card, borderColor: colors.border },
  btnProbar:     { backgroundColor: colors.white, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 6,
                   borderWidth: 1, borderColor: colors.success, minWidth: 70, alignItems: 'center' },
  btnReconectar: { borderColor: colors.primary },
  btnProbarText: { color: colors.success, fontWeight: '700', fontSize: 13 },
  statusText:    { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  btnScan:       { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
                   backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primary,
                   borderRadius: radius.md, padding: 14, marginBottom: 12 },
  btnScanText:   { color: colors.primary, fontWeight: '700', fontSize: 15 },
  lista:         { flex: 1 },
  empty:         { textAlign: 'center', color: colors.textSoft, marginTop: 30, fontSize: 14 },
  device:        { backgroundColor: colors.card, padding: 14, borderRadius: radius.md, marginBottom: 8,
                   borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 },
  deviceActivo:  { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  deviceName:    { fontSize: 15, fontWeight: '600', color: colors.text },
  deviceId:      { fontSize: 11, color: colors.textSoft, marginTop: 2 },
  infoEtiqueta:  { marginTop: 4, marginBottom: 6 },
  infoText:      { fontSize: 13, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  previewBox:    { backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
                   borderStyle: 'dashed', padding: 12, maxHeight: 300, marginBottom: 12 },
  previewCard:   { gap: 8 },
  previewSecretCard: { gap: 8 },
  previewTitulo: { fontSize: 18, fontWeight: '900', color: '#111827', textAlign: 'center' },
  previewNombre: { fontSize: 16, fontWeight: '700', color: '#111827', textAlign: 'center' },
  previewSecretHeader: { fontSize: 24, fontWeight: '900', color: '#111827', letterSpacing: 1 },
  previewSecretTop: { alignItems: 'flex-start' },
  previewSecretSquare: { width: 120, height: 58, borderWidth: 2, borderColor: '#374151', borderRadius: 4 },
  previewSecretLines: { gap: 10, marginTop: 8 },
  previewSecretLine: { fontSize: 14, color: '#111827', borderBottomWidth: 1, borderBottomColor: '#1f2937', paddingBottom: 4 },
  previewDesc:   { fontSize: 13, color: '#374151' },
  previewItems:  { fontSize: 13, color: '#374151', lineHeight: 18 },
  previewRow:    { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  previewMeta:   { fontSize: 12, color: '#6b7280' },
  previewSecretFooter: { fontSize: 18, fontWeight: '900', color: '#111827', letterSpacing: 1, textAlign: 'center' },
  previewQrBox:  { alignSelf: 'center', width: 130, height: 130, borderRadius: 10,
                   borderWidth: 1, borderColor: '#e5e7eb', backgroundColor: '#fff',
                   alignItems: 'center', justifyContent: 'center' },
  previewQrImg:  { width: 120, height: 120 },
  previewQrFallback: { color: '#9ca3af', fontWeight: '800' },
  copiesRow:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 12 },
  copiesLabel:   { fontWeight: '700', color: colors.text, marginRight: 4 },
  copiesBtn:     { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    copiesInput:   { width: 64, height: 44, textAlign: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
                   borderRadius: radius.md, fontSize: 16, fontWeight: '800', color: colors.text },
  btnPrint:      { backgroundColor: colors.primary, padding: 16, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, ...shadow },
  btnDisabled:   { backgroundColor: '#c7c9d6' },
  btnPrintText:  { color: '#fff', fontSize: 16, fontWeight: '700' },
});
