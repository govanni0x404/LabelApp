import { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, Image, StyleSheet, TextInput, ActivityIndicator,
  KeyboardAvoidingView, Platform, ScrollView, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import VersionLabel from '../components/VersionLabel';
import {
  validacionActiva, revisarLicencia, activarLicencia, PIDE_SUCURSAL,
} from '../utils/intranet';
import { colors, radius, shadow } from '../theme';

// Pasos de la pantalla:
//  'revisando' → consultando la licencia guardada
//  'libre'     → validación apagada (sin id_software): botón Ingresar como antes
//  'pedir'     → hay que escribir la ApiKey
export default function LoginScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [paso, setPaso] = useState(validacionActiva() ? 'revisando' : 'libre');
  const [apiKey, setApiKey] = useState('');
  const [sucursal, setSucursal] = useState('');
  const [pideSucursal, setPideSucursal] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [validando, setValidando] = useState(false);
  const [verClave, setVerClave] = useState(false);

  const entrar = () => navigation.replace('Main');

  useEffect(() => {
    if (!validacionActiva()) return;
    let cancelled = false;
    revisarLicencia().then(r => {
      if (cancelled) return;
      if (r.ok) {
        if (r.sinConexion) {
          Alert.alert(
            'Sin conexión con la intranet',
            `Puedes seguir usando la app ${r.diasRestantes} día(s) más. Conéctate a internet para validar la licencia.`,
            [{ text: 'Entendido', onPress: entrar }],
            { cancelable: false },
          );
        } else {
          entrar();
        }
        return;
      }
      setMensaje(r.mensaje || '');
      setPideSucursal(r.estado === PIDE_SUCURSAL);
      setPaso('pedir');
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleValidar = async () => {
    if (!apiKey.trim()) {
      setMensaje('Escribe la ApiKey que te entregó DataMaule.');
      return;
    }
    setValidando(true);
    setMensaje('');
    try {
      const r = await activarLicencia(apiKey, Number(sucursal) || 0);
      if (r.ok) {
        entrar();
        return;
      }
      setPideSucursal(r.estado === PIDE_SUCURSAL || pideSucursal);
      setMensaje(r.mensaje);
    } finally {
      setValidando(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingTop: 24 + insets.top, paddingBottom: 16 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.center}>
          <View style={styles.card}>
            <Image source={require('../../assets/icon.png')} style={styles.logo} />
            <Text style={styles.title}>Label App</Text>
            <Text style={styles.subtitle}>Sistema de impresión de etiquetas</Text>

            {paso === 'revisando' && (
              <View style={styles.checking}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.checkingText}>Validando licencia…</Text>
              </View>
            )}

            {paso === 'libre' && (
              <TouchableOpacity style={styles.button} onPress={entrar} activeOpacity={0.85}>
                <Text style={styles.buttonText}>Ingresar</Text>
                <Ionicons name="arrow-forward" size={18} color={colors.white} />
              </TouchableOpacity>
            )}

            {paso === 'pedir' && (
              <>
                <Text style={styles.label}>ApiKey de DataMaule</Text>
                <View style={styles.inputWrap}>
                  <Ionicons name="key-outline" size={18} color={colors.textSoft} />
                  <TextInput
                    style={styles.input}
                    value={apiKey}
                    onChangeText={setApiKey}
                    placeholder="Pega aquí tu ApiKey"
                    placeholderTextColor={colors.textSoft}
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry={!verClave}
                  />
                  <TouchableOpacity onPress={() => setVerClave(v => !v)} accessibilityLabel="Mostrar u ocultar">
                    <Ionicons name={verClave ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>

                {pideSucursal && (
                  <>
                    <Text style={[styles.label, { marginTop: 12 }]}>N° de sucursal</Text>
                    <View style={styles.inputWrap}>
                      <Ionicons name="business-outline" size={18} color={colors.textSoft} />
                      <TextInput
                        style={styles.input}
                        value={sucursal}
                        onChangeText={t => setSucursal(t.replace(/\D+/g, ''))}
                        placeholder="Ej: 1"
                        placeholderTextColor={colors.textSoft}
                        keyboardType="numeric"
                      />
                    </View>
                  </>
                )}

                {mensaje ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle" size={18} color={colors.danger} />
                    <Text style={styles.errorText}>{mensaje}</Text>
                  </View>
                ) : null}

                <TouchableOpacity
                  style={[styles.button, validando && { opacity: 0.7 }]}
                  onPress={handleValidar}
                  disabled={validando}
                  activeOpacity={0.85}
                >
                  {validando
                    ? <ActivityIndicator color={colors.white} />
                    : (
                      <>
                        <Text style={styles.buttonText}>Validar e ingresar</Text>
                        <Ionicons name="arrow-forward" size={18} color={colors.white} />
                      </>
                    )}
                </TouchableOpacity>
                <Text style={styles.hint}>La licencia se valida con la intranet de DataMaule.</Text>
              </>
            )}
          </View>
        </View>

        <VersionLabel light />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.primary },
  content: { flexGrow: 1, paddingHorizontal: 24 },
  center: { flex: 1, justifyContent: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg + 4, padding: 28, ...shadow },
  logo: { width: 160, height: 84, alignSelf: 'center', marginBottom: 12, resizeMode: 'contain' },
  title: { fontSize: 28, fontWeight: '800', textAlign: 'center', color: colors.text },
  subtitle: { fontSize: 14, color: colors.textMuted, textAlign: 'center', marginBottom: 24, marginTop: 4 },
  checking: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 14 },
  checkingText: { color: colors.textMuted, fontWeight: '600' },
  label: { fontSize: 13, fontWeight: '600', color: colors.textMuted, marginBottom: 6 },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f9fafb',
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12,
  },
  input: { flex: 1, paddingVertical: 12, fontSize: 15, color: colors.text },
  errorBox: {
    flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: colors.dangerSoft,
    borderRadius: radius.md, padding: 10, marginTop: 12,
  },
  errorText: { flex: 1, color: colors.danger, fontSize: 13 },
  button: {
    backgroundColor: colors.primary, paddingVertical: 15, borderRadius: radius.md, marginTop: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  buttonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  hint: { textAlign: 'center', color: colors.textSoft, fontSize: 12, marginTop: 10 },
});
