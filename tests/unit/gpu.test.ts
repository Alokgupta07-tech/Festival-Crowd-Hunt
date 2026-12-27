import { afterEach, describe, expect, it, vi } from 'vitest';
import { GRAPHICS_ADVICE, GraphicsUnavailableError, isGraphicsError, reloadUrl, suggestedQuality, webglSupport } from '../../src/render/gpu';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('what counts as a graphics failure', () => {
  it('recognises a browser that refuses to make a context', () => {
    expect(isGraphicsError(new Error('Error creating WebGL context.'))).toBe(true);
    expect(isGraphicsError(new Error('THREE.WebGLRenderer: A WebGL context could not be created.'))).toBe(true);
  });

  it('recognises a context that went away', () => {
    expect(isGraphicsError(new Error('CONTEXT_LOST_WEBGL: loseContext: context lost'))).toBe(true);
  });

  it('recognises our own typed error', () => {
    expect(isGraphicsError(new GraphicsUnavailableError('no context'))).toBe(true);
  });

  it('leaves ordinary failures alone, so they still read as bugs', () => {
    expect(isGraphicsError(new Error('seed mismatch: expected 10700 people'))).toBe(false);
    expect(isGraphicsError('something else entirely')).toBe(false);
  });

  it('carries advice that names the settings a player has to change', () => {
    const error = new GraphicsUnavailableError('no context');
    expect(error.advice).toBe(GRAPHICS_ADVICE);
    expect(error.name).toBe('GraphicsUnavailableError');
    expect(GRAPHICS_ADVICE).toMatch(/graphics acceleration/i);
    expect(GRAPHICS_ADVICE).toMatch(/Firefox/);
  });
});

describe('the reload we offer after trouble', () => {
  it('adds the light quality without touching anything else', () => {
    vi.stubGlobal('location', { href: 'https://festival.example/mp.html?name=Ziggy' });
    expect(reloadUrl('low')).toBe('https://festival.example/mp.html?name=Ziggy&quality=low');
  });

  it('drops a quality that is already in the address', () => {
    vi.stubGlobal('location', { href: 'https://festival.example/index.html?quality=high' });
    expect(reloadUrl(null)).toBe('https://festival.example/index.html');
  });
});

describe('the quality a device starts on', () => {
  const device = (options: { width?: number; height?: number; coarse?: boolean; memory?: number; cores?: number }) => {
    vi.stubGlobal('window', {
      innerWidth: options.width ?? 1440,
      innerHeight: options.height ?? 900,
      matchMedia: (query: string) => ({ matches: query.includes('coarse') ? Boolean(options.coarse) : false }),
    });
    vi.stubGlobal('navigator', { deviceMemory: options.memory ?? 8, hardwareConcurrency: options.cores ?? 8 });
  };

  it('starts a desktop on the medium tier', () => {
    device({});
    expect(suggestedQuality()).toBe('medium');
  });

  it('starts a phone light, because a GPU that runs out of memory never renders a slow frame to adapt to', () => {
    device({ width: 390, height: 844, coarse: true, memory: 4, cores: 4 });
    expect(suggestedQuality()).toBe('low');
  });

  it('starts a small window light even with a mouse', () => {
    device({ width: 640, height: 480 });
    expect(suggestedQuality()).toBe('low');
  });

  it('starts a 4-core laptop light', () => {
    device({ cores: 4 });
    expect(suggestedQuality()).toBe('low');
  });

  it('never assumes a browser it cannot read', () => {
    vi.stubGlobal('window', undefined);
    vi.stubGlobal('navigator', undefined);
    expect(suggestedQuality()).toBe('medium');
  });
});

describe('probing for WebGL', () => {
  it('reports none rather than throwing when there is no canvas to ask', () => {
    expect(webglSupport()).toBe('none');
  });

  it('hands the probe context straight back instead of keeping it', () => {
    let lost = 0;
    const gl = { getExtension: () => ({ loseContext: () => void (lost += 1) }) };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => gl }) });
    expect(webglSupport()).toBe('webgl');
    expect(lost).toBe(1);
  });

  it('knows WebGL2 from WebGL1', () => {
    const gl = { createVertexArray: () => null, getExtension: () => null };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => gl }) });
    expect(webglSupport()).toBe('webgl2');
  });
});
