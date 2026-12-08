/*
 * ng-test-recorder · tema visual común (lenguaje de angular.dev)
 * ------------------------------------------------------------------
 * Colores, fuentes y piezas que comparten el panel, la barra de grabación, los selectores y el
 * reproductor. Cada uno vive en su Shadow DOM e incluye `__ngtrTheme.css` al principio de su
 * <style>. Sigue el tema claro/oscuro del sistema. Las fuentes «ngtr …» las carga bridge.js.
 */
(function (root) {
  'use strict';
  if (root.__ngtrTheme) return;
  var css = `
:host {
  all: initial;
  --bg: light-dark(white, oklch(16.93% .004 285.95));
  --c1: light-dark(oklch(19.37% .006 300.98), oklch(98.81% 0 0));
  --c3: light-dark(oklch(36.98% .014 302.71), oklch(84.01% .009 308.34));
  --c4: light-dark(oklch(54.84% .023 304.99), oklch(70.9% .015 304.04));
  --c5: light-dark(oklch(84.01% .009 308.34), oklch(54.84% .023 304.99));
  --c6: light-dark(oklch(91.75% .004 301.42), oklch(36.98% .014 302.71));
  --c7: light-dark(oklch(97.12% .002 325.59), oklch(25.16% .008 308.11));
  --c8: light-dark(oklch(98.81% 0 0), oklch(19.37% .006 300.98));
  --blue: light-dark(oklch(51.01% .274 263.83), color-mix(in srgb, oklch(51.01% .274 263.83), white 60%));
  --violet: light-dark(oklch(53.18% .28 296.97), color-mix(in srgb, oklch(53.18% .28 296.97), white 70%));
  --french: light-dark(oklch(47.66% .246 305.88), color-mix(in srgb, oklch(47.66% .246 305.88), white 70%));
  --pink: light-dark(oklch(69.02% .277 332.77), color-mix(in srgb, oklch(69.02% .277 332.77), white 70%));
  --hot-pink: light-dark(oklch(59.91% .239 8.14), color-mix(in srgb, oklch(59.91% .239 8.14), white 70%));
  --hot-red: light-dark(oklch(61.42% .238 15.34), color-mix(in srgb, oklch(61.42% .238 15.34), white 70%));
  --orange: light-dark(oklch(63.32% .24 31.68), color-mix(in srgb, oklch(63.32% .24 31.68), white 60%));
  --green: light-dark(oklch(48% .16 145), color-mix(in srgb, oklch(48% .16 145), white 65%));
  --cyan: light-dark(oklch(67.05% .1206 181.34), color-mix(in srgb, oklch(67.05% .1206 181.34), white 65%));
  --super-green: light-dark(oklch(79.12% .257 155.13), color-mix(in srgb, oklch(79.12% .257 155.13), white 70%));
  --error: light-dark(oklch(52% .22 20), color-mix(in srgb, oklch(61.42% .238 15.34), white 70%));
  --warn: light-dark(oklch(50% .13 60), oklch(82% .13 75));
  --subtle: light-dark(color-mix(in srgb, oklch(51.01% .274 263.83) 5%, white), color-mix(in srgb, oklch(51.01% .274 263.83) 14%, oklch(19.37% .006 300.98)));
  --g-brand: var(--orange) 0%, var(--pink) 50%, var(--violet) 100%;
  /* marco y resaltados sobre la app: vivos siempre, no dependen del tema */
  --g-vivid: oklch(63.32% .24 31.68), oklch(69.02% .277 332.77), oklch(53.18% .28 296.97);
  --g-pink: linear-gradient(90deg, var(--pink), var(--violet));
  --sans: "ngtr Inter", "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --tight: "ngtr Inter Tight", "ngtr Inter", "Inter", ui-sans-serif, system-ui, "Segoe UI", sans-serif;
  --mono: "ngtr DM Mono", ui-monospace, "Cascadia Mono", Consolas, monospace;
}
:host > * { color-scheme: light dark; }
/* superficie flotante: barras, etiquetas y resultados */
.surface { box-sizing: border-box; border: 1px solid var(--c6); border-radius: 4px; background: var(--bg); color: var(--c1); font: 500 14px/1.5 var(--sans); letter-spacing: -.01em; box-shadow: 10px 4px 40px rgb(0 0 0 / .12), 0 0 10px rgb(0 0 0 / .1); }
.surface small { font-size: 12.5px; font-weight: 400; color: var(--c4); }
.surface code, .surface kbd { padding: 0 .3rem; border-radius: 4px; background: var(--subtle); color: var(--hot-pink); font: 400 12.5px/1.5 var(--mono); }
.surface kbd { border: 1px solid var(--c5); background: none; color: var(--c1); }
/* botón con borde degradado que gira al pasar el ratón */
.gbtn { --ngtr-angle: 90deg; padding: 6px 14px; border: 1px solid transparent; border-radius: 4px; color: var(--c1); font: 600 13px/1.4 var(--sans); letter-spacing: -.01em; white-space: nowrap; cursor: pointer; background: linear-gradient(var(--bg), var(--bg)) padding-box, linear-gradient(var(--ngtr-angle), var(--g-brand)) border-box; }
.gbtn:hover { background: linear-gradient(color-mix(in srgb, var(--pink) 10%, var(--bg)), color-mix(in srgb, var(--pink) 10%, var(--bg))) padding-box, linear-gradient(var(--ngtr-angle), var(--g-brand)) border-box; animation: ngtr-spin-gradient 4s linear infinite; }
.gbtn:focus-visible { outline: 2px solid var(--violet); outline-offset: 2px; }
/* recuadro que resalta un elemento de la app */
.mark { position: fixed; box-sizing: border-box; pointer-events: none; border: 2px solid oklch(53.18% .28 296.97); border-radius: 4px; background: oklch(53.18% .28 296.97 / .09); box-shadow: 0 0 0 1px rgb(255 255 255 / .8); }
@keyframes ngtr-spin-gradient { to { --ngtr-angle: 450deg; } }
@media (forced-colors: active) { .gbtn { border-color: ButtonText; } }
@media (prefers-reduced-motion: reduce) { .gbtn:hover { animation: none; } }
`;
  Object.defineProperty(root, '__ngtrTheme', { value: { css: css }, configurable: true, enumerable: false });
})(typeof window !== 'undefined' ? window : self);
