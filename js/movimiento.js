/**
 * ALMA — Motor de movimiento (GSAP 3 + ScrollTrigger) para como-funciona.html.
 *
 * Principios:
 *  1. Cada animación explica algo real del lenguaje: la cadena de compilación
 *     y el contraste de memoria entre valor (estructura) y referencia (modelo).
 *  2. Mejora progresiva: sin GSAP, con prefers-reduced-motion o al desactivar
 *     el botón Movimiento, la página queda completa en su estado final.
 *  3. Todo vive en un gsap.context para poder revertirse y reconstruirse en vivo.
 */

(function () {
  'use strict';

  const raiz = document.documentElement;
  const consultaReducida = window.matchMedia('(prefers-reduced-motion: reduce)');
  const consultaMovil = window.matchMedia('(max-width: 860px)');

  const DUR = { micro: 0.16, corta: 0.32, media: 0.6, larga: 1.2 };
  const CURVA = { salida: 'expo.out', cruce: 'expo.inOut', suave: 'power2.inOut', rebote: 'back.out(1.7)' };

  let ctx = null;
  let activo = false;
  let limpiezas = [];
  let tlCadena = null;
  let generaciones = 0;

  const $ = (sel, base = document) => base.querySelector(sel);
  const $$ = (sel, base = document) => Array.from(base.querySelectorAll(sel));

  function leerPreferencia() {
    try { return localStorage.getItem('alma-movimiento'); } catch (e) { return null; }
  }

  function guardarPreferencia(valor) {
    try { localStorage.setItem('alma-movimiento', valor); } catch (e) {}
  }

  function debeAnimar() {
    if (!window.gsap || !window.ScrollTrigger) return false;
    const pref = leerPreferencia();
    if (pref === 'reducido') return false;
    if (pref === 'completo') return true;
    return !consultaReducida.matches;
  }

  function posRel(el, ancestro) {
    let x = 0;
    let y = 0;
    for (let n = el; n && n !== ancestro; n = n.offsetParent) {
      x += n.offsetLeft;
      y += n.offsetTop;
    }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  }

  function deltaCentros(a, b, ancestro) {
    const pa = posRel(a, ancestro);
    const pb = posRel(b, ancestro);
    return { x: pa.x + pa.w / 2 - (pb.x + pb.w / 2), y: pa.y + pa.h / 2 - (pb.y + pb.h / 2) };
  }

  function altoCabecera() {
    const cab = $('.header-nav');
    const alto = cab ? cab.offsetHeight : 0;
    raiz.style.setProperty('--alto-cabecera', alto + 'px');
    return alto;
  }

  // ===========================================================================
  // Pulso sobre el esquema inicial del pipeline
  // ===========================================================================
  function pipeline() {
    const flujo = $('.pipeline-flow');
    const pulso = $('.pipeline-pulso');
    if (!flujo || !pulso) return;
    const nodos = $$('.pipeline-node', flujo);
    if (!nodos.length) return;

    const encender = (n) => {
      n.classList.add('encendido');
      gsap.delayedCall(0.7, () => n.classList.remove('encendido'));
    };
    limpiezas.push(() => nodos.forEach((n) => n.classList.remove('encendido')));

    const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.4, paused: true });
    tl.set(pulso, { opacity: 0, y: () => nodos[0].offsetTop })
      .to(pulso, { opacity: 1, duration: 0.2 });
    nodos.forEach((n, i) => {
      tl.to(pulso, { y: () => n.offsetTop + n.offsetHeight / 2 - 3, duration: i ? 0.55 : 0.3, ease: 'power1.inOut' })
        .call(encender, [n]);
    });
    tl.to(pulso, { opacity: 0, duration: 0.3 });

    ScrollTrigger.create({
      trigger: flujo,
      start: 'top bottom',
      end: 'bottom top',
      onToggle: (s) => (s.isActive ? tl.play() : tl.pause())
    });
  }

  // ===========================================================================
  // Del código a la máquina: línea de tiempo guiada por el scroll
  // ===========================================================================
  function cadena() {
    const sec = $('#cadena');
    const escenario = $('#cadenaEscenario');
    const lienzo = $('#cadenaLienzo');
    const riel = $('#cadenaRiel');
    if (!sec || !escenario || !lienzo || !lienzo.children.length) return;

    sec.classList.add('cadena-animada');
    limpiezas.push(() => sec.classList.remove('cadena-animada'));

    const E = $$('.etapa', lienzo).map((el) => ({ el, cab: $('.etapa-cab', el), texto: $('.etapa-texto', el) }));
    const botones = $$('.riel-btn', riel);
    const relleno = $('.riel-relleno span', riel);

    const pre = $('.cad-codigo', E[0].el);
    const srcToks = $$('.tok-src', E[0].el);
    const chips = $$('.chip', E[1].el);
    const chipsDestino = chips.filter((c) => c.dataset.destino);
    const chipsResto = chips.filter((c) => !c.dataset.destino);
    const nodos = $$('.nodo', E[2].el);
    const trazos = [...$$('.cad-arbol li', E[2].el), ...$$('.cad-arbol ul ul', E[2].el)];
    const irCaja = $('.cad-ir', E[3].el);
    const irCab = $('.ir-cab', E[3].el);
    const irLineas = $$('.ir-linea', E[3].el);
    const irLiberar = irLineas.filter((l) => l.classList.contains('ir-liberar'));
    const x86Grupos = $$('.x86-grupo', E[4].el);
    const x86Titulos = $$('.x86-titulo', E[4].el);
    const x86Filas = $$('.x86-fila', E[4].el);
    const x86Texto = [...$$('.x86-asm', E[4].el), ...$$('.x86-nota', E[4].el)];
    const bytes = $$('.byte', E[4].el);
    const exeArchivo = $('.exe-archivo', E[5].el);
    const exeFilas = $$('.exe-datos > div', E[5].el);
    const exeTam = $('.exe-tam', E[5].el);
    const exeTerminal = $('.exe-terminal', E[5].el);
    const exeCmd = $('.exe-cmd', E[5].el);
    const exeSalida = $('.exe-salida', E[5].el);

    const fuente = (c) => srcToks.find((s) => s.dataset.i === c.dataset.i);
    const nodoDe = (clave) => nodos.find((n) => n.dataset.clave === clave);
    const irDe = (clave) => [irCab, ...irLineas].find((l) => l.dataset.clave === clave);
    const nodosConIR = nodos.filter((n) => n.dataset.clave && irDe(n.dataset.clave));
    const nodosSinIR = nodos.filter((n) => !nodosConIR.includes(n));

    const medidas = new Map();
    function medirCadena() {
      chips.forEach((c) => medidas.set(c, {
        desdeFuente: deltaCentros(fuente(c), c, lienzo),
        alNodo: c.dataset.destino ? deltaCentros(nodoDe(c.dataset.destino), c, lienzo) : null
      }));
      nodosConIR.forEach((n) => medidas.set(n, { alIR: deltaCentros(irDe(n.dataset.clave), n, lienzo) }));
    }
    medirCadena();
    ScrollTrigger.addEventListener('refreshInit', medirCadena);
    limpiezas.push(() => ScrollTrigger.removeEventListener('refreshInit', medirCadena));

    const HEX = '0123456789ABCDEF';
    const descifrado = { p: 0 };
    const descifrar = () => {
      const n = bytes.length;
      bytes.forEach((b, k) => {
        const umbral = (k / n) * 0.75;
        b.textContent = descifrado.p >= umbral + 0.25 ? b.dataset.real
          : descifrado.p >= umbral ? HEX[(Math.random() * 16) | 0] + HEX[(Math.random() * 16) | 0]
          : '··';
      });
    };
    limpiezas.push(() => bytes.forEach((b) => { b.textContent = b.dataset.real; }));

    const tamano = Number(exeTam.dataset.numero) || 0;
    const textoTam = exeTam.textContent;
    const contador = { n: 0 };
    limpiezas.push(() => { exeTam.textContent = textoTam; });

    const inicios = [0];
    const pausa = (d) => tl.to({}, { duration: d });

    const tl = gsap.timeline({
      defaults: { ease: CURVA.suave, duration: DUR.media },
      onUpdate: actualizarRiel,
      scrollTrigger: {
        trigger: escenario,
        start: () => `top ${altoCabecera() + 16}px`,
        end: () => `+=${Math.round(window.innerHeight * 4.5)}`,
        pin: true,
        scrub: 0.7,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        snap: { snapTo: 'labelsDirectional', inertia: false, duration: { min: 0.25, max: 0.9 }, delay: 0.08, ease: 'power1.inOut' }
      }
    });
    tlCadena = tl;

    function rotulos(de, a, t) {
      tl.to([E[de].cab, E[de].texto], { autoAlpha: 0, y: -14, duration: 0.35, stagger: 0.04, ease: 'power2.in' }, t)
        .fromTo([E[a].cab, E[a].texto], { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.06, ease: 'power2.out' }, t + 0.45);
    }

    // Etapa 0 -> 1: fuente a tokens
    tl.addLabel('e0');
    pausa(0.35);
    let t = tl.duration();
    inicios.push(t);
    rotulos(0, 1, t);
    tl.fromTo(srcToks, { '--luz': 0 }, { '--luz': 1, duration: 0.25, stagger: 0.035, ease: 'none' }, t)
      .to(pre, { autoAlpha: 0, duration: 0.4 }, t + 0.75)
      .fromTo(chips, {
        x: (i, c) => medidas.get(c).desdeFuente.x,
        y: (i, c) => medidas.get(c).desdeFuente.y,
        autoAlpha: 0,
        scale: 0.55
      }, { x: 0, y: 0, autoAlpha: 1, scale: 1, duration: 0.8, stagger: 0.03, ease: CURVA.cruce }, t + 0.6);
    tl.addLabel('e1');
    pausa(0.35);

    // Etapa 1 -> 2: tokens a AST
    t = tl.duration();
    inicios.push(t);
    rotulos(1, 2, t);
    tl.to(chipsResto, { autoAlpha: 0, scale: 0.4, y: '+=18', duration: 0.45, stagger: { each: 0.02, from: 'random' }, ease: 'power2.in' }, t)
      .to(chipsDestino, {
        x: (i, c) => medidas.get(c).alNodo.x,
        y: (i, c) => medidas.get(c).alNodo.y,
        duration: 0.7,
        stagger: 0.05,
        ease: CURVA.cruce
      }, t + 0.2)
      .to(chipsDestino, { autoAlpha: 0, duration: 0.25 }, t + 0.8)
      .fromTo(nodos, { autoAlpha: 0, scale: 0.85 }, { autoAlpha: 1, scale: 1, duration: 0.4, stagger: 0.06, ease: CURVA.rebote }, t + 0.55)
      .fromTo(trazos, { '--trazo': 0 }, { '--trazo': 1, duration: 0.3, stagger: 0.05, ease: 'none' }, t + 0.6);
    tl.addLabel('e2');
    pausa(0.35);

    // Etapa 2 -> 3: AST a IR
    t = tl.duration();
    inicios.push(t);
    rotulos(2, 3, t);
    tl.to(trazos, { '--trazo': 0, duration: 0.3, stagger: { each: 0.03, from: 'end' }, ease: 'none' }, t)
      .to(nodosSinIR, { autoAlpha: 0, scale: 0.8, duration: 0.35, stagger: 0.03 }, t)
      .to(nodosConIR, {
        x: (i, n) => medidas.get(n).alIR.x,
        y: (i, n) => medidas.get(n).alIR.y,
        duration: 0.7,
        ease: CURVA.cruce
      }, t + 0.15)
      .to(nodosConIR, { autoAlpha: 0, duration: 0.2 }, t + 0.75)
      .fromTo(irCaja, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, t + 0.45)
      .fromTo(irCab, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, t + 0.75)
      .fromTo(irLineas, { autoAlpha: 0, clipPath: 'inset(0% 100% 0% 0%)' },
        { autoAlpha: 1, clipPath: 'inset(0% 0% 0% 0%)', duration: 0.35, stagger: 0.08, ease: 'power1.out' }, t + 0.8)
      .fromTo(irLiberar, { backgroundColor: 'rgba(255, 181, 71, 0)' },
        { backgroundColor: 'rgba(255, 181, 71, 0.13)', duration: 0.35, ease: 'power1.out' }, t + 1.3);
    tl.addLabel('e3');
    pausa(0.35);

    // Etapa 3 -> 4: IR a x86-64
    t = tl.duration();
    inicios.push(t);
    rotulos(3, 4, t);
    tl.to(irCaja, { autoAlpha: 0, y: -20, duration: 0.45, ease: 'power2.in' }, t)
      .fromTo(x86Titulos, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, stagger: 0.25 }, t + 0.35)
      .fromTo(x86Filas, { autoAlpha: 0, x: -10 }, { autoAlpha: 1, x: 0, duration: 0.3, stagger: 0.05 }, t + 0.35)
      .fromTo(descifrado, { p: 0 }, { p: 1, duration: 1, ease: 'none', onUpdate: descifrar }, t + 0.35)
      .fromTo(x86Texto, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, stagger: 0.03 }, t + 0.9);
    tl.addLabel('e4');
    pausa(0.35);

    // Etapa 4 -> 5: x86-64 a ejecutable
    t = tl.duration();
    inicios.push(t);
    rotulos(4, 5, t);
    tl.to(x86Grupos, { autoAlpha: 0, scale: 0.94, duration: 0.45, stagger: 0.08, ease: 'power2.in' }, t)
      .fromTo(exeArchivo, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.55, ease: CURVA.salida }, t + 0.35)
      .fromTo(exeFilas, { autoAlpha: 0, x: -8 }, { autoAlpha: 1, x: 0, duration: 0.3, stagger: 0.06 }, t + 0.5)
      .fromTo(contador, { n: 0 }, {
        n: tamano,
        duration: 0.6,
        ease: 'power2.out',
        onUpdate() { exeTam.textContent = Math.round(contador.n).toLocaleString('es-ES') + ' bytes'; }
      }, t + 0.45)
      .fromTo(exeTerminal, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.55, ease: CURVA.salida }, t + 0.5)
      .fromTo(exeCmd, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.4, ease: 'steps(10)' }, t + 0.8)
      .fromTo(exeSalida, { autoAlpha: 0, scale: 0.9 }, { autoAlpha: 1, scale: 1, duration: 0.45, ease: 'back.out(2)' }, t + 1.2);
    tl.addLabel('e5');
    pausa(0.25);

    descifrar();

    function actualizarRiel() {
      const prog = tl.progress();
      gsap.set(relleno, consultaMovil.matches ? { scaleX: prog, scaleY: 1 } : { scaleY: prog, scaleX: 1 });
      const tiempo = tl.time();
      let actual = 0;
      for (let k = 1; k < inicios.length; k++) if (tiempo >= inicios[k] + 0.6) actual = k;
      botones.forEach((b, k) => {
        b.classList.toggle('activa', k === actual);
        if (k === actual) b.setAttribute('aria-current', 'step');
        else b.removeAttribute('aria-current');
      });
      E.forEach((e, k) => e.el.classList.toggle('activa', k === actual));
    }
    limpiezas.push(() => {
      botones.forEach((b, k) => { b.classList.toggle('activa', k === 0); b.removeAttribute('aria-current'); });
      E.forEach((e) => e.el.classList.remove('activa'));
    });
    actualizarRiel();
  }

  function irAEtapa(k) {
    if (tlCadena && tlCadena.scrollTrigger) {
      const y = tlCadena.scrollTrigger.labelToScroll('e' + k);
      window.scrollTo({ top: Math.ceil(y) + 1, behavior: 'smooth' });
      return;
    }
    const etapa = $(`#cadenaLienzo .etapa[data-etapa="${k}"]`);
    if (etapa) etapa.scrollIntoView({ behavior: activo ? 'smooth' : 'auto', block: 'start' });
  }

  // ===========================================================================
  // Valor frente a referencia: la memoria cambia línea a línea
  // ===========================================================================
  function memoria() {
    $$('.mem-diagrama').forEach((diag) => {
      const tarjeta = diag.closest('.code-spec-card');
      const lineas = $$('.linea', tarjeta);
      const linea = (texto) => lineas.find((l) => l.textContent.includes(texto)) || null;
      const marcar = (el) => lineas.forEach((l) => l.classList.toggle('activa', l === el));
      const salida = $('[data-salida]', diag);
      const valorSalida = salida.textContent;
      const q = (sel) => $(sel, diag);
      let tl;

      if (diag.dataset.mem === 'valor') {
        const a = q('[data-caja="a"]');
        const b = q('[data-caja="b"]');
        const copia = q('[data-copia]');
        const ax = q('[data-campo="a.x"]');
        const bx = q('[data-campo="b.x"]');
        const final = bx.textContent;
        const vacio = () => { bx.textContent = ax.textContent; salida.textContent = ''; gsap.set([a, b, copia, salida], { autoAlpha: 0 }); };
        limpiezas.push(() => { bx.textContent = final; salida.textContent = valorSalida; });
        vacio();
        tl = gsap.timeline({ paused: true, defaults: { ease: CURVA.salida } })
          .call(vacio)
          .call(marcar, [linea('a = Vector3D')])
          .fromTo(a, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.6, immediateRender: false })
          .call(marcar, [linea('b = a')], '+=0.4')
          .fromTo(b, { autoAlpha: 0.4, x: -164 }, { autoAlpha: 1, x: 0, duration: 0.85, ease: CURVA.cruce, immediateRender: false })
          .fromTo(copia, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, immediateRender: false }, '-=0.25')
          .call(marcar, [linea('b.x = 99')], '+=0.45')
          .to(bx, { autoAlpha: 0, duration: 0.15 })
          .call(() => { bx.textContent = final; })
          .to(bx, { autoAlpha: 1, duration: 0.25 })
          .fromTo($('rect', b), { stroke: 'rgba(255, 181, 71, 0.95)' }, { stroke: 'rgba(155, 133, 255, 0.45)', duration: 0.9, immediateRender: false }, '<')
          .call(marcar, [linea('imprimir(a.x)')], '+=0.45')
          .fromTo(ax, { fill: '#FFB547' }, { fill: '#FFFFFF', duration: 0.9, immediateRender: false })
          .call(() => { salida.textContent = valorSalida; }, null, '<')
          .fromTo(salida, { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.3, immediateRender: false }, '<')
          .call(marcar, [null], '+=1.4');
      } else {
        const c = q('[data-var="c"]');
        const d = q('[data-var="d"]');
        const inst = q('[data-caja="instancia"]');
        const fc = q('[data-flecha="c"]');
        const fd = q('[data-flecha="d"]');
        const puerto = q('.mem-puerto');
        const total = q('[data-campo="total"]');
        const final = total.textContent;
        const lc = fc.getTotalLength();
        const ld = fd.getTotalLength();
        const vacio = () => {
          total.textContent = '0';
          salida.textContent = '';
          gsap.set([c, d, inst, puerto, salida], { autoAlpha: 0 });
          gsap.set(fc, { strokeDasharray: lc, strokeDashoffset: lc });
          gsap.set(fd, { strokeDasharray: ld, strokeDashoffset: ld });
        };
        limpiezas.push(() => { total.textContent = final; salida.textContent = valorSalida; });
        vacio();
        tl = gsap.timeline({ paused: true, defaults: { ease: CURVA.salida } })
          .call(vacio)
          .call(marcar, [linea('c = Contador(0)')])
          .fromTo(inst, { autoAlpha: 0, scale: 0.9, svgOrigin: '242 80' }, { autoAlpha: 1, scale: 1, duration: 0.55, immediateRender: false })
          .fromTo(c, { autoAlpha: 0, x: -8 }, { autoAlpha: 1, x: 0, duration: 0.4, immediateRender: false }, '<0.1')
          .to(fc, { strokeDashoffset: 0, duration: 0.6, ease: CURVA.suave })
          .to(puerto, { autoAlpha: 1, duration: 0.2 }, '-=0.15')
          .call(marcar, [linea('d = c')], '+=0.4')
          .fromTo(d, { autoAlpha: 0, x: -8 }, { autoAlpha: 1, x: 0, duration: 0.4, immediateRender: false })
          .to(fd, { strokeDashoffset: 0, duration: 0.6, ease: CURVA.suave })
          .to(puerto, { scale: 1.9, svgOrigin: '178 80', duration: 0.18, yoyo: true, repeat: 1, ease: 'sine.inOut' })
          .call(marcar, [linea('d.incrementar()')], '+=0.45')
          .to(total, { autoAlpha: 0, duration: 0.15 })
          .call(() => { total.textContent = final; })
          .to(total, { autoAlpha: 1, duration: 0.25 })
          .fromTo([fc, fd], { stroke: '#FFFFFF' }, { stroke: '#FFB547', duration: 0.9, immediateRender: false }, '<')
          .call(marcar, [linea('imprimir(c.total)')], '+=0.45')
          .call(() => { salida.textContent = valorSalida; })
          .fromTo(salida, { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.3, immediateRender: false })
          .call(marcar, [null], '+=1.4');
      }

      limpiezas.push(() => marcar(null));
      const repetir = $('.mem-repetir', diag);
      const reproducir = () => tl.restart();
      repetir.addEventListener('click', reproducir);
      limpiezas.push(() => repetir.removeEventListener('click', reproducir));

      let reproducido = false;
      ScrollTrigger.create({
        trigger: diag,
        start: 'top 82%',
        onEnter: () => { if (!reproducido) { reproducido = true; tl.play(0); } }
      });
    });
  }

  function revelados() {
    const items = $$('main [data-revelar]');
    if (!items.length) return;
    gsap.set(items, { autoAlpha: 0, y: 24 });
    ScrollTrigger.batch(items, {
      start: 'top 88%',
      onEnter: (lote) => gsap.to(lote, { autoAlpha: 1, y: 0, duration: 0.75, stagger: 0.08, ease: CURVA.salida, overwrite: true })
    });
  }

  function cabecera() {
    const barra = $('#progresoScroll');
    if (barra) {
      ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (s) => gsap.set(barra, { scaleX: s.progress }) });
    }
  }

  function construir() {
    if (ctx) { ctx.revert(); ctx = null; }
    limpiezas.splice(0).reverse().forEach((fn) => fn());
    tlCadena = null;

    activo = debeAnimar();
    raiz.classList.toggle('mov', activo);
    const boton = $('#btnMovimiento');
    if (boton) boton.setAttribute('aria-pressed', String(activo));
    altoCabecera();
    if (!activo) return;

    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
    const generacion = ++generaciones;

    ctx = gsap.context(() => {
      cabecera();
      pipeline();
      cadena();
      memoria();
      revelados();
    });

    if (generacion === generaciones) {
      ScrollTrigger.refresh();
    }
  }

  function iniciar() {
    document.addEventListener('pointermove', (e) => {
      const el = e.target.closest && e.target.closest('[data-foco]');
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    }, { passive: true });

    document.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('.riel-btn, a.pipeline-node[data-etapa]');
      if (!btn) return;
      e.preventDefault();
      irAEtapa(Number(btn.dataset.etapa));
    });

    const boton = $('#btnMovimiento');
    if (boton) {
      boton.addEventListener('click', () => {
        guardarPreferencia(activo ? 'reducido' : 'completo');
        construir();
      });
    }

    consultaReducida.addEventListener('change', () => { if (!leerPreferencia()) construir(); });
    window.addEventListener('resize', altoCabecera);
    if (document.fonts) {
      document.fonts.ready.then(() => { if (activo && window.ScrollTrigger) ScrollTrigger.refresh(); });
    }

    construir();
  }

  window.motorMovimiento = {
    get activo() { return activo; },
    irAEtapa
  };

  iniciar();
})();
