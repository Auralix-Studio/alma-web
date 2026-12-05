/**
 * ALMA — Controlador accesible de pestañas del instalador (instalar.html).
 * Implementa el patrón WAI-ARIA Tabs con navegación por teclado (Flechas, Inicio, Fin).
 */

(function () {
  'use strict';

  const tablist = document.querySelector('[role="tablist"].installer-tabs');
  if (!tablist) return;

  const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
  const paneles = tabs
    .map((tab) => document.getElementById(tab.getAttribute('aria-controls')))
    .filter(Boolean);

  function activarPestana(objetivo, enfocar = false) {
    tabs.forEach((tab) => {
      const activa = tab === objetivo;
      tab.setAttribute('aria-selected', String(activa));
      tab.setAttribute('tabindex', activa ? '0' : '-1');
      tab.classList.toggle('active', activa);
    });

    const panelId = objetivo.getAttribute('aria-controls');
    paneles.forEach((panel) => {
      panel.hidden = panel.id !== panelId;
    });

    if (enfocar) objetivo.focus();
  }

  tabs.forEach((tab, indice) => {
    tab.addEventListener('click', () => activarPestana(tab, false));

    tab.addEventListener('keydown', (evento) => {
      let nuevo = indice;
      if (evento.key === 'ArrowRight') nuevo = (indice + 1) % tabs.length;
      else if (evento.key === 'ArrowLeft') nuevo = (indice - 1 + tabs.length) % tabs.length;
      else if (evento.key === 'Home') nuevo = 0;
      else if (evento.key === 'End') nuevo = tabs.length - 1;
      else return;

      evento.preventDefault();
      activarPestana(tabs[nuevo], true);
    });
  });
})();
