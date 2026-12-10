# ng-test-recorder

Graba lo que haces en tu aplicación Angular y lo convierte en un **test de Jest que lo reproduce
exactamente**. Cada test se ejecuta con el Jest de tu proyecto **antes de guardarse**: solo se guarda
si pasa y, si no, el panel te dice en qué paso y por qué.

Versión **15.x** para **Angular 15** (el número principal sigue al de Angular).

## Instalar

```bash
npm install -D github:benjadw/ng-test-recorder-angular
npx ng generate ng-test-recorder:ng-add
```

Si el workspace tiene varias aplicaciones, indica cuál: `npx ng generate ng-test-recorder:ng-add --project mi-app`.
Puedes volver a lanzarlo para cambiar las respuestas: conserva el resto de la configuración.

El instalador pregunta:

1. con qué configuración de `ng serve` quieres grabar (`development`, `mock`…);
2. en qué carpeta se guardan los tests (`src/ng-test-recorder/recordings`);
3. qué navegador se abre: **Chrome for Testing** (recomendado; se descarga la primera vez) o tu Chrome
   instalado (con un perfil propio para grabar);
4. si hay comandos que deban arrancar a la vez que la app (p. ej. un backend simulado);
5. si Chrome necesita argumentos extra (p. ej. `--disable-web-security`);
6. si el proyecto no tiene Jest, si lo instala y configura con `jest-preset-angular`.

Y deja configurado:

- el target `record` en `angular.json` (builder `ng-test-recorder:record`);
- el script `npm run test:record` en `package.json`;
- `"target": "ES2016"` en `tsconfig.spec.json` (zone.js no puede seguir `async/await` nativo);
- `fake-indexeddb` si tu app usa IndexedDB (jsdom no la tiene);
- `/.ngtr/` en `.gitignore`.

## Grabar un test

```bash
npm run test:record
```

1. Se arranca tu app con `ng serve` (instrumentado) y se abre el navegador con el panel.
2. **Preparar**: inicia sesión, deja los datos como quieras… Elige qué grabar: **toda la aplicación**
   o **un componente** (haz clic sobre él).
3. **Grabar**: se toma una foto completa del estado, la página se recarga y se graba todo.
   Detén con `Alt+Shift+R` en la página o con Intro en la terminal. La barra «GRABANDO» no estorba:
   los clics la atraviesan y se oculta al pasar el ratón por encima.
4. **Resultado**: añade comprobaciones sobre elementos HTML o propiedades de componentes.
5. **Generar test**: se escribe el test, se ejecuta con tu Jest y, si pasa, queda en la carpeta de
   grabaciones. Si no pasa, ves el informe y puedes volver a comprobarlo, guardarlo como pendiente
   (`.rec.pending.ts`, Jest no lo ejecuta) o descartarlo.

Cierra el navegador (o `Ctrl+C`) para terminar. Si cierras el panel, el botón flotante
**ng test recorder** (abajo a la derecha) lo vuelve a abrir.

## Qué se genera

```
src/ng-test-recorder/recordings/
  alta-de-tarea.rec.spec.ts   ← test legible: importa tus clases reales y llama al motor
  alta-de-tarea.rec.json      ← lo grabado: red, línea de tiempo, huellas del DOM, estado…
```

```ts
import { playRecording } from 'ng-test-recorder/testing';

describe('ng-test-recorder', () => {
  it("Buscador: filtros y microfrontend", () => playRecording(require("./buscador.rec.json"), {
    dir: __dirname,
    project: "mi-app",
    buildConfiguration: "development",
    nativeAsync: (async () => 0).constructor.name === 'AsyncFunction',
    classes: () => ({
      "./src/app/search/search-panel.component.ts#SearchPanelComponent":
        (require("../../app/search/search-panel.component") as typeof import("../../app/search/search-panel.component")).SearchPanelComponent,
      // …el módulo que lo declara y los servicios de su frontera
    })
  }), 180000);
});
```

Se ejecutan con el resto de tus tests (`npx jest`, `npm test`).

### Tests en Chrome

Jest no usa un navegador, sino jsdom, una imitación. Si ahí no se puede reproducir lo grabado
(microfrontends cargados de ciertas formas, canvas, librerías que Jest no sabe leer…), el test se
genera y se comprueba **en Chrome de verdad, sin ventana**. No tienes que elegir nada: el panel te
avisa. Sigue siendo un test de Jest, pero:

