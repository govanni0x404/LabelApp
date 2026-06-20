import { createStackNavigator } from '@react-navigation/stack';
import { TouchableOpacity, Text } from 'react-native';
import HomeScreen      from '../screens/HomeScreen';
import LabelFormScreen from '../screens/LabelFormScreen';
import HistoryScreen   from '../screens/HistoryScreen';
import PrinterScreen   from '../screens/PrinterScreen';
import ScanQrScreen    from '../screens/ScanQrScreen';
import TemplatesScreen from '../screens/TemplatesScreen';
import SettingsScreen  from '../screens/SettingsScreen';
import HiddenInventoryScreen from '../screens/HiddenInventoryScreen';

const Stack = createStackNavigator();

export default function AppNavigator() {
  return (
    <Stack.Navigator initialRouteName="Home">
      <Stack.Screen name="Home"      component={HomeScreen}
        options={({ navigation }) => ({
          title: 'Inicio',
          headerLeft: () => null,
          headerRight: () => (
            <TouchableOpacity onPress={() => navigation.navigate('Settings')} style={{ paddingHorizontal: 14 }}>
              <Text style={{ fontSize: 20 }}>⚙️</Text>
            </TouchableOpacity>
          ),
        })} />
      <Stack.Screen name="LabelForm" component={LabelFormScreen}
        options={{ title: 'Nuevo Diseño' }} />
      <Stack.Screen name="History"   component={HistoryScreen}
        options={{ title: 'Historial' }} />
      <Stack.Screen name="Printer"   component={PrinterScreen}
        options={{ title: 'Impresoras Bluetooth' }} />
      <Stack.Screen name="ScanQR"    component={ScanQrScreen}
        options={{ title: 'Escanear QR' }} />
      <Stack.Screen name="Templates" component={TemplatesScreen}
        options={{ title: 'Plantillas' }} />
      <Stack.Screen name="Settings"  component={SettingsScreen}
        options={{ title: 'Configuración' }} />
      <Stack.Screen name="HiddenInventory" component={HiddenInventoryScreen}
        options={{ title: 'Control interno' }} />
    </Stack.Navigator>
  );
}
