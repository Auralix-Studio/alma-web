/**
 * ALMA — Utilidades ligeras compartidas por las páginas estáticas.
 *
 * - Resalta bloques <pre><code class="language-alma"> con window.resaltarAlma
 *   (envuelve cada línea en <span class="linea"> cuando llevan [data-lineas]).
 * - Gestiona los botones de copiado [data-copy-target].
 */

(function () {
  'use strict';

  function resaltarBloquesAlma() {
    if (typeof window.resaltarAlma !== 'function') return;
    const bloques = document.querySelectorAll('pre code.language-alma');
    bloques.forEach((bloque) => {
      if (bloque.dataset.resaltado === '1') return;
      const html = window.resaltarAlma(bloque.textContent);
      bloque.innerHTML = bloque.hasAttribute('data-lineas')
        ? html.split('\n').map((linea) => `<span class="linea">${linea}</span>`).join('\n')
        : html;
      bloque.dataset.resaltado = '1';
    });
  }

  function configurarBotonesCopiar() {
    document.addEventListener('click', (evento) => {
      const btn = evento.target.closest && evento.target.closest('.btn-copy[data-copy-target]');
      if (!btn) return;
      const targetId = btn.getAttribute('data-copy-target');
      const targetEl = targetId ? document.getElementById(targetId) : null;
      if (!targetEl || !navigator.clipboard) return;

      const texto = (targetEl.textContent || '').trim();
      navigator.clipboard.writeText(texto).then(() => {
        const original = btn.innerHTML;
        btn.dataset.copiado = '1';
        btn.innerHTML = '<span>Copiado</span>';
        btn.style.borderColor = 'var(--status-success)';
        btn.style.color = 'var(--status-success)';
        const aviso = document.getElementById('copyLiveStatus');
        if (aviso) aviso.textContent = 'Comando copiado al portapapeles.';
        setTimeout(() => {
          btn.innerHTML = original;
          btn.style.borderColor = '';
          btn.style.color = '';
          delete btn.dataset.copiado;
        }, 1800);
      }).catch(() => {});
    });
  }

  resaltarBloquesAlma();
  configurarBotonesCopiar();
})();
