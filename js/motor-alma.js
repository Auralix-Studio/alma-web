/**
 * ALMA — Cliente del motor WebAssembly en un Web Worker.
 *
 * API principal:
 *   motorAlma.ejecutar(codigo, opciones?)
 *     -> Promise<{ ok, salida, error, linea, columna, limite, pasos, ms }>
 *   motorAlma.detener()
 *     -> Termina inmediatamente el worker en ejecución y crea uno nuevo listo.
 */

(function (global) {
  'use strict';

  const scriptActual = typeof document !== 'undefined' ? document.currentScript : null;
  const baseScript = scriptActual && scriptActual.src
    ? scriptActual.src
    : (typeof window !== 'undefined' && window.location
      ? new URL('js/motor-alma.js', window.location.href).href
      : '');

  const WORKER_URL_DEFECTO = baseScript
    ? new URL('motor-worker.js', baseScript).href
    : 'js/motor-worker.js';

  const WASM_URL_DEFECTO = baseScript
    ? new URL('../motor/alma.wasm', baseScript).href
    : 'motor/alma.wasm';

  class MotorAlma {
    constructor(opciones = {}) {
      this.workerUrl = opciones.workerUrl || WORKER_URL_DEFECTO;
      this.wasmUrl = opciones.wasmUrl || WASM_URL_DEFECTO;
      this.worker = null;
      this.secuencia = 0;
      this.pendientes = new Map();
    }

    get ocupado() {
      return this.pendientes.size > 0;
    }

    _crearWorker(precargar = false) {
      if (typeof Worker === 'undefined') {
        throw new Error('Este navegador no admite Web Workers para ejecutar Alma.');
      }

      const worker = new Worker(this.workerUrl);

      worker.addEventListener('message', (evento) => {
        const datos = evento.data || {};
        const entrada = this.pendientes.get(datos.id);
        if (!entrada) return;
        this.pendientes.delete(datos.id);
        if (datos.tipo === 'resultado') {
          entrada.resolve(datos.resultado);
        } else {
          entrada.resolve(datos);
        }
      });

      worker.addEventListener('error', (evento) => {
        const mensaje = evento && evento.message
          ? `Fallo interno del motor WebAssembly: ${evento.message}`
          : 'Fallo interno al inicializar el motor WebAssembly.';
        this._vaciarPendientes({
          ok: false,
          salida: '',
          error: mensaje,
          linea: 0,
          columna: 0,
          limite: false,
          pasos: 0,
          ms: 0
        });
        try { worker.terminate(); } catch (_) {}
        if (this.worker === worker) {
          this.worker = null;
        }
      });

      this.worker = worker;

      if (precargar) {
        const id = ++this.secuencia;
        worker.postMessage({ id, tipo: 'precargar', wasmUrl: this.wasmUrl });
      }

      return worker;
    }

    _asegurarWorker() {
      if (!this.worker) {
        return this._crearWorker(false);
      }
      return this.worker;
    }

    _vaciarPendientes(resultado) {
      for (const [, entrada] of this.pendientes) {
        entrada.resolve(resultado);
      }
      this.pendientes.clear();
    }

    precargar() {
      try {
        const worker = this._asegurarWorker();
        const id = ++this.secuencia;
        return new Promise((resolve) => {
          this.pendientes.set(id, { resolve });
          worker.postMessage({ id, tipo: 'precargar', wasmUrl: this.wasmUrl });
        });
      } catch (err) {
        return Promise.resolve({ tipo: 'error_precarga', error: err.message || String(err) });
      }
    }

    ejecutar(codigo, opciones = {}) {
      let worker;
      try {
        worker = this._asegurarWorker();
      } catch (err) {
        return Promise.resolve({
          ok: false,
          salida: '',
          error: err.message || String(err),
          linea: 0,
          columna: 0,
          limite: false,
          pasos: 0,
          ms: 0
        });
      }

      const id = ++this.secuencia;
      const limitePasos = Number.isFinite(opciones.limitePasos) ? opciones.limitePasos : 0;
      const limiteMemoria = Number.isFinite(opciones.limiteMemoria) ? opciones.limiteMemoria : 0;

      return new Promise((resolve) => {
        this.pendientes.set(id, { resolve });
        worker.postMessage({
          id,
          tipo: 'ejecutar',
          codigo: String(codigo ?? ''),
          limitePasos,
          limiteMemoria,
          wasmUrl: this.wasmUrl
        });
      });
    }

    detener() {
      if (this.worker) {
        try { this.worker.terminate(); } catch (_) {}
        this.worker = null;
      }

      this._vaciarPendientes({
        ok: false,
        salida: '',
        error: 'Ejecución detenida por el usuario.',
        linea: 0,
        columna: 0,
        limite: false,
        pasos: 0,
        ms: 0,
        detenido: true
      });

      try {
        this._crearWorker(true);
      } catch (_) {
        // Si falla la recreación inmediata, se intentará en la próxima ejecución.
      }
    }
  }

  const instancia = new MotorAlma();
  global.MotorAlma = MotorAlma;
  global.motorAlma = instancia;
  global.ejecutarAlma = (codigo, opciones) => instancia.ejecutar(codigo, opciones);
})(typeof window !== 'undefined' ? window : globalThis);
