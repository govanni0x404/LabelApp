# Label App

App móvil (Expo / React Native) para crear, guardar e imprimir etiquetas en impresoras térmicas Bluetooth (ESC/POS, papel de 58 u 80 mm). Cada etiqueta lleva un código QR para volver a abrirla desde la app.

## Funciones

- **Nueva etiqueta**: título, nombre, descripción, items, precio, cantidad y fechas (con cálculo automático del vencimiento).
- **Historial**: búsqueda, filtros "Vencidas" / "Por vencer", editar, duplicar, borrar e imprimir.
- **Papelera**: recupera etiquetas y plantillas borradas, o bórralas para siempre.
- **Respaldo** (en Configuración): guarda etiquetas, plantillas, inventario y configuración en un archivo, y cárgalo en otro teléfono.
- **Plantillas**: guarda un diseño y reutilízalo.
- **Escanear QR**: abre una etiqueta impresa.
- **Impresoras Bluetooth**: buscar, conectar, recordar la impresora e imprimir una página de prueba.
- **Aviso de vencimiento**: notificación a las 9:00 del día anterior. Al tocarla se abre la etiqueta.
- **Información nutricional** (se activa en Configuración): tabla chilena por 100 g/ml y por porción, sellos "ALTO EN" calculados con los límites del Minsal, ingredientes y alérgenos. Cada parte se puede apagar.
- **Licencia DataMaule**: el cliente ingresa con su ApiKey y se valida en la intranet (`api/Conexiones`, igual que Integracion_Maquinas_Pos). Sin internet funciona hasta 7 días desde la última validación.
- **Control interno** (oculto): toca 5 veces "¿Qué deseas hacer?" en el inicio para abrir las etiquetas de inventario 50x30. Se guardan solas al imprimir y quedan en el reloj de arriba.

## Estructura

```
App.js                  Punto de entrada (login + navegación)
src/
  config.js             Conexión a la intranet (URL, id_software, días sin conexión)
  navigation/           Rutas de la app
  screens/              Pantallas
  components/           Componentes reutilizables (versión, formulario y vista nutricional)
  utils/
    storage.js          Guardado local (AsyncStorage) + sync opcional con Supabase
    printer.js          Conexión Bluetooth y envío a la impresora
    escpos.js           Diseño de lo que se imprime (etiqueta, inventario, página de prueba)
    sellosRaster.js     Sellos ALTO EN dibujados como imagen
    texto.js            Búsqueda sin tildes y lista de items
    respaldo.js         Crear y leer el archivo de respaldo
    notifications.js    Avisos de vencimiento
    dates.js            Funciones de fechas
    intranet.js         Validación de la ApiKey con la intranet DataMaule
    nutrition.js        Tabla nutricional y sellos ALTO EN
    supabase.js         Cliente Supabase (opcional)
  theme.js              Colores y estilos compartidos
plugins/                Ajustes de Android que se aplican al generar la app
tests/                  Pruebas automáticas (npm test)
```

## Activar la validación con la intranet

1. Crea LabelApp como software en la intranet de DataMaule y anota su número (id_software).
2. Escríbelo en `src/config.js` → `INTRANET_ID_SOFTWARE`.
3. Crea en la intranet la conexión de cada cliente con su ApiKey.
4. Genera la app de nuevo.

Con `INTRANET_ID_SOFTWARE = 0` la validación está apagada y la app entra con el botón "Ingresar".

## Desarrollo

```bash
npm install
npm test                  # pruebas automáticas (sin teléfono)
npx expo run:android      # necesita build nativa (Bluetooth no funciona en Expo Go)
```

Build para Play Store:

```bash
eas build -p android --profile production
```

## Versión

La versión se muestra centrada abajo en el login, el inicio y la configuración. Se toma de `version` en `app.json` (cámbiala también en `package.json`).
