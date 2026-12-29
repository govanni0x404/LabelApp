import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { exportarRespaldo, elegirRespaldo, cargarRespaldo } from '../utils/respaldo';
import { formatDate } from '../utils/dates';
import { colors, radius } from '../theme';

/** Botones para crear y cargar un respaldo. onCargado(resultado) se llama al terminar de cargar. */
export default function BackupSection({ onCargado }) {
  const [ocupado, setOcupado] = useState(null); // 'exportar' | 'cargar' | null

  const conEspera = async (tipo, tarea) => {
    if (ocupado) return;
    setOcupado(tipo);
    try {
      await tarea();
    } catch (e) {
      Alert.alert('Respaldo', e?.message || 'No se pudo completar.');
    } finally {
      setOcupado(null);
    }
  };

  const cargar = (respaldo) => conEspera('cargar', async () => {
    const r = await cargarRespaldo(respaldo);
    onCargado?.(r);
    const nada = !r.etiquetas && !r.plantillas && !r.inventario && !r.configuracion;
    Alert.alert('✅ Respaldo cargado', nada
      ? 'Todo lo del archivo ya estaba en este teléfono.'
      : `Se agregaron ${r.etiquetas} etiqueta(s) y ${r.plantillas} plantilla(s).${r.inventario ? ` También ${r.inventario} de inventario.` : ''}${r.configuracion ? ' También se cargó la configuración.' : ''}`);
  });

  const elegir = () => conEspera('cargar', async () => {
    const respaldo = await elegirRespaldo();
    if (!respaldo) return;
    const fecha = respaldo.creadoEn ? ` del ${formatDate(new Date(respaldo.creadoEn))}` : '';
    Alert.alert(
      'Cargar respaldo',
      `Respaldo${fecha}: ${respaldo.etiquetas.length} etiqueta(s) y ${respaldo.plantillas.length} plantilla(s)${respaldo.inventario.length ? `, más ${respaldo.inventario.length} de inventario` : ''}. Se agregará lo que falte; lo que ya tienes no se cambia.`,
      [{ text: 'Cancelar', style: 'cancel' }, { text: 'Cargar', onPress: () => cargar(respaldo) }],
    );
  });

  const boton = (tipo, icon, texto, onPress) => (
    <TouchableOpacity style={[styles.btn, ocupado && { opacity: 0.6 }]} onPress={onPress} disabled={Boolean(ocupado)}>
      {ocupado === tipo
        ? <ActivityIndicator size="small" color={colors.primary} />
        : <Ionicons name={icon} size={18} color={colors.primary} />}
      <Text style={styles.btnText}>{texto}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.hint}>
        El archivo lleva tus etiquetas, plantillas y configuración. Guárdalo fuera del teléfono (Drive, correo…)
        para recuperarlas si lo pierdes o lo cambias.
      </Text>
      {boton('exportar', 'share-outline', 'Crear respaldo', () => conEspera('exportar', exportarRespaldo))}
      {boton('cargar', 'download-outline', 'Cargar respaldo', elegir)}
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 12, color: colors.textMuted, lineHeight: 16 },
  btn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primarySoft,
  },
  btnText: { color: colors.primary, fontWeight: '700', fontSize: 15 },
});
