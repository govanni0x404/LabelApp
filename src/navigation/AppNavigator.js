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
import { colors, headerOptions } from '../theme';

const Stack = createStackNavigator();

export default function AppNavigator() {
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
      <Stack.Screen name="History" component={HistoryScreen} options={{ title: 'Historial' }} />
      <Stack.Screen name="Printer" component={PrinterScreen} options={{ title: 'Imprimir' }} />
      <Stack.Screen name="ScanQR" component={ScanQrScreen} options={{ title: 'Escanear QR' }} />
      <Stack.Screen name="Templates" component={TemplatesScreen} options={{ title: 'Plantillas' }} />
      <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Configuración' }} />
      <Stack.Screen name="HiddenInventory" component={HiddenInventoryScreen} options={{ title: 'Control interno' }} />
    </Stack.Navigator>
  );
}
