/**
 * ALMA — Controlador del Playground en WebAssembly (playground.html).
 *
 * Usa window.motorAlma (motor/alma.wasm en un Web Worker):
 *  - Ejecutar con botón o Ctrl+Enter / Cmd+Enter
 *  - Detener terminando y recreando el worker
 *  - Errores con línea:columna, salto rápido y resaltado de línea en el editor
 */

(function () {
  'use strict';

  const EJEMPLOS = {
    hola: `// Primer programa en Alma
funcion principal()
    nombre = "Alma"
    imprimir("Hola,", nombre)
    imprimir("Sintaxis en español sobre el motor oficial en WebAssembly.")
fin`,

    memoria: `// 'estructura' se copia (valor); 'modelo' se comparte (referencia)

estructura Punto
    x: decimal
    y: decimal
fin

modelo Contador
    total: entero

    funcion incrementar()
        total = total + 1
    fin
fin

funcion principal()
    // 1. Estructura (por valor): modificar b no cambia a
    a = Punto(1.0, 2.0)
    b = a
    b.x = 99.0
    imprimir("a.x =", a.x)
    imprimir("b.x =", b.x)
    imprimir("a == b:", a == b)

    // 2. Modelo (por referencia): c y d apuntan a la misma instancia
    c = Contador(0)
    d = c
    d.incrementar()
    d.incrementar()
    imprimir("c.total =", c.total)
    imprimir("c == d:", c == d)
fin`,

    factorial: `// Funciones recursivas y tipado gradual
funcion factorial(n: entero) -> entero
    si n <= 1
        retornar 1
    sino
        retornar n * factorial(n - 1)
    fin
fin

funcion principal()
    para i en rango(7)
        imprimir("factorial(" + texto(i) + ") = " + texto(factorial(i)))
    fin
fin`,

    colecciones: `// Listas, diccionarios y comparación por valor
funcion principal()
    numeros = [10, 20, 30]
    agregar(numeros, 40)
    imprimir("Longitud:", longitud(numeros))

    suma = 0
    para n en numeros
        suma = suma + n
    fin
    imprimir("Suma total:", suma)
    imprimir("Igualdad de listas:", numeros == [10, 20, 30, 40])

    inventario = {"manzanas": 5, "peras": 3}
    inventario["uvas"] = 12

    si tiene(inventario, "uvas")
        imprimir("Uvas en stock:", inventario["uvas"])
    fin

    para fruta en inventario
        imprimir(fruta + ": " + texto(inventario[fruta]))
    fin
fin`,

    errores: `// Manejo de errores con intentar / capturar / lanzar
funcion dividir(a: entero, b: entero) -> entero
    si b == 0
        lanzar error("no se puede dividir entre cero")
    fin
    retornar a / b
fin

funcion principal()
    intentar
        imprimir("10 / 2 =", dividir(10, 2))
        imprimir("8 / 0 =", dividir(8, 0))
        imprimir("Esta línea no se ejecuta")
    capturar (e)
        imprimir("Error capturado: " + e.mensaje)
    fin
    imprimir("El programa continúa normalmente.")
fin`,

    stdlib: `// Módulos estándar disponibles en el navegador: matematicas, cadena y json
importar matematicas
importar cadena
importar json

funcion principal()
    imprimir("raiz(16) =", matematicas.raiz(16))
    imprimir("potencia(2, 10) =", matematicas.potencia(2, 10))
    imprimir("PI =", matematicas.PI)

    partes = cadena.dividir("  alma, web, wasm  ", ",")
    limpias = []
    para p en partes
        agregar(limpias, cadena.mayusculas(cadena.recortar(p)))
    fin
    imprimir("Unido:", cadena.unir(limpias, " - "))

    datos = {"lenguaje": "Alma", "estable": verdadero, "items": [1, 2, 3]}
    serializado = json.serializar(datos)
    imprimir("JSON:", serializado)
    leido = json.analizar(serializado)
    imprimir("Recuperado:", leido["lenguaje"])
fin`
  };

  const editor = document.getElementById('playgroundEditor');
  const gutter = document.getElementById('editorGutter');
  const errorHighlight = document.getElementById('editorErrorHighlight');
  const cursorPos = document.getElementById('editorCursorPos');
  const terminal = document.getElementById('playgroundTerminal');
  const statusEl = document.getElementById('playgroundStatus');
  const btnRun = document.getElementById('btnPlaygroundRun');
  const btnStop = document.getElementById('btnPlaygroundStop');
  const btnClear = document.getElementById('btnPlaygroundClear');
  const selectEjemplos = document.getElementById('playgroundExamples');
  const metaTime = document.getElementById('playgroundTime');
  const metaSteps = document.getElementById('playgroundSteps');

  if (!editor || !terminal || !btnRun || !btnStop) return;

  let lineaErrorActual = 0;
  let ejecutando = false;

  function escapar(texto) {
    return String(texto)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function establecerEstado(estado, etiqueta) {
    if (!statusEl) return;
    statusEl.dataset.estado = estado;
    statusEl.textContent = etiqueta;
  }

  function actualizarNumerosLinea() {
    if (!gutter) return;
    const total = Math.max(1, editor.value.split('\n').length);
    const fragmentos = [];
    for (let n = 1; n <= total; n++) {
      const clase = n === lineaErrorActual ? 'gutter-line gutter-line-error' : 'gutter-line';
      fragmentos.push(`<span class="${clase}">${n}</span>`);
    }
    gutter.innerHTML = fragmentos.join('');
    gutter.scrollTop = editor.scrollTop;
    posicionarResaltadoError();
  }

  function posicionarResaltadoError() {
    if (!errorHighlight) return;
    if (lineaErrorActual <= 0) {
      errorHighlight.hidden = true;
      return;
    }
    const estilos = window.getComputedStyle(editor);
    const altoLinea = parseFloat(estilos.lineHeight) || 23.76;
    const padSup = parseFloat(estilos.paddingTop) || 16;
    const top = padSup + (lineaErrorActual - 1) * altoLinea - editor.scrollTop;
    errorHighlight.style.top = `${top}px`;
    errorHighlight.style.height = `${altoLinea}px`;
    errorHighlight.hidden = false;
  }

  function marcarLineaError(linea) {
    lineaErrorActual = linea > 0 ? linea : 0;
    actualizarNumerosLinea();
  }

  function limpiarErrorEditor() {
    if (lineaErrorActual !== 0) {
      marcarLineaError(0);
    }
  }

  function irAPosicion(linea, columna) {
    const lineas = editor.value.split('\n');
    const fila = Math.max(1, Math.min(linea || 1, lineas.length));
    const col = Math.max(1, columna || 1);
    let indice = 0;
    for (let i = 0; i < fila - 1; i++) {
      indice += lineas[i].length + 1;
    }
    const offset = Math.min(indice + col - 1, indice + lineas[fila - 1].length);
    editor.focus();
    editor.setSelectionRange(offset, offset);

    const estilos = window.getComputedStyle(editor);
    const altoLinea = parseFloat(estilos.lineHeight) || 23.76;
    const objetivoScroll = Math.max(0, (fila - 4) * altoLinea);
    editor.scrollTop = objetivoScroll;
    if (gutter) gutter.scrollTop = editor.scrollTop;
    posicionarResaltadoError();
    actualizarCursor();
  }

  function actualizarCursor() {
    if (!cursorPos) return;
    const pos = editor.selectionStart || 0;
    const previo = editor.value.slice(0, pos);
    const lineas = previo.split('\n');
    const fila = lineas.length;
    const col = lineas[lineas.length - 1].length + 1;
    cursorPos.textContent = `Línea ${fila}, Col ${col}`;
  }

  function alternarBotones(activo) {
    ejecutando = activo;
    btnRun.disabled = activo;
    btnStop.disabled = !activo;
  }

  function mostrarResultado(res) {
    if (metaTime) metaTime.textContent = `${res.ms} ms`;
    if (metaSteps) metaSteps.textContent = `${Number(res.pasos || 0).toLocaleString('es-ES')} pasos`;

    if (res.detenido) {
      limpiarErrorEditor();
      establecerEstado('inactivo', 'Detenido');
      terminal.innerHTML = '<span class="terminal-placeholder">Ejecución detenida. El motor se reinició y está listo para volver a ejecutar.</span>';
      return;
    }

    const salidaLimpia = typeof res.salida === 'string' ? res.salida.replace(/\r?\n$/, '') : '';

    if (res.ok) {
      limpiarErrorEditor();
      establecerEstado('ok', 'Correcto');
      if (salidaLimpia.length > 0) {
        terminal.innerHTML = `<pre class="terminal-stdout">${escapar(salidaLimpia)}</pre>`;
      } else {
        terminal.innerHTML = '<span class="terminal-placeholder">(El programa finalizó sin imprimir salida)</span>';
      }
      return;
    }

    establecerEstado('error', res.limite ? 'Límite alcanzado' : 'Error');
    marcarLineaError(res.linea || 0);

    let html = '';
    if (salidaLimpia.length > 0) {
      html += `<span class="terminal-partial-label">Salida previa al error</span>`;
      html += `<pre class="terminal-stdout" style="margin-bottom: 0.9rem;">${escapar(salidaLimpia)}</pre>`;
    }

    const titulo = res.limite ? 'Límite de ejecución excedido' : 'Error de Alma';
    const botonUbicacion = res.linea > 0
      ? `<button type="button" class="terminal-error-loc" data-ir-linea="${res.linea}" data-ir-columna="${res.columna || 1}">Línea ${res.linea}:${res.columna || 1}</button>`
      : '';

    html += `<div class="terminal-error-box">` +
      `<div class="terminal-error-head"><span class="terminal-error-title">${titulo}</span>${botonUbicacion}</div>` +
      `<div class="terminal-error-msg">${escapar(res.error || 'Error desconocido')}</div>` +
      `</div>`;

    terminal.innerHTML = html;

    if (res.linea > 0) {
      const estilos = window.getComputedStyle(editor);
      const altoLinea = parseFloat(estilos.lineHeight) || 23.76;
      const topLinea = (res.linea - 1) * altoLinea;
      if (topLinea < editor.scrollTop || topLinea > editor.scrollTop + editor.clientHeight - altoLinea * 2) {
        editor.scrollTop = Math.max(0, topLinea - altoLinea * 3);
        if (gutter) gutter.scrollTop = editor.scrollTop;
        posicionarResaltadoError();
      }
    }
  }

  async function ejecutar() {
    if (ejecutando) return;
    if (!window.motorAlma) {
      establecerEstado('error', 'Motor no disponible');
      terminal.innerHTML = '<div class="terminal-error-box"><div class="terminal-error-msg">No se cargó js/motor-alma.js.</div></div>';
      return;
    }

    alternarBotones(true);
    limpiarErrorEditor();
    establecerEstado('ejecutando', 'Ejecutando...');
    terminal.innerHTML = '<span class="terminal-placeholder">Ejecutando en motor/alma.wasm (Web Worker)...</span>';

    const resultado = await window.motorAlma.ejecutar(editor.value);
    alternarBotones(false);
    mostrarResultado(resultado);
  }

  function detener() {
    if (!ejecutando || !window.motorAlma) return;
    window.motorAlma.detener();
  }

  function cargarEjemplo(clave) {
    if (!EJEMPLOS[clave]) return;
    editor.value = EJEMPLOS[clave];
    if (selectEjemplos) selectEjemplos.value = clave;
    limpiarErrorEditor();
    actualizarNumerosLinea();
    actualizarCursor();
  }

  // Enlaces y eventos
  btnRun.addEventListener('click', ejecutar);
  btnStop.addEventListener('click', detener);

  if (btnClear) {
    btnClear.addEventListener('click', () => {
      limpiarErrorEditor();
      establecerEstado('inactivo', 'Listo');
      terminal.innerHTML = '<span class="terminal-placeholder">Salida limpia. Pulsa "Ejecutar" o Ctrl+Enter para evaluar tu programa.</span>';
      if (metaTime) metaTime.textContent = '0 ms';
      if (metaSteps) metaSteps.textContent = '0 pasos';
    });
  }

  if (selectEjemplos) {
    selectEjemplos.addEventListener('change', (evento) => {
      cargarEjemplo(evento.target.value);
    });
  }

  editor.addEventListener('input', () => {
    limpiarErrorEditor();
    actualizarNumerosLinea();
    actualizarCursor();
  });

  editor.addEventListener('scroll', () => {
    if (gutter) gutter.scrollTop = editor.scrollTop;
    posicionarResaltadoError();
  });

  editor.addEventListener('keyup', actualizarCursor);
  editor.addEventListener('click', actualizarCursor);

  editor.addEventListener('keydown', (evento) => {
    if ((evento.ctrlKey || evento.metaKey) && evento.key === 'Enter') {
      evento.preventDefault();
      ejecutar();
      return;
    }

    if (evento.key === 'Tab') {
      evento.preventDefault();
      const ini = editor.selectionStart;
      const fin = editor.selectionEnd;
      editor.value = `${editor.value.slice(0, ini)}    ${editor.value.slice(fin)}`;
      editor.selectionStart = editor.selectionEnd = ini + 4;
      limpiarErrorEditor();
      actualizarNumerosLinea();
      actualizarCursor();
    }
  });

  terminal.addEventListener('click', (evento) => {
    const btn = evento.target.closest && evento.target.closest('[data-ir-linea]');
    if (!btn) return;
    const linea = Number(btn.getAttribute('data-ir-linea')) || 1;
    const col = Number(btn.getAttribute('data-ir-columna')) || 1;
    irAPosicion(linea, col);
  });

  // Cargar ejemplo inicial desde ?ejemplo=... si coincide
  const params = new URLSearchParams(window.location.search);
  const ejemploInicial = params.get('ejemplo');
  if (ejemploInicial && EJEMPLOS[ejemploInicial]) {
    cargarEjemplo(ejemploInicial);
  } else {
    cargarEjemplo('hola');
  }

  // Precargar motor/alma.wasm en segundo plano
  if (window.motorAlma) {
    window.motorAlma.precargar();
  }
})();
