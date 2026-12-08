/** ng-test-recorder/testing · reproducción de tests grabados en Jest. */
export interface PlayOptions {
  /** __dirname del spec generado (desde ahí se busca angular.json). */
  dir: string;
  /** Configuración de build con la que se sirvió la app al grabar. */
  buildConfiguration?: string | null;
  /** Proyecto de angular.json. */
  project?: string | null;
  /** Clases y tokens que importa el spec, por nombre o por «src#nombre». */
  classes?: () => Record<string, unknown>;
  /** async/await nativo en la compilación del proyecto. */
  nativeAsync?: boolean;
  /** Resto de opciones: checkpoints, unmatchedRequests, newErrors, remotes, trace, testTimeout… */
  config?: {
    checkpoints?: 'strict' | 'warn' | 'off';
    unmatchedRequests?: 'fail' | 'warn';
    newErrors?: 'fail' | 'warn';
    logWarnings?: boolean;
    echoAppErrors?: boolean;
    trace?: boolean;
    testTimeout?: number;
    allowNativeAsync?: boolean;
    remotes?: Record<string, string>;
    mainFile?: string | null;
  };
}
/** Reproduce una grabación dentro del test de Jest en curso. Falla con el paso exacto si diverge. */
export declare function playRecording(rec: unknown, options: PlayOptions): Promise<void>;
/** Reproduce la grabación en Chrome real, con la app compilada por su propio build. */
export declare function playInChrome(files: { json: string; code?: string }, options: { dir: string; target: string; browser?: string }): Promise<void>;
export declare const DEFAULTS: Required<NonNullable<PlayOptions['config']>>;
