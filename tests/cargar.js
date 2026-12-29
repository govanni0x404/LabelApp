// Carga archivos de src/ en Node, reemplazando lo que solo existe en el teléfono.
const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');

const UTILS = path.join(__dirname, '..', 'src', 'utils');

/** Devuelve una función cargar('archivo.js'). falsos: { 'nombre del import': módulo falso }. */
module.exports = function crearCargador(falsos = {}) {
  const cache = {};
  const cargarRuta = (ruta) => {
    if (cache[ruta]) return cache[ruta].exports;
    const mod = { exports: {} };
    cache[ruta] = mod;
    const { code } = babel.transformSync(fs.readFileSync(ruta, 'utf8'), {
      babelrc: false,
      configFile: false,
      plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
    });
    const requerir = (id) => {
      if (id in falsos) return falsos[id];
      return id.startsWith('.') ? cargarRuta(path.resolve(path.dirname(ruta), `${id}.js`)) : require(id);
    };
    new Function('module', 'exports', 'require', code)(mod, mod.exports, requerir);
    return mod.exports;
  };
  return (archivo) => cargarRuta(path.join(UTILS, archivo));
};
