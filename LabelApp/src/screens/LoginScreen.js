import { View, Text, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import VersionLabel from '../components/VersionLabel';
import { colors, radius, shadow } from '../theme';

export default function LoginScreen({ navigation }) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: 24 + insets.top, paddingBottom: 16 + insets.bottom }]}>
      <View style={styles.center}>
        <View style={styles.card}>
          <Image source={require('../../assets/icon.png')} style={styles.logo} />
          <Text style={styles.title}>Label App</Text>
          <Text style={styles.subtitle}>Sistema de impresión de etiquetas</Text>

          <TouchableOpacity style={styles.button} onPress={() => navigation.replace('Main')} activeOpacity={0.85}>
            <Text style={styles.buttonText}>Ingresar</Text>
            <Ionicons name="arrow-forward" size={18} color={colors.white} />
          </TouchableOpacity>
        </View>
      </View>

      <VersionLabel light />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.primary, paddingHorizontal: 24 },
  center: { flex: 1, justifyContent: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg + 4, padding: 28, ...shadow },
  logo: { width: 160, height: 84, alignSelf: 'center', marginBottom: 12, resizeMode: 'contain' },
  title: { fontSize: 28, fontWeight: '800', textAlign: 'center', color: colors.text },
  subtitle: { fontSize: 14, color: colors.textMuted, textAlign: 'center', marginBottom: 28, marginTop: 4 },
  button: {
    backgroundColor: colors.primary, paddingVertical: 15, borderRadius: radius.md,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  buttonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
});
