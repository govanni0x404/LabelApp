# Comandos para correr LabelApp en tu computador

Este proyecto **no usa Docker**: la app necesita Bluetooth y se prueba en un teléfono Android.
Todos los comandos se escriben en la terminal, desde la carpeta del proyecto.

## 1. Entrar a la carpeta

```bash
cd /home/govanni/Escritorio/LabelApp
```

## 2. Instalar las librerías (la primera vez, o si cambia `package.json`)

```bash
npm ci
```

## 3. Decirle a la terminal dónde está Android (una vez por terminal)

```bash
export ANDROID_HOME=/home/govanni/Android/Sdk
export PATH="$PATH:$ANDROID_HOME/platform-tools"
```

## 4. Conectar el teléfono

1. En el teléfono activa *Opciones de desarrollador* → *Depuración USB*.
2. Conéctalo por USB y acepta el mensaje que aparece.
3. Comprueba que se ve (debe decir `device` al lado del número):

```bash
adb devices
```

## 5. Instalar y abrir la app en el teléfono

```bash
npx expo run:android --app-id com.data.labelapp.dev
```

Esta es la app **de prueba** (`com.data.labelapp.dev`): se instala al lado de la oficial y tiene sus propios
datos, así que no verás ahí las etiquetas de la app de Play Store.

La primera vez demora varios minutos. No sirve Expo Go, porque no trae Bluetooth.

## 6. Los días siguientes (la app ya está instalada)

```bash
npx expo start
```

Para **apagarlo**: `Ctrl + C` en esa terminal.

## 7. Revisar que el código no tenga errores

```bash
npm test
npm run lint
npx expo install --check
```

## 8. Si la compilación falla por algo raro

Vuelve a crear la carpeta `android/`:

```bash
npx expo prebuild --clean -p android
```

**Importante:** eso borra un ajuste hecho a mano. Abre `android/app/build.gradle`, busca `buildTypes` → `debug`
y agrega de nuevo esta línea (sin ella, la app de prueba choca con la oficial):

```
applicationIdSuffix ".dev"
```

Después:

```bash
npx expo run:android --app-id com.data.labelapp.dev
```

Si sigue fallando, reinstala las librerías:

```bash
rm -rf node_modules
npm ci
```

## 9. Generar la versión para Play Store

```bash
npx eas-cli build -p android --profile production
```

## 10. Cambiar la versión

Cambia el número en `app.json` (`version`) y en `package.json` (`version`). Se muestra abajo al centro en la app.
