# Label App

App móvil (Expo / React Native) para crear, guardar e imprimir etiquetas en impresoras térmicas Bluetooth (ESC/POS, papel de 58 u 80 mm). Cada etiqueta lleva un código QR para volver a abrirla desde la app.

## Funciones

- **Nueva etiqueta**: título, nombre, descripción, items, precio, cantidad y fechas (con cálculo automático del vencimiento).
- **Historial**: búsqueda, filtros "Vencidas" / "Por vencer", editar, duplicar, imprimir e impresión rápida.
- **Plantillas**: guarda un diseño y reutilízalo.
- **Escanear QR**: abre una etiqueta impresa.
- **Impresoras Bluetooth**: buscar, conectar y recordar la impresora.
- **Aviso de vencimiento**: notificación a las 9:00 del día anterior.
- **Control interno** (oculto): toca 5 veces "¿Qué deseas hacer?" en el inicio para abrir las etiquetas de inventario 50x30.

## Estructura

```
App.js                  Punto de entrada (login + navegación)
src/
  navigation/           Rutas de la app
  screens/              Pantallas
  components/           Componentes reutilizables (VersionLabel)
  utils/
    storage.js          Guardado local (AsyncStorage) + sync opcional con Supabase
    printer.js          Bluetooth y comandos ESC/POS
    notifications.js    Avisos de vencimiento
    dates.js            Funciones de fechas
    supabase.js         Cliente Supabase (opcional)
  theme.js              Colores y estilos compartidos
```

## Desarrollo

```bash
npm install
npx expo run:android      # necesita build nativa (Bluetooth no funciona en Expo Go)
```

Build para Play Store:

```bash
eas build -p android --profile production
```

## Versión

La versión se muestra centrada abajo en el login, el inicio y la configuración. Se toma de `version` en `app.json` (cámbiala también en `package.json`).
