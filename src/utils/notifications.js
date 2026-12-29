import { Platform } from 'react-native';
import { parseDateString } from './dates';

// expo-notifications no funciona en web: lo cargamos solo en Android/iOS.
const Notifications = Platform.OS === 'web' ? null : require('expo-notifications');

const CHANNEL_ID = 'vencimientos';

/**
 * Se llama una vez al abrir la app.
 * Antes la app programaba avisos pero NUNCA pedía permiso, así que en
 * Android 13+ los avisos de vencimiento no aparecían.
 */
export async function setupNotifications() {
  if (!Notifications) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Vencimientos',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      await Notifications.requestPermissionsAsync();
    }
  } catch {}
}

/** Programa un aviso a las 9:00 del día anterior al vencimiento. */
export async function scheduleExpiryNotification(label) {
  if (!Notifications) return null;
  try {
    const venc = parseDateString(label?.fechaVencimiento);
    if (!venc) return null;

    const when = new Date(venc);
    when.setDate(when.getDate() - 1);
    when.setHours(9, 0, 0, 0);
    if (when.getTime() <= Date.now()) return null;

    return await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Etiqueta por vencer',
        body: `${String(label?.titulo ?? 'Sin título')} - vence ${String(label?.fechaVencimiento ?? '')}`,
        data: { labelId: label?.id ?? null },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: when,
        channelId: CHANNEL_ID,
      },
    });
  } catch {
    return null;
  }
}

export async function cancelNotification(notificationId) {
  if (!Notifications || !notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {}
}

/**
 * Llama a abrir(labelId) cuando el usuario toca un aviso, también si la app estaba cerrada.
 * Devuelve la función para dejar de escuchar.
 */
export function escucharAvisos(abrir) {
  if (!Notifications) return () => {};
  const atender = (respuesta) => {
    const id = respuesta?.notification?.request?.content?.data?.labelId;
    // Se marca como atendido para que no se abra otra vez
    try {
      Notifications.clearLastNotificationResponse();
    } catch {}
    if (id) abrir(String(id));
  };
  try {
    const pendiente = Notifications.getLastNotificationResponse();
    if (pendiente) atender(pendiente);
    const sub = Notifications.addNotificationResponseReceivedListener(atender);
    return () => sub.remove();
  } catch {
    return () => {};
  }
}