- compila tu app con su target `build` (solo si ha cambiado algo; se guarda en `.ngtr/build/`);
- añade `alta-de-tarea.rec.code.gz`, el código de los microfrontends tal y como se sirvió al grabar:
  el test no usa la red ni necesita el remoto arrancado;
- se salta los ratos en los que no pasa nada; si así no coincide, lo repite a la velocidad grabada;
- en integración continua hace falta Chrome (si no hay, se descarga Chrome for Testing).

## Cómo funciona

- **Build instrumentado**: el builder arranca tu propio target `serve`, sea cual sea su builder, con un
  plugin de webpack que no toca tu código: registra, en el navegador, el fichero y el export de cada valor
  (clases, tokens…) y qué `inject()` hace cada clase. Así el test importa exactamente lo que se usó,
  sin heurísticas, también con clases ES2022 y librerías de `node_modules`.
- **Modo aplicación**: el test arranca tu app completa (`main.ts`) en jsdom sobre un reloj virtual y
  reproduce red, tiempo, eventos y no determinismo tal y como ocurrieron.
- **Modo componente**: monta solo el componente con `TestBed` y su módulo; los servicios de la
  frontera (app y librerías propias) se sustituyen por dobles que responden con lo grabado; los
  tokens reciben el valor grabado.
- **Microfrontends (Module Federation)**: el código que no ejecuta el webpack del proyecto es
  externo. En jsdom, sus web components se definen como dobles en el instante grabado y su interior es
  opaco en las comparaciones. En Chrome se ejecuta su código, el que se guardó al grabar.
- **Foto del estado**: al pulsar Grabar se capturan por CDP localStorage, sessionStorage, cookies
  (también HttpOnly), **IndexedDB** (esquema y registros), **Cache Storage**, service workers,
  permisos, historial, zona horaria, idioma, viewport, pantalla… El test lo restaura y **comprueba
  que quedó igual antes de reproducir** («el estado inicial no se pudo calcar: …»).
- **Huellas del DOM**: antes de cada interacción se compara la pantalla con la grabada; si algo
  diverge, el test falla indicando el paso.

## Opciones del target `record`

| Opción | Por defecto | |
| --- | --- | --- |
| `serveTarget` | — | `proyecto:serve[:configuración]` con el que se graba |
| `recordingsDir` | `src/ng-test-recorder/recordings` | carpeta de los tests |
| `browser` | `cft` | `cft` (Chrome for Testing) o `chrome` (el instalado, con perfil propio) |
| `lang` | idioma del sistema | idioma del panel: es, en, fr, it, de, ja, zh_CN |
| `startPath` | `/` | ruta que se abre al empezar |
| `commands` | `[]` | comandos que arrancan a la vez (y se paran al terminar) |
| `chrome` | `false` | generar todos los tests directamente para Chrome |
| `jestConfig` | el que encuentre Jest | configuración de Jest para comprobar los tests |
| `remotes` | `{}` | código de cada microfrontend, solo si un test necesita su código real |
| `browserArgs` | `[]` | argumentos extra para Chrome, también en los tests en Chrome (p. ej. `["--disable-web-security"]`) |
| `profile` | `~/.cache/ng-test-recorder/…` | perfil del navegador (los inicios de sesión se conservan) |

## Requisitos

- Angular 15 con webpack: `@angular-devkit/build-angular`, `ngx-build-plus` o `@angular-builders/custom-webpack`.
- Jest 28/29 con `jest-preset-angular` 12/13 (lo instala `ng add` si falta).
- Node 18.10 o superior.

## Límites conocidos

- No se simulan las peticiones que hacen los web workers y service workers, ni WebRTC.
- No se graban las ventanas emergentes ni otras pestañas.
- Nx: el instalador necesita `angular.json`; con `project.json` no está soportado.
- Un test en Chrome usa el microfrontend del día de la grabación: si cambia, hay que volver a grabar.
- Los JSON contienen lo que viajó por la red y lo que se tecleó: usa usuarios de prueba.

## Licencia

[MIT](LICENSE). Las fuentes incluidas (Inter, Inter Tight y DM Mono) tienen licencia OFL: sus textos están en
`browser/fonts/`.
