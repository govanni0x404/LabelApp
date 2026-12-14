import { View, Text, StyleSheet } from 'react-native';

// Dibuja los sellos "ALTO EN" (octágono negro) en pantalla.
export default function SellosPreview({ sellos, size = 74 }) {
  return (
    <View style={styles.row}>
      {sellos.map(s => (
        <View key={s.key} style={[styles.octagon, { width: size, height: size }]}>
          <Text style={styles.alto}>ALTO EN</Text>
          <Text style={styles.texto} numberOfLines={2} adjustsFontSizeToFit>{s.texto}</Text>
          <Text style={styles.minsal}>Ministerio de Salud</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  octagon: {
    backgroundColor: '#000', borderRadius: 18, borderWidth: 2, borderColor: '#fff',
    alignItems: 'center', justifyContent: 'center', padding: 4,
  },
  alto: { color: '#fff', fontWeight: '900', fontSize: 11 },
  texto: { color: '#fff', fontWeight: '900', fontSize: 10, textAlign: 'center' },
  minsal: { color: '#fff', fontSize: 6, marginTop: 2 },
});
