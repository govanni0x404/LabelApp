import {
  View, Text, TouchableOpacity, Image,
  StyleSheet, KeyboardAvoidingView, Platform
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function LoginScreen({ navigation }) {
  const insets = useSafeAreaInsets();

  const handleLogin = () => {
    navigation.replace('Main');
  };

  return (
    <KeyboardAvoidingView
      style={[
        styles.container,
        { paddingTop: 24 + insets.top, paddingBottom: 24 + insets.bottom },
      ]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.card}>
        <Image source={require('../../assets/icon.png')} style={styles.logo} />
        <Text style={styles.title}>Label App</Text>
        <Text style={styles.subtitle}>Sistema de impresión de etiquetas</Text>

        <TouchableOpacity style={styles.button} onPress={handleLogin}>
          <Text style={styles.buttonText}>Ingresar</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: '#6366f1', justifyContent: 'center', paddingHorizontal: 24 },
  card:       { backgroundColor: '#fff', borderRadius: 16, padding: 28 },
  logo:       { width: 160, height: 84, alignSelf: 'center', marginBottom: 10, resizeMode: 'contain' },
  title:      { fontSize: 28, fontWeight: 'bold', textAlign: 'center', color: '#1f2937' },
  subtitle:   { fontSize: 13, color: '#6b7280', textAlign: 'center', marginBottom: 28, marginTop: 4 },
  button:     { backgroundColor: '#6366f1', padding: 14, borderRadius: 8, alignItems: 'center', marginTop: 4 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  buttonSecondary: { backgroundColor: '#e5e7eb', padding: 14, borderRadius: 8, alignItems: 'center', marginTop: 10 },
  buttonTextSecondary: { color: '#111827', fontSize: 16, fontWeight: '700' },
  hint:       { marginTop: 16, fontSize: 12, color: '#9ca3af', textAlign: 'center' },
});
