/**
 * WebGL availability, and what to do when the browser takes the context away.
 *
 * Two different failures live behind the browser's "A WebGL context could not be created" message:
 *
 *  1. The browser will not give the page a context at all — hardware acceleration is off, the GPU is
 *     blocklisted, or (the case this file exists for) the tab lost contexts often enough that Chrome
 *     has stopped handing out new ones for the page. It reads "Web page caused context loss and was
 *     blocked". Nothing in the game can fix that from inside; the page has to say so in words a player
 *     can act on, instead of leaving a white screen and a console error.
 *  2. A context that existed was lost and may come back (`webglcontextlost` / `webglcontextrestored`).
 *     three re-initialises its own GL state on restore, so the game only has to stop drawing, tell the
 *     player, and pick the frame loop back up.
 *
 * Kept free of three and of the DOM-heavy UI on purpose: `src/ui/graphics.ts` draws the words, this
 * file decides what happened.
 */

/** Steps that genuinely fix a blocked context. Written for a player, not a developer. */
export const GRAPHICS_ADVICE =
  'Chrome and Edge: Settings → System → turn on “Use graphics acceleration when available”, then restart the browser. ' +
  'Firefox: Settings → General → Performance → untick “Use recommended performance settings”, then tick “Use hardware acceleration”. ' +
  'If acceleration is already on, the tab has hit this browser’s limit on lost graphics contexts — close other 3D tabs, or open the festival in a new window.';

export class GraphicsUnavailableError extends Error {
  readonly advice: string;

  constructor(detail: string) {
    super(detail);
    this.name = 'GraphicsUnavailableError';
    this.advice = GRAPHICS_ADVICE;
  }
}

/**
 * Can this browser draw at all? Creating a context is the only honest test, and the probe's own
 * context is handed straight back so the real renderer does not queue up behind it.
 */
export function webglSupport(): 'webgl2' | 'webgl' | 'none' {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return 'none';
    const tier = typeof (gl as WebGL2RenderingContext).createVertexArray === 'function' ? 'webgl2' : 'webgl';
    (gl as WebGLRenderingContext).getExtension('WEBGL_lose_context')?.loseContext();
    return tier;
  } catch {
    return 'none';
  }
}

/**
 * A starting quality for a device we have never seen before.
 *
 * The adaptive controller can only react to slow frames, and a GPU that runs out of memory does not
 * render slow frames — the tab loses its context instead. So weak signals about the device are worth
 * reading up front: a phone, a small window, little RAM or few cores starts on the light tier (1x
 * pixel ratio, 1024 shadow map), and `?quality=medium|high` overrides it for anyone who wants more.
 */
export function suggestedQuality(): 'low' | 'medium' {
  try {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const small = Math.min(window.innerWidth || 1920, window.innerHeight || 1080) < 700;
    const littleRam = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
    const fewCores = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0 && nav.hardwareConcurrency <= 4;
    return coarse || small || littleRam || fewCores ? 'low' : 'medium';
  } catch {
    return 'medium';
  }
}

export interface ContextGuard {
  /** how many times this canvas has lost its context since the page loaded */
  readonly losses: number;
  dispose(): void;
}

export interface ContextHandlers {
  /** called after the context is lost; `losses` counts from 1 */
  readonly onLost?: (losses: number) => void;
  readonly onRestored?: () => void;
}

/**
 * Watch a canvas for context loss. `preventDefault` is what makes restoration possible at all, and
 * three adds its own listener for that — calling it again here is harmless and keeps this file
 * correct if the renderer is ever swapped out.
 */
export function installContextGuard(canvas: HTMLCanvasElement, handlers: ContextHandlers): ContextGuard {
  let losses = 0;
  const lost = (event: Event): void => {
    event.preventDefault();
    losses++;
    handlers.onLost?.(losses);
  };
  const restored = (): void => {
    handlers.onRestored?.();
  };
  canvas.addEventListener('webglcontextlost', lost, false);
  canvas.addEventListener('webglcontextrestored', restored, false);
  return {
    get losses(): number {
      return losses;
    },
    dispose(): void {
      canvas.removeEventListener('webglcontextlost', lost, false);
      canvas.removeEventListener('webglcontextrestored', restored, false);
    },
  };
}

/** Was this error the "no graphics here" kind? Used to choose between an error code and advice. */
export function isGraphicsError(error: unknown): boolean {
  if (error instanceof GraphicsUnavailableError) return true;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return /webgl|context could not be created|context lost|createVertexArray|getContext/i.test(message);
}

/** `?quality=low` is the reload we offer after a lost context: it halves the shadow map and the DPR. */
export function reloadUrl(quality: 'low' | null): string {
  const url = new URL(location.href);
  if (quality) url.searchParams.set('quality', quality);
  else url.searchParams.delete('quality');
  return url.toString();
}
