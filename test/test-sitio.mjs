/**
 * ALMA — Suite de Pruebas Automatizadas de Integración Continua (CI)
 *
 * Verifica la integridad del sitio multipágina, metadatos SEO, enlaces y rutas
 * relativas, accesibilidad básica, ausencia de emojis, ausencia de referencias
 * al antiguo interprete-alma.js, y pruebas funcionales sobre motor/alma.wasm.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITIO_DIR = path.resolve(__dirname, '..');

const BASE_CANONICAL = 'https://auralix-studio.github.io/alma-web/';
const OG_IMAGE_ESPERADA = `${BASE_CANONICAL}assets/marca/alma-logo.svg`;

const PAGINAS = [
  { archivo: 'index.html', canonical: BASE_CANONICAL },
  { archivo: 'instalar.html', canonical: `${BASE_CANONICAL}instalar.html` },
  { archivo: 'playground.html', canonical: `${BASE_CANONICAL}playground.html` },
  { archivo: 'docs.html', canonical: `${BASE_CANONICAL}docs.html` },
  { archivo: 'como-funciona.html', canonical: `${BASE_CANONICAL}como-funciona.html` },
  { archivo: 'laboratorio.html', canonical: `${BASE_CANONICAL}laboratorio.html` }
];

const SCRIPTS_ACTIVOS = [
  'js/motor-alma.js',
  'js/motor-worker.js',
  'js/playground.js',
  'js/instalar.js',
  'js/laboratorio.js',
  'js/juegos.js',
  'js/resaltado.js',
  'js/docs.js',
  'js/cadena-datos.js',
  'js/cadena.js',
  'js/movimiento.js',
  'js/app.js'
];

const ESTILOS_ACTIVOS = [
  'css/styles.css',
  'css/movimiento.css'
];

// -----------------------------------------------------------------------------
// Helper para ejecutar código Alma sobre el binario oficial motor/alma.wasm
// -----------------------------------------------------------------------------
async function cargarMotorWasm() {
  const bytes = fs.readFileSync(path.join(SITIO_DIR, 'motor', 'alma.wasm'));
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return instance;
}

function ejecutarEnWasm(instance, codigo, limitePasos = 0, limiteMemoria = 0) {
  const { memory, alma_reservar, alma_liberar, alma_ejecutar } = instance.exports;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8');
  const bytesFuente = encoder.encode(codigo);
  const fuenteLen = bytesFuente.length;
  const fuenteAlloc = Math.max(1, fuenteLen);

  let fuentePtr = 0;
  let largoPtr = 0;
  let salidaPtr = 0;
  let salidaLen = 0;

  try {
    largoPtr = alma_reservar(4) >>> 0;
    assert.ok(largoPtr !== 0, 'alma_reservar devolvió 0 para el largo');
    new DataView(memory.buffer).setUint32(largoPtr, 0, true);

    fuentePtr = alma_reservar(fuenteAlloc) >>> 0;
    assert.ok(fuentePtr !== 0, 'alma_reservar devolvió 0 para la fuente');
    if (fuenteLen > 0) {
      new Uint8Array(memory.buffer, fuentePtr, fuenteLen).set(bytesFuente);
    }

    salidaPtr = alma_ejecutar(
      fuentePtr,
      fuenteLen,
      limitePasos >>> 0,
      limiteMemoria >>> 0,
      largoPtr
    ) >>> 0;
    assert.ok(salidaPtr !== 0, 'alma_ejecutar devolvió puntero nulo');

    salidaLen = new DataView(memory.buffer).getUint32(largoPtr, true);
    const textoJson = decoder.decode(new Uint8Array(memory.buffer, salidaPtr, salidaLen));
    return JSON.parse(textoJson);
  } finally {
    if (salidaPtr !== 0 && salidaLen > 0) alma_liberar(salidaPtr, salidaLen);
    if (largoPtr !== 0) alma_liberar(largoPtr, 4);
    if (fuentePtr !== 0) alma_liberar(fuentePtr, fuenteAlloc);
  }
}

// -----------------------------------------------------------------------------
// 1. Integridad de Archivos y Assets
// -----------------------------------------------------------------------------
test('CI: Integridad estructural de archivos requeridos', () => {
  const archivosRequeridos = [
    ...PAGINAS.map((p) => p.archivo),
    'sitemap.xml',
    'robots.txt',
    'motor/alma.wasm',
    ...ESTILOS_ACTIVOS,
    ...SCRIPTS_ACTIVOS,
    'herramientas/generar-cadena.mjs',
    'assets/marca/alma-logo.svg',
    'assets/marca/alma-logo-oscuro.svg',
    'assets/marca/alma-icono-app.svg'
  ];

  for (const rel of archivosRequeridos) {
    const full = path.join(SITIO_DIR, rel);
    assert.ok(fs.existsSync(full), `Falta el archivo esencial: ${rel}`);
  }
});

// -----------------------------------------------------------------------------
// 2. Verificación de Páginas HTML: <main> único, SEO, enlaces y rutas relativas
// -----------------------------------------------------------------------------
test('CI: Cada página HTML tiene estructura, metadatos, accesibilidad y referencias válidas', () => {
  const htmlPorPagina = new Map(
    PAGINAS.map((p) => [p.archivo, fs.readFileSync(path.join(SITIO_DIR, p.archivo), 'utf8')])
  );

  for (const { archivo, canonical } of PAGINAS) {
    const html = htmlPorPagina.get(archivo);

    // Un único <main>
    assert.strictEqual((html.match(/<main\b/g) || []).length, 1, `${archivo} debe tener un único <main>`);
    assert.strictEqual((html.match(/<\/main>/g) || []).length, 1, `${archivo} debe cerrar exactamente un </main>`);

    // Metadatos SEO y Open Graph
    assert.match(html, /<title>[^<]+<\/title>/, `${archivo} debe tener <title>`);
    assert.match(html, /<meta\s+name="description"\s+content="[^"]+">/, `${archivo} debe tener meta description`);
    assert.match(html, /<meta\s+property="og:title"\s+content="[^"]+">/, `${archivo} debe tener og:title`);
    assert.match(html, /<meta\s+property="og:description"\s+content="[^"]+">/, `${archivo} debe tener og:description`);
    assert.ok(
      html.includes(`<meta property="og:image" content="${OG_IMAGE_ESPERADA}">`),
      `${archivo} debe declarar og:image apuntando a assets/marca/alma-logo.svg`
    );
    assert.ok(
      html.includes(`<link rel="canonical" href="${canonical}">`),
      `${archivo} debe declarar canonical=${canonical}`
    );

    // Skip link e imágenes con alt
    assert.ok(html.includes('href="#contenido-principal"'), `${archivo} debe incluir skip link`);
    assert.ok(html.includes('id="contenido-principal"'), `${archivo} debe tener id="contenido-principal"`);

    for (const [etiquetaImg] of html.matchAll(/<img\b[^>]*>/g)) {
      assert.match(etiquetaImg, /\balt="[^"]*"/, `Imagen sin atributo alt en ${archivo}: ${etiquetaImg}`);
    }

    // Scripts con defer y rutas relativas válidas
    for (const [etiqueta, src] of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)) {
      assert.match(etiqueta, /\bdefer\b/, `Script sin defer en ${archivo}: ${src}`);
      if (!src.startsWith('http://') && !src.startsWith('https://')) {
        assert.ok(!src.startsWith('/'), `Ruta absoluta no permitida en ${archivo}: ${src}`);
        assert.ok(fs.existsSync(path.join(SITIO_DIR, src)), `Script referenciado no encontrado en ${archivo}: ${src}`);
      }
    }

    // Enlaces <link href="...">
    for (const [, href] of html.matchAll(/<link\b[^>]*\bhref="([^"]+)"[^>]*>/g)) {
      if (!href.startsWith('http://') && !href.startsWith('https://')) {
        assert.ok(!href.startsWith('/'), `Ruta absoluta en <link> de ${archivo}: ${href}`);
        assert.ok(fs.existsSync(path.join(SITIO_DIR, href)), `Recurso <link> no encontrado en ${archivo}: ${href}`);
      }
    }

    // Imágenes <img src="...">
    for (const [, src] of html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"[^>]*>/g)) {
      if (!src.startsWith('http://') && !src.startsWith('https://') && !src.startsWith('data:')) {
        assert.ok(!src.startsWith('/'), `Ruta absoluta en <img> de ${archivo}: ${src}`);
        assert.ok(fs.existsSync(path.join(SITIO_DIR, src)), `Imagen no encontrada en ${archivo}: ${src}`);
      }
    }

    // Enlaces <a href="..."> locales y anclas
    for (const [, href] of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>/g)) {
      if (href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:')) continue;
      assert.ok(!href.startsWith('/'), `Enlace con ruta absoluta no permitida en ${archivo}: ${href}`);

      const [sinHash, ancla] = href.split('#');
      const [ruta] = sinHash.split('?');

      if (ruta) {
        assert.ok(fs.existsSync(path.join(SITIO_DIR, ruta)), `Destino de enlace no encontrado en ${archivo}: ${href}`);
      }

      if (ancla) {
        const archivoDestino = ruta || archivo;
        const htmlDestino = htmlPorPagina.get(archivoDestino);
        if (htmlDestino) {
          assert.ok(
            htmlDestino.includes(`id="${ancla}"`),
            `Ancla #${ancla} enlazada desde ${archivo} no existe en ${archivoDestino}`
          );
        }
      }
    }
  }
});

// -----------------------------------------------------------------------------
// 3. Reglas de la Arquitectura Multipágina y SEO
// -----------------------------------------------------------------------------
test('CI: Arquitectura multipágina, portada ligera, navegación y SEO', () => {
  const indexHtml = fs.readFileSync(path.join(SITIO_DIR, 'index.html'), 'utf8');
  assert.doesNotMatch(indexHtml, /gsap|movimiento\.js|movimiento\.css|juegos\.js|<canvas|id="intro"/,
    'index.html debe ser una portada ligera sin intro, canvas, XP ni GSAP');
  assert.ok(indexHtml.includes('href="instalar.html"'), 'index.html debe enlazar a instalar.html');
  assert.ok(indexHtml.includes('href="playground.html"'), 'index.html debe enlazar a playground.html');

  const instalarHtml = fs.readFileSync(path.join(SITIO_DIR, 'instalar.html'), 'utf8');
  assert.ok(
    instalarHtml.includes('irm https://raw.githubusercontent.com/Auralix-Studio/alma/main/distribucion/instalar.ps1 | iex'),
    'instalar.html debe conservar el comando de PowerShell'
  );
  assert.ok(
    instalarHtml.includes('https://github.com/Auralix-Studio/alma/releases'),
    'instalar.html debe enlazar a GitHub Releases'
  );

  const playgroundHtml = fs.readFileSync(path.join(SITIO_DIR, 'playground.html'), 'utf8');
  assert.ok(playgroundHtml.includes('src="js/motor-alma.js"'), 'playground.html debe cargar js/motor-alma.js');
  assert.ok(playgroundHtml.includes('id="btnPlaygroundRun"'), 'playground.html debe incluir botón Ejecutar');
  assert.ok(playgroundHtml.includes('id="btnPlaygroundStop"'), 'playground.html debe incluir botón Detener');

  const docsHtml = fs.readFileSync(path.join(SITIO_DIR, 'docs.html'), 'utf8');
  const seccionesDocs = [
    'intro', 'instalacion', 'primer-programa', 'ebnf', 'tipos', 'control',
    'funciones', 'colecciones', 'objetos', 'metodos', 'errores', 'concurrencia',
    'modulos', 'stdlib', 'compilador', 'ir-pe', 'diagnosticos'
  ];
  for (const id of seccionesDocs) {
    assert.ok(docsHtml.includes(`id="${id}"`), `Falta la sección #${id} en docs.html`);
  }
  assert.ok(docsHtml.includes('href="laboratorio.html"'), 'docs.html debe enlazar a laboratorio.html');

  // El laboratorio debe ir en el pie y no en la navegación principal
  for (const { archivo } of PAGINAS) {
    const html = fs.readFileSync(path.join(SITIO_DIR, archivo), 'utf8');
    const navMatch = html.match(/<nav class="nav-main"[\s\S]*?<\/nav>/);
    assert.ok(navMatch, `Falta nav-main en ${archivo}`);
    assert.ok(!navMatch[0].includes('laboratorio.html'), `laboratorio.html no debe figurar en la nav principal de ${archivo}`);

    const footerMatch = html.match(/<footer class="footer"[\s\S]*?<\/footer>/);
    assert.ok(footerMatch, `Falta footer en ${archivo}`);
    assert.ok(footerMatch[0].includes('laboratorio.html'), `laboratorio.html debe estar enlazado desde el footer de ${archivo}`);
  }

  // sitemap.xml y robots.txt
  const sitemap = fs.readFileSync(path.join(SITIO_DIR, 'sitemap.xml'), 'utf8');
  for (const { canonical } of PAGINAS) {
    assert.ok(sitemap.includes(`<loc>${canonical}</loc>`), `Falta ${canonical} en sitemap.xml`);
  }
  const robots = fs.readFileSync(path.join(SITIO_DIR, 'robots.txt'), 'utf8');
  assert.ok(robots.includes(`Sitemap: ${BASE_CANONICAL}sitemap.xml`), 'robots.txt debe apuntar al sitemap');
});

// -----------------------------------------------------------------------------
// 4. Ningún archivo del sitio referencia al antiguo interprete-alma.js
// -----------------------------------------------------------------------------
test('CI: Ningún archivo del sitio referencia interprete-alma.js', () => {
  const archivosRevisar = [
    ...PAGINAS.map((p) => p.archivo),
    ...ESTILOS_ACTIVOS,
    ...SCRIPTS_ACTIVOS,
    'sitemap.xml',
    'robots.txt'
  ];

  for (const rel of archivosRevisar) {
    const contenido = fs.readFileSync(path.join(SITIO_DIR, rel), 'utf8');
    assert.doesNotMatch(
      contenido,
      /interprete-alma\.js|\bInterpreteAlma\b/,
      `Referencia obsoleta al intérprete JS encontrada en ${rel}`
    );
  }
});

// -----------------------------------------------------------------------------
// 5. Regla Estricta: Cero Emojis en Código Fuente Web
// -----------------------------------------------------------------------------
test('CI: Regla de diseño técnico: ausencia total de emojis', () => {
  const emojiRegex = /[\uD83C-\uDBFF\uDC00-\uDFFF\u2600-\u27BF]/;
  const archivosTexto = [
    ...PAGINAS.map((p) => p.archivo),
    ...ESTILOS_ACTIVOS,
    ...SCRIPTS_ACTIVOS,
    'sitemap.xml',
    'robots.txt',
    'herramientas/generar-cadena.mjs'
  ];

  for (const rel of archivosTexto) {
    const full = path.join(SITIO_DIR, rel);
    const contenido = fs.readFileSync(full, 'utf8');
    const match = contenido.match(emojiRegex);
    assert.strictEqual(
      match,
      null,
      `Violación de diseño: Se encontró un emoji en ${rel} (${match?.[0]})`
    );
  }
});

// -----------------------------------------------------------------------------
// 6. Validez sintáctica de todos los scripts del sitio
// -----------------------------------------------------------------------------
test('CI: Sintaxis JavaScript válida en todos los módulos del sitio', () => {
  for (const rel of SCRIPTS_ACTIVOS) {
    const codigo = fs.readFileSync(path.join(SITIO_DIR, rel), 'utf8');
    assert.doesNotThrow(() => new Function(codigo), `Error de sintaxis JS en ${rel}`);
  }
});

// -----------------------------------------------------------------------------
// 7. Motor Real WebAssembly (motor/alma.wasm)
// -----------------------------------------------------------------------------
test('CI: Motor oficial WebAssembly (motor/alma.wasm)', async (t) => {
  const instance = await cargarMotorWasm();
  const { memory, alma_reservar, alma_liberar, alma_ejecutar } = instance.exports;

  assert.ok(memory instanceof WebAssembly.Memory, 'Debe exportar memory');
  assert.strictEqual(typeof alma_reservar, 'function', 'Debe exportar alma_reservar');
  assert.strictEqual(typeof alma_liberar, 'function', 'Debe exportar alma_liberar');
  assert.strictEqual(typeof alma_ejecutar, 'function', 'Debe exportar alma_ejecutar');

  await t.test('Hola Mundo e impresión', () => {
    const res = ejecutarEnWasm(instance, 'funcion principal()\n    imprimir("Hola Alma")\nfin\n');
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.salida.trim(), 'Hola Alma');
    assert.ok(res.pasos > 0);
  });

  await t.test('Semántica de memoria: estructura (valor) vs modelo (referencia)', () => {
    const codigo = `estructura Vector
    x: entero
fin

modelo Contador
    total: entero
fin

funcion principal()
    v1 = Vector(10)
    v2 = v1
    v2.x = 99
    imprimir(v1.x)

    c1 = Contador(10)
    c2 = c1
    c2.total = 99
    imprimir(c1.total)
fin
`;
    const res = ejecutarEnWasm(instance, codigo);
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.salida.trim(), '10\n99');
  });

  await t.test('Recursión: Factorial', () => {
    const codigo = `funcion factorial(n: entero) -> entero
    si n <= 1
        retornar 1
    sino
        retornar n * factorial(n - 1)
    fin
fin

funcion principal()
    imprimir(factorial(5))
fin
`;
    const res = ejecutarEnWasm(instance, codigo);
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.salida.trim(), '120');
  });

  await t.test('Colecciones, igualdad por valor y decimales (.0)', () => {
    const codigo = `importar matematicas

funcion principal()
    l = [10, 20]
    agregar(l, 30)
    imprimir(longitud(l))
    imprimir(l == [10, 20, 30])

    d = {"modulo": "alma"}
    imprimir(tiene(d, "modulo"))
    imprimir(matematicas.raiz(16))
fin
`;
    const res = ejecutarEnWasm(instance, codigo);
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.salida.trim(), '3\nverdadero\nverdadero\n4.0');
  });

  await t.test('Manejo de errores: intentar / capturar / lanzar', () => {
    const codigo = `funcion principal()
    intentar
        lanzar error("Fallo crítico simulado")
    capturar (e)
        imprimir(e.mensaje)
    fin
fin
`;
    const res = ejecutarEnWasm(instance, codigo);
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.salida.trim(), 'Fallo crítico simulado');
  });

  await t.test('Constantes fijo rechazan reasignación', () => {
    const codigo = `funcion principal()
    fijo MAX = 100
    MAX = 200
fin
`;
    const res = ejecutarEnWasm(instance, codigo);
    assert.strictEqual(res.ok, false);
    assert.ok(typeof res.error === 'string' && res.error.length > 0);
  });

  await t.test('Módulo sistema no está disponible en entorno WASM', () => {
    const codigo = `importar sistema
funcion principal()
    imprimir("hola")
fin
`;
    const res = ejecutarEnWasm(instance, codigo);
    assert.strictEqual(res.ok, false);
    assert.match(res.error, /no está disponible en este entorno/i);
  });

  await t.test('Presupuesto de pasos detiene bucles infinitos', () => {
    const codigo = `funcion principal()
    mientras verdadero
        x = 1
    fin
fin
`;
    const res = ejecutarEnWasm(instance, codigo, 500, 0);
    assert.strictEqual(res.ok, false);
    assert.strictEqual(res.limite, true);
  });
});

// -----------------------------------------------------------------------------
// 8. Verificación de Módulos de Laboratorio y Juegos
// -----------------------------------------------------------------------------
test('CI: Validación de Instanciación de Juegos del Laboratorio y retos en WASM', async () => {
  const juegosPath = path.join(SITIO_DIR, 'js', 'juegos.js');
  const juegosCode = fs.readFileSync(juegosPath, 'utf8');

  global.window = {};
  global.localStorage = {
    getItem: () => null,
    setItem: () => {}
  };

  const evalFn = new Function('window', 'localStorage', juegosCode);
  evalFn(global.window, global.localStorage);

  assert.ok(global.window.juegoMemoria, 'juegoMemoria debe existir');
  assert.ok(global.window.juegoCazaBugs, 'juegoCazaBugs debe existir');
  assert.ok(global.window.juegoLaberinto, 'juegoLaberinto debe existir');
  assert.ok(global.window.juegoTDD, 'juegoTDD debe existir');
  assert.ok(global.window.juegoCPU, 'juegoCPU debe existir');

  assert.strictEqual(global.window.juegoCazaBugs.niveles.length, 5, 'Deben existir 5 casos de depuración');
  assert.strictEqual(global.window.juegoTDD.desafios.length, 3, 'Deben existir 3 retos TDD');
  assert.strictEqual(global.window.juegoCPU.casos.length, 2, 'Deben existir 2 simulaciones x86_64');

  // Validar que las soluciones base de TDD y el preludio del Laberinto corren en motor/alma.wasm
  const instance = await cargarMotorWasm();

  for (const desafio of global.window.juegoTDD.desafios) {
    for (const caso of desafio.tests) {
      const probe = `${desafio.codigoInicial}\n\nfuncion principal()\n    imprimir(${caso.expr})\nfin\n`;
      const res = ejecutarEnWasm(instance, probe, 200000, 0);
      assert.strictEqual(res.ok, true, `TDD ${desafio.id} falló en ${caso.expr}: ${res.error}`);
      const esp = String(caso.esperado === true ? 'verdadero' : (caso.esperado === false ? 'falso' : caso.esperado));
      assert.strictEqual(res.salida.trim(), esp, `Salida inesperada en TDD ${desafio.id} (${caso.expr})`);
    }
  }

  const codigoLaberinto = `${global.window.juegoLaberinto.preludio}funcion principal()\n    avanzar()\n    girar_derecha()\nfin\n`;
  const resLab = ejecutarEnWasm(instance, codigoLaberinto, 100000, 0);
  assert.strictEqual(resLab.ok, true, `Preludio de laberinto falló en WASM: ${resLab.error}`);
  assert.strictEqual(resLab.salida.trim(), '__CMD__:avanzar\n__CMD__:girar_der');
});

// -----------------------------------------------------------------------------
// 9. Scripts externos: versión exacta, integridad (SRI) y CORS
// -----------------------------------------------------------------------------
test('CI: Scripts externos fijados por versión y con integridad SRI', () => {
  const html = fs.readFileSync(path.join(SITIO_DIR, 'como-funciona.html'), 'utf8');
  const externos = [...html.matchAll(/<script\b[^>]*\bsrc="(https?:[^"]+)"[^>]*>/g)];
  assert.ok(externos.length >= 2, 'como-funciona.html debe cargar GSAP y ScrollTrigger');
  for (const [etiqueta, src] of externos) {
    assert.match(src, /@\d+\.\d+\.\d+\//, `Versión no fijada: ${src}`);
    assert.match(etiqueta, /integrity="sha384-[A-Za-z0-9+/=]+"/, `Falta integrity en ${src}`);
    assert.match(etiqueta, /crossorigin="anonymous"/, `Falta crossorigin en ${src}`);
    assert.match(etiqueta, /\bdefer\b/, `Falta defer en ${src}`);
  }
});

// -----------------------------------------------------------------------------
// 10. Resaltado de sintaxis en una sola pasada
// -----------------------------------------------------------------------------
test('CI: Resaltador de Alma no rompe comentarios con comillas ni escapa mal', () => {
  const contexto = {};
  new Function('window', fs.readFileSync(path.join(SITIO_DIR, 'js', 'resaltado.js'), 'utf8'))(contexto);
  const resaltar = contexto.resaltarAlma;

  const html = resaltar("b = a            // 'estructura' se copia (valor)");
  assert.ok(!html.includes('class=<span'), 'No debe resaltarse marcado ya generado');
  assert.match(html, /<span class="comm">\/\/ 'estructura' se copia \(valor\)<\/span>/);

  assert.match(resaltar('funcion principal()'), /<span class="kw">funcion<\/span> <span class="fn">principal<\/span>\(\)/);
  assert.match(resaltar('x: entero = texto(3)'), /<span class="typ">entero<\/span>.*<span class="fn">texto<\/span>/);
  assert.strictEqual(resaltar('a < b && c > "<i>"'), 'a &lt; b &amp;&amp; c &gt; <span class="str">&quot;&lt;i&gt;&quot;</span>');
});

// -----------------------------------------------------------------------------
// 11. Datos reales de la cadena de compilación
// -----------------------------------------------------------------------------
test('CI: Datos de «Del código a la máquina» coherentes y sin rutas locales', () => {
  const fuente = fs.readFileSync(path.join(SITIO_DIR, 'js', 'cadena-datos.js'), 'utf8');
  assert.doesNotMatch(fuente, /[A-Za-z]:\\|\/home\/|\/Users\/|AppData|\/tmp\//, 'Los datos no deben incluir rutas del equipo que los generó');

  const contexto = {};
  new Function('window', fuente)(contexto);
  const d = contexto.CADENA_ALMA;
  assert.ok(d, 'CADENA_ALMA debe existir');
  assert.match(d.version, /^Alma \d+\.\d+\.\d+$/);

  const lineas = d.programa.split('\n');
  for (const t of d.tokens.filter((t) => t.lexema)) {
    assert.strictEqual(lineas[t.linea - 1].substr(t.columna - 1, t.lexema.length), t.lexema, `Token fuera de lugar: ${t.tipo} ${t.linea}:${t.columna}`);
  }
  assert.strictEqual(d.tokens.at(-1).tipo, 'fin_de_archivo');
  assert.strictEqual(d.ast.etiqueta, 'programa');
  assert.ok(d.ir.instrucciones.some((i) => i.op === 'llamar'), 'La IR debe llamar a imprimir');

  const m = d.maquina;
  assert.strictEqual(m.formato, 'PE32+');
  assert.deepStrictEqual(m.entrada[0].bytes, ['55'], 'El punto de entrada empieza con push rbp');
  assert.strictEqual(m.entrada.at(-1).texto, 'ud2');
  assert.ok(m.entrada.some((i) => i.texto === 'call [ExitProcess]'), 'La salida del proceso pasa por ExitProcess');
  assert.ok(m.importaciones.every((i) => /kernel32\.dll/i.test(i.dll)), 'Solo importa de kernel32.dll');
  assert.strictEqual(d.salida, 'Hola, Alma');
});

test('CI: Generador de la cadena (léxico, AST, IR y decodificador x86-64)', async () => {
  const gen = await import(pathToFileURL(path.join(SITIO_DIR, 'herramientas', 'generar-cadena.mjs')).href);

  const tokens = gen.parsearTokens('== Tokens (2) ==\n1:1\tkw_funcion\tfuncion\n2:5\tsangria\t\n');
  assert.deepStrictEqual(tokens, [
    { linea: 1, columna: 1, tipo: 'kw_funcion', lexema: 'funcion' },
    { linea: 2, columna: 5, tipo: 'sangria', lexema: '' }
  ]);

  const ast = gen.parsearAST('(programa (funcion principal (params) (bloque (expr (llamar imprimir "Hola, (Alma)")))))');
  assert.strictEqual(ast.hijos[0].etiqueta, 'funcion principal');
  const literal = ast.hijos[0].hijos[1].hijos[0].hijos[0].hijos[0];
  assert.deepStrictEqual(literal, { etiqueta: '"Hola, (Alma)"', hijos: [], literal: true });

  const [f] = gen.instruccionesIR({ funciones: [{ nombre: 'm0.principal', registros: 2, instrucciones: [
    { dato: { literal: { dst: 0, valor: { texto: 'hola' } } } },
    { dato: { llamar: { dst: 1, destino: { imprimir: {} }, args: [0] } } },
    { dato: { liberar: 0 } }
  ] }] });
  assert.deepStrictEqual(f.instrucciones.map((i) => i.texto), ['r0 = literal "hola"', 'r1 = llamar imprimir(r0)', 'liberar r0']);

  const iat = new Map([[0x2058, 'ExitProcess']]);
  const bytes = [0x55, 0x48, 0x89, 0xE5, 0x48, 0x81, 0xEC, 0x20, 0, 0, 0, 0x31, 0xC9, 0xFF, 0x15, 0x45, 0x10, 0, 0, 0x0F, 0x0B, 0xCC];
  const asm = gen.decodificarX86(bytes, { base: 0x1000, iat });
  assert.deepStrictEqual(asm.map((i) => i.texto), ['push rbp', 'mov rbp, rsp', 'sub rsp, 0x20', 'xor ecx, ecx', 'call [ExitProcess]', 'ud2']);
  assert.strictEqual(asm.length, 6, 'Se detiene ante un código desconocido (0xCC)');
});

// -----------------------------------------------------------------------------
// 12. Movimiento: mejora progresiva y respeto a la preferencia del usuario
// -----------------------------------------------------------------------------
test('CI: El movimiento respeta prefers-reduced-motion y tiene control manual', () => {
  const html = fs.readFileSync(path.join(SITIO_DIR, 'como-funciona.html'), 'utf8');
  const motor = fs.readFileSync(path.join(SITIO_DIR, 'js', 'movimiento.js'), 'utf8');
  const css = fs.readFileSync(path.join(SITIO_DIR, 'css', 'movimiento.css'), 'utf8');
  const estilosBase = fs.readFileSync(path.join(SITIO_DIR, 'css', 'styles.css'), 'utf8');

  assert.match(html, /prefers-reduced-motion: reduce/, 'El script de la cabecera debe consultar la preferencia del sistema');
  assert.match(html, /if \(!window\.gsap\) raiz\.classList\.remove/, 'Sin GSAP, la página debe volver al modo estático');
  assert.match(html, /id="btnMovimiento"[^>]*aria-pressed=/, 'Debe existir un control accesible para el movimiento');
  assert.match(motor, /prefers-reduced-motion: reduce/);
  assert.match(motor, /gsap\.context/, 'Las animaciones deben poder revertirse');
  assert.match(estilosBase, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, 'css/styles.css debe respetar prefers-reduced-motion');

  for (const regla of css.matchAll(/([^{}]+)\{[^}]*\bopacity:\s*0;/g)) {
    const selector = regla[1].trim();
    if (/data-entra|data-revelar/.test(selector)) {
      assert.match(selector, /\.mov/, `Estado oculto sin .mov: ${selector}`);
    }
  }
});
