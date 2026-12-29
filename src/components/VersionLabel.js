import Constants from 'expo-constants';
import { Text, StyleSheet } from 'react-native';
import { colors } from '../theme';

// Muestra la versión de la app (la toma de app.json) centrada abajo.
export const APP_VERSION = Constants?.expoConfig?.version ?? '1.5.0';

export default function VersionLabel({ light = false, style }) {
  return (
    <Text style={[styles.text, light && styles.light, style]}>v{APP_VERSION}</Text>
  );
}

const styles = StyleSheet.create({
  text: { textAlign: 'center', fontSize: 12, color: colors.textSoft, fontWeight: '600', marginTop: 12 },
  light: { color: 'rgba(255,255,255,0.75)' },
});
