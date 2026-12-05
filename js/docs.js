/**
 * ALMA — Gestor de Documentación (docs.html)
 *
 * - Índice lateral con anclas reales (#intro, #instalacion, ...)
 * - Búsqueda en vivo sobre títulos y contenido de las 17 secciones
 * - Seguimiento de sección activa al desplazarse (IntersectionObserver)
 * - Resaltado de sintaxis de bloques Alma
 */

(function () {
  'use strict';

  const enlaces = Array.from(document.querySelectorAll('.docs-menu-item[href^="#"]'));
  const articulos = Array.from(document.querySelectorAll('.doc-article[id]'));
  const buscador = document.getElementById('docsSearchInput');
  const estadoVacio = document.getElementById('docsEmptyState');

  function marcarActivo(id) {
    enlaces.forEach((enlace) => {
      const coincide = enlace.getAttribute('href') === `#${id}`;
      enlace.classList.toggle('active', coincide);
      if (coincide) enlace.setAttribute('aria-current', 'location');
      else enlace.removeAttribute('aria-current');
    });
  }

  function configurarScrollSpy() {
    if (!articulos.length || typeof IntersectionObserver === 'undefined') return;

    const observador = new IntersectionObserver(
      (entradas) => {
        const visibles = entradas
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visibles.length > 0) {
          marcarActivo(visibles[0].target.id);
        }
      },
      { rootMargin: '-18% 0px -70% 0px', threshold: 0 }
    );

    articulos.forEach((art) => observador.observe(art));
  }

  function configurarBuscador() {
    if (!buscador) return;

    const indiceTexto = new Map(
      articulos.map((art) => [art.id, art.textContent.toLowerCase()])
    );
    const grupos = Array.from(document.querySelectorAll('.docs-menu-group'));

    buscador.addEventListener('input', (evento) => {
      const termino = evento.target.value.toLowerCase().trim();
      let coincidencias = 0;

      enlaces.forEach((enlace) => {
        const id = enlace.getAttribute('href').slice(1);
        const textoTitulo = enlace.textContent.toLowerCase();
        const textoSeccion = indiceTexto.get(id) || '';
        const coincide = !termino || textoTitulo.includes(termino) || textoSeccion.includes(termino);
        const item = enlace.closest('li');
        if (item) item.hidden = !coincide;
        if (coincide) coincidencias++;
      });

      grupos.forEach((grupo) => {
        const tieneVisibles = grupo.querySelector('li:not([hidden])') !== null;
        grupo.hidden = !tieneVisibles;
      });

      if (estadoVacio) {
        estadoVacio.hidden = coincidencias > 0;
      }
    });

    buscador.addEventListener('keydown', (evento) => {
      if (evento.key !== 'Enter') return;
      const primero = enlaces.find((e) => {
        const item = e.closest('li');
        return item && !item.hidden;
      });
      if (primero) {
        evento.preventDefault();
        const id = primero.getAttribute('href').slice(1);
        const objetivo = document.getElementById(id);
        if (objetivo) {
          objetivo.scrollIntoView({ behavior: 'smooth', block: 'start' });
          history.replaceState(null, '', `#${id}`);
          marcarActivo(id);
        }
      }
    });
  }

  function resaltarBloques() {
    if (typeof window.resaltarAlma !== 'function') return;
    document.querySelectorAll('pre code.language-alma').forEach((bloque) => {
      if (bloque.dataset.resaltado === '1') return;
      bloque.innerHTML = window.resaltarAlma(bloque.textContent);
      bloque.dataset.resaltado = '1';
    });
  }

  window.addEventListener('hashchange', () => {
    const id = window.location.hash.slice(1);
    if (id) marcarActivo(id);
  });

  if (window.location.hash) {
    marcarActivo(window.location.hash.slice(1));
  } else if (articulos.length) {
    marcarActivo(articulos[0].id);
  }

  resaltarBloques();
  configurarScrollSpy();
  configurarBuscador();
})();
