/**
 * ALMA — Controlador de pestañas accesibles del Laboratorio (laboratorio.html).
 */

(function () {
  'use strict';

  const tablist = document.querySelector('[role="tablist"].games-nav');
  if (!tablist) return;

  const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
  const paneles = tabs
    .map((tab) => document.getElementById(tab.getAttribute('aria-controls')))
    .filter(Boolean);

  const iniciadores = {
    memoria: () => window.juegoMemoria && window.juegoMemoria.iniciar(),
    cazabugs: () => window.juegoCazaBugs && window.juegoCazaBugs.iniciar(),
    laberinto: () => window.juegoLaberinto && window.juegoLaberinto.iniciar(),
    tdd: () => window.juegoTDD && window.juegoTDD.iniciar(),
    cpu: () => window.juegoCPU && window.juegoCPU.iniciar()
  };

  function activarJuego(tabObjetivo, enfocar = false) {
    const gameId = tabObjetivo.getAttribute('data-game');
    tabs.forEach((tab) => {
      const activa = tab === tabObjetivo;
      tab.setAttribute('aria-selected', String(activa));
      tab.setAttribute('tabindex', activa ? '0' : '-1');
      tab.classList.toggle('active', activa);
    });

    const panelId = tabObjetivo.getAttribute('aria-controls');
    paneles.forEach((panel) => {
      panel.hidden = panel.id !== panelId;
    });

    if (iniciadores[gameId]) {
      iniciadores[gameId]();
    }

    if (enfocar) tabObjetivo.focus();
  }

  tabs.forEach((tab, indice) => {
    tab.addEventListener('click', () => activarJuego(tab, false));

    tab.addEventListener('keydown', (evento) => {
      let nuevo = indice;
      if (evento.key === 'ArrowRight') nuevo = (indice + 1) % tabs.length;
      else if (evento.key === 'ArrowLeft') nuevo = (indice - 1 + tabs.length) % tabs.length;
      else if (evento.key === 'Home') nuevo = 0;
      else if (evento.key === 'End') nuevo = tabs.length - 1;
      else return;

      evento.preventDefault();
      activarJuego(tabs[nuevo], true);
    });
  });

  const btnRunMaze = document.getElementById('btnRunMaze');
  const btnResetMaze = document.getElementById('btnResetMaze');
  if (btnRunMaze) {
    btnRunMaze.addEventListener('click', () => {
      if (window.juegoLaberinto) window.juegoLaberinto.ejecutarCodigo();
    });
  }
  if (btnResetMaze) {
    btnResetMaze.addEventListener('click', () => {
      if (window.juegoLaberinto) window.juegoLaberinto.reiniciarDron();
    });
  }

  // Inicializar XP y los 5 juegos (activando el del #hash si corresponde)
  if (window.gamificacion) window.gamificacion.actualizarUI();
  const hash = window.location.hash.slice(1);
  const tabInicial = tabs.find((t) => t.getAttribute('data-game') === hash) || tabs[0];
  if (tabInicial) activarJuego(tabInicial, false);

  // Precargar motor/alma.wasm en segundo plano para Laberinto y TDD
  if (window.motorAlma) window.motorAlma.precargar();
})();
