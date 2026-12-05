/**
 * ALMA — Web Worker del motor oficial (motor/alma.wasm).
 *
 * Carga motor/alma.wasm mediante WebAssembly.instantiateStreaming (con fallback
 * a arrayBuffer) y ejecuta programas en un hilo aislado para no bloquear la UI.
 *
 * ABI C exportado por motor/alma.wasm:
 *   - memory
 *   - alma_reservar(len: u32) -> ptr
 *   - alma_liberar(ptr: u32, len: u32)
 *   - alma_ejecutar(fuente_ptr, fuente_len, limite_pasos, limite_memoria, largo_salida_ptr) -> ptr
 */

'use strict';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

let instanciaPromesa = null;

async function cargarInstancia(wasmUrl) {
  const url = wasmUrl || new URL('../motor/alma.wasm', self.location.href).href;
  const respuesta = await fetch(url);
  if (!respuesta.ok) {
    throw new Error(`No se pudo cargar motor/alma.wasm (HTTP ${respuesta.status}).`);
  }

  if (typeof WebAssembly.instantiateStreaming === 'function') {
    try {
      const { instance } = await WebAssembly.instantiateStreaming(respuesta.clone(), {});
      return instance;
    } catch (_) {
      // Fallback cuando el servidor no responde con Content-Type: application/wasm
    }
  }

  const bytes = await respuesta.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return instance;
}

function obtenerInstancia(wasmUrl) {
  if (!instanciaPromesa) {
    instanciaPromesa = cargarInstancia(wasmUrl).catch((err) => {
      instanciaPromesa = null;
      throw err;
    });
  }
  return instanciaPromesa;
}

function ejecutarCodigo(instance, codigo, limitePasos, limiteMemoria) {
  const { memory, alma_reservar, alma_liberar, alma_ejecutar } = instance.exports;
  const bytesFuente = encoder.encode(String(codigo ?? ''));
  const fuenteLen = bytesFuente.length;
  // Reservar al menos 1 byte garantiza un puntero no nulo incluso con código vacío.
  const fuenteAllocLen = Math.max(1, fuenteLen);

  let fuentePtr = 0;
  let largoPtr = 0;
  let salidaPtr = 0;
  let salidaLen = 0;

  const inicio = performance.now();
  try {
    largoPtr = alma_reservar(4) >>> 0;
    if (largoPtr === 0) {
      throw new Error('No se pudo reservar memoria en el motor para el largo de salida.');
    }
    new DataView(memory.buffer).setUint32(largoPtr, 0, true);

    fuentePtr = alma_reservar(fuenteAllocLen) >>> 0;
    if (fuentePtr === 0) {
      throw new Error('No se pudo reservar memoria en el motor para el código fuente.');
    }
    if (fuenteLen > 0) {
      new Uint8Array(memory.buffer, fuentePtr, fuenteLen).set(bytesFuente);
    }

    salidaPtr = alma_ejecutar(
      fuentePtr,
      fuenteLen,
      (limitePasos || 0) >>> 0,
      (limiteMemoria || 0) >>> 0,
      largoPtr
    ) >>> 0;

    const ms = Number((performance.now() - inicio).toFixed(2));

    if (salidaPtr === 0) {
      throw new Error('El motor no pudo producir una salida válida.');
    }

    salidaLen = new DataView(memory.buffer).getUint32(largoPtr, true);
    const jsonBytes = new Uint8Array(memory.buffer, salidaPtr, salidaLen);
    const datos = JSON.parse(decoder.decode(jsonBytes));

    return {
      ok: Boolean(datos.ok),
      salida: typeof datos.salida === 'string' ? datos.salida : '',
      error: datos.error ?? null,
      linea: Number.isFinite(datos.linea) ? datos.linea : 0,
      columna: Number.isFinite(datos.columna) ? datos.columna : 0,
      limite: Boolean(datos.limite),
      pasos: Number.isFinite(datos.pasos) ? datos.pasos : 0,
      ms
    };
  } finally {
    if (salidaPtr !== 0 && salidaLen > 0) {
      try { alma_liberar(salidaPtr, salidaLen); } catch (_) {}
    }
    if (largoPtr !== 0) {
      try { alma_liberar(largoPtr, 4); } catch (_) {}
    }
    if (fuentePtr !== 0) {
      try { alma_liberar(fuentePtr, fuenteAllocLen); } catch (_) {}
    }
  }
}

self.addEventListener('message', async (evento) => {
  const { id, tipo, codigo, limitePasos, limiteMemoria, wasmUrl } = evento.data || {};

  if (tipo === 'precargar') {
    try {
      await obtenerInstancia(wasmUrl);
      self.postMessage({ id, tipo: 'listo' });
    } catch (err) {
      self.postMessage({ id, tipo: 'error_precarga', error: err.message || String(err) });
    }
    return;
  }

  if (tipo === 'ejecutar') {
    try {
      const instance = await obtenerInstancia(wasmUrl);
      const resultado = ejecutarCodigo(instance, codigo, limitePasos, limiteMemoria);
      self.postMessage({ id, tipo: 'resultado', resultado });
    } catch (err) {
      self.postMessage({
        id,
        tipo: 'resultado',
        resultado: {
          ok: false,
          salida: '',
          error: err.message || String(err),
          linea: 0,
          columna: 0,
          limite: false,
          pasos: 0,
          ms: 0
        }
      });
    }
  }
});
