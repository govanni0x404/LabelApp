import { Alert } from 'react-native';
import { useNavigation, usePreventRemove } from '@react-navigation/native';

/** Si hay cambios sin guardar, pregunta antes de salir de la pantalla (flecha o botón "atrás"). */
export default function useConfirmarSalida(hayCambios) {
  const navigation = useNavigation();
  usePreventRemove(hayCambios, ({ data }) => {
    Alert.alert('Cambios sin guardar', 'Si sales ahora, se pierde lo que cambiaste.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Salir sin guardar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
}
