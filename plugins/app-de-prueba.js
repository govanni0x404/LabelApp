// La app de prueba (debug) se llama com.data.labelapp.dev: se instala al lado de la oficial sin chocar.
// Antes era un cambio a mano en android/ y se perdía al recrear esa carpeta.
const { withAppBuildGradle } = require('expo/config-plugins');

const ANCLA = /(buildTypes\s*\{\s*debug\s*\{\s*signingConfig signingConfigs\.debug\n)/;

module.exports = (config) => withAppBuildGradle(config, (c) => {
  const gradle = c.modResults.contents;
  if (gradle.includes('applicationIdSuffix ".dev"')) return c;
  if (!ANCLA.test(gradle)) throw new Error('app-de-prueba: cambió android/app/build.gradle, revisa el plugin.');
  c.modResults.contents = gradle.replace(ANCLA, '$1            applicationIdSuffix ".dev"\n');
  return c;
});
