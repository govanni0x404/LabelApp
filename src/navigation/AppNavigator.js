import { useEffect } from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import HomeScreen from '../screens/HomeScreen';
import LabelFormScreen from '../screens/LabelFormScreen';
import HistoryScreen from '../screens/HistoryScreen';
import PrinterScreen from '../screens/PrinterScreen';
import ScanQrScreen from '../screens/ScanQrScreen';
import TemplatesScreen from '../screens/TemplatesScreen';
import SettingsScreen from '../screens/SettingsScreen';
import HiddenInventoryScreen from '../screens/HiddenInventoryScreen';
import InventoryHistoryScreen from '../screens/InventoryHistoryScreen';
import TrashScreen from '../screens/TrashScreen';
import { escucharAvisos } from '../utils/notifications';
import { getLabelById } from '../utils/storage';
import { colors, headerOptions } from '../theme';

const Stack = createStackNavigator();

const abrirPapelera = ({ navigation }) => (
  <TouchableOpacity
    onPress={() => navigation.navigate('Trash')}
    style={{ paddingHorizontal: 16 }}
    accessibilityLabel="Papelera"
  >
    <Ionicons name="trash-outline" size={21} color={colors.white} />
  </TouchableOpacity>
);

export default function AppNavigator({ navigation: raiz }) {
  // Tocar un aviso de vencimiento abre la vista de esa etiqueta
  useEffect(() => escucharAvisos(async (id) => {
    const etiqueta = await getLabelById(id).catch(() => null);
    if (etiqueta) raiz.navigate('Main', { screen: 'Printer', params: { etiqueta }, initial: false });
  }), [raiz]);

  return (
    <Stack.Navigator initialRouteName="Home" screenOptions={headerOptions}>
      <Stack.Screen
        name="Home"
        component={HomeScreen}
        options={({ navigation }) => ({
          title: 'Label App',
          headerLeft: () => null,
          headerRight: () => (
            <TouchableOpacity
              onPress={() => navigation.navigate('Settings')}
              style={{ paddingHorizontal: 16 }}
              accessibilityLabel="Configuración"
            >
              <Ionicons name="settings-outline" size={22} color={colors.white} />
            </TouchableOpacity>
          ),
        })}
      />
      <Stack.Screen
        name="LabelForm"
        component={LabelFormScreen}
        options={({ route }) => ({
          title: route.params?.etiqueta?.id ? 'Editar etiqueta' : 'Nueva etiqueta',
        })}
      />
      <Stack.Screen name="History" component={HistoryScreen} options={(p) => ({ title: 'Historial', headerRight: () => abrirPapelera(p) })} />
      <Stack.Screen name="Printer" component={PrinterScreen} options={{ title: 'Imprimir' }} />
      <Stack.Screen name="ScanQR" component={ScanQrScreen} options={{ title: 'Escanear QR' }} />
      <Stack.Screen name="Templates" component={TemplatesScreen} options={(p) => ({ title: 'Plantillas', headerRight: () => abrirPapelera(p) })} />
      <Stack.Screen name="Trash" component={TrashScreen} options={{ title: 'Papelera' }} />
      <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Configuración' }} />
      <Stack.Screen name="HiddenInventory" component={HiddenInventoryScreen} options={({ navigation }) => ({
        title: 'Control interno',
        headerRight: () => (
          <TouchableOpacity
            onPress={() => navigation.navigate('InventoryHistory')}
            style={{ paddingHorizontal: 16 }}
            accessibilityLabel="Inventario guardado"
          >
            <Ionicons name="time-outline" size={23} color={colors.white} />
          </TouchableOpacity>
        ),
      })} />
      <Stack.Screen name="InventoryHistory" component={InventoryHistoryScreen} options={{ title: 'Inventario guardado' }} />
    </Stack.Navigator>
  );
}
