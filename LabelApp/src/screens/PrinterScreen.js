import { useCallback, useEffect, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, Image,
  StyleSheet, ActivityIndicator, Alert, ScrollView, TextInput
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import QRCode from 'qrcode';
import { scanPrinters, connectPrinter, printLabel, printInventoryLabel } from '../utils/printer';
import { getPrinter, savePrinter, getSettings } from '../utils/storage';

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

  useFocusEffect(useCallback(() => {
    let cancelled = false;

    (async () => {
      if (conectado) return;
      const saved = await getPrinter();
      if (!saved?.id) return;
      try {
        const dev = await connectPrinter(saved.id);
        if (cancelled) return;
        setConectado({ ...dev, id: saved.id, name: saved.name ?? dev?.name });
      } catch {}
    })();

    return () => {
      cancelled = true;
    };
  }, [conectado]));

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
      await savePrinter({ id: device.id, name: device.name ?? dev?.name ?? null });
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
      const n = Math.max(1, Number(String(copies ?? '').replace(/\D+/g, '')) || 1);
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

  return (
    <View style={[styles.container, { paddingBottom: 16 + insets.bottom }]}>

      {/* Estado conexión */}
      <View style={[styles.statusBox, conectado ? styles.statusOn : styles.statusOff]}>
        <Text style={styles.statusText}>
          {conectado ? `✅ Conectado: ${conectado.name ?? 'Impresora'}` : '⚪ Sin impresora conectada'}
        </Text>
      </View>

      {/* Botón escanear */}
      <TouchableOpacity style={styles.btnScan} onPress={iniciarScan} disabled={escaneando}>
        {escaneando
          ? <><ActivityIndicator color="#6366f1" /><Text style={styles.btnScanText}>  Buscando…</Text></>
          : <Text style={styles.btnScanText}>🔍 Buscar impresoras Bluetooth</Text>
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
            <Text style={styles.deviceName}>🖨️  {item.name}</Text>
            <Text style={styles.deviceId}>{item.id}</Text>
          </TouchableOpacity>
        )}
      />

      {/* Vista previa */}
      {etiqueta && (
        <>
          <View style={styles.infoEtiqueta}>
            <Text style={styles.infoText}>
              {printMode === 'inventory50' ? '📄 Vista previa adhesiva 50x30' : '📄 Vista previa'}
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

                  {(((settings?.fields?.precio?.enabled !== false) && etiqueta.precio) || ((settings?.fields?.cantidad?.enabled !== false) && etiqueta.cantidad)) ? (
                    <View style={styles.previewRow}>
                      {(settings?.fields?.precio?.enabled !== false) && etiqueta.precio
                        ? <Text style={styles.previewMeta}>{settings?.fields?.precio?.label ?? 'Precio'}: ${etiqueta.precio}</Text>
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

      <View style={styles.copiesRow}>
        <Text style={styles.copiesLabel}>Copias</Text>
        <TouchableOpacity style={styles.copiesBtn} onPress={() => setCopies(String(Math.max(1, (Number(copies) || 1) - 1)))}>
          <Text style={styles.copiesBtnText}>−</Text>
        </TouchableOpacity>
        <TextInput
          style={styles.copiesInput}
          value={String(copies)}
          onChangeText={t => setCopies(t.replace(/\D+/g, '') || '1')}
          keyboardType="numeric"
        />
        <TouchableOpacity style={styles.copiesBtn} onPress={() => setCopies(String((Number(copies) || 1) + 1))}>
          <Text style={styles.copiesBtnText}>+</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[styles.btnPrint, (!conectado || imprimiendo) && styles.btnDisabled]}
        onPress={handleImprimir}
        disabled={!conectado || imprimiendo}
      >
        {imprimiendo
          ? <ActivityIndicator color="#fff" />
          : <Text style={styles.btnPrintText}>🖨️  Imprimir etiqueta</Text>
        }
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: '#f5f5f5', padding: 16 },
  statusBox:     { padding: 12, borderRadius: 10, marginBottom: 16 },
  statusOn:      { backgroundColor: '#d1fae5' },
  statusOff:     { backgroundColor: '#f3f4f6' },
  statusText:    { fontSize: 14, fontWeight: '600', color: '#1f2937' },
  btnScan:       { flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
                   borderWidth: 2, borderColor: '#6366f1', borderRadius: 10,
                   padding: 14, marginBottom: 16 },
  btnScanText:   { color: '#6366f1', fontWeight: '600', fontSize: 15 },
  lista:         { flex: 1 },
  empty:         { textAlign: 'center', color: '#9ca3af', marginTop: 40, fontSize: 14 },
  device:        { backgroundColor: '#fff', padding: 14, borderRadius: 10,
                   marginBottom: 8, borderWidth: 1, borderColor: '#e5e7eb' },
  deviceActivo:  { borderColor: '#6366f1', backgroundColor: '#eef2ff' },
  deviceName:    { fontSize: 15, fontWeight: '600', color: '#1f2937' },
  deviceId:      { fontSize: 11, color: '#9ca3af', marginTop: 2 },
  infoEtiqueta:  { backgroundColor: '#fef9c3', padding: 10, borderRadius: 8, marginBottom: 12 },
  infoText:      { fontSize: 13, color: '#713f12' },
  previewBox:    { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#e5e7eb',
                   padding: 12, maxHeight: 220, marginBottom: 12 },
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
  copiesRow:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 10 },
  copiesLabel:   { fontWeight: '800', color: '#111827' },
  copiesBtn:     { backgroundColor: '#e5e7eb', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  copiesBtnText: { fontSize: 18, fontWeight: '900', color: '#111827' },
  copiesInput:   { width: 70, textAlign: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e7eb',
                   borderRadius: 10, paddingVertical: 10, fontWeight: '900', color: '#111827' },
  btnPrint:      { backgroundColor: '#6366f1', padding: 16, borderRadius: 10, alignItems: 'center' },
  btnDisabled:   { backgroundColor: '#c7c7c7' },
  btnPrintText:  { color: '#fff', fontSize: 16, fontWeight: '700' },
});
