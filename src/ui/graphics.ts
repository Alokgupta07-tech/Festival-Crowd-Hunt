/**
 * The two pieces of UI that graphics failures need.
 *
 * `graphicsCard` — the town cannot be drawn at all (no context, or the browser has blocked new ones).
 * Replaces the page with something readable, plus the one or two things a player can do about it.
 *
 * `graphicsBanner` — a context was lost while playing and may come back. A single line at the top,
 * a Reload button, and it stands down by itself when the browser restores the context.
 *
 * Both are plain DOM with inline styles, matching what `index.html`'s failure card already does, so
 * they work on the static build with no stylesheet and no build step involved.
 */
import { GRAPHICS_ADVICE } from '../render/gpu';

const PALETTE = {
  ink: '#5B4038',
  paper: '#F7F3EE',
  line: '#D9B8A8',
  accent: '#F28B82',
  accentInk: '#3E2C2A',
  warn: '#FBE3C8',
} as const;

export interface GraphicsCardOptions {
  readonly title: string;
  readonly detail: string;
  readonly advice?: string;
  readonly primary?: { readonly label: string; readonly run: () => void };
  readonly secondaryHref?: { readonly label: string; readonly href: string };
}

/** Take over the screen for a failure the player has to know about. */
export function graphicsCard(options: GraphicsCardOptions): void {
  const existing = document.querySelector('.fch-gfx-card');
  existing?.remove();

  const card = document.createElement('div');
  card.className = 'fch-gfx-card';
  card.setAttribute('role', 'alert');
  card.style.cssText = [
    'position:fixed', 'inset:0', 'display:grid', 'place-items:center', 'z-index:2147483000',
    'background:#EEF3F4', 'padding:24px', 'overflow:auto',
  ].join(';');

  const panel = document.createElement('div');
  panel.style.cssText = [
    'max-width:min(520px,92vw)', 'padding:22px 24px', 'border-radius:18px',
    `background:${PALETTE.paper}`, `border:1px solid ${PALETTE.line}`,
    'box-shadow:0 12px 34px rgba(91,64,56,.18)',
    'font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif', `color:${PALETTE.ink}`,
  ].join(';');

  const heading = document.createElement('h1');
  heading.textContent = options.title;
  heading.style.cssText = 'margin:0 0 10px;font-size:20px;line-height:1.25;letter-spacing:-.01em';

  const detail = document.createElement('p');
  detail.textContent = options.detail;
  detail.style.cssText = 'margin:0 0 12px';

  panel.append(heading, detail);

  const advice = options.advice ?? GRAPHICS_ADVICE;
  if (advice) {
    const help = document.createElement('p');
    help.textContent = advice;
    help.style.cssText = `margin:0 0 16px;padding:12px 14px;border-radius:12px;background:${PALETTE.warn};font-size:13.5px;line-height:1.5`;
    panel.append(help);
  }

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;align-items:center';

  if (options.primary) {
    const primary = options.primary;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = primary.label;
    button.style.cssText = `font:inherit;font-weight:600;padding:10px 18px;border-radius:999px;border:0;background:${PALETTE.accent};color:${PALETTE.accentInk};cursor:pointer`;
    button.addEventListener('click', primary.run);
    actions.append(button);
    button.focus();
  }

  if (options.secondaryHref) {
    const link = document.createElement('a');
    link.textContent = options.secondaryHref.label;
    link.href = options.secondaryHref.href;
    link.style.cssText = `font:inherit;color:${PALETTE.ink};text-decoration:underline;text-underline-offset:2px`;
    actions.append(link);
  }

  if (actions.childElementCount > 0) panel.append(actions);
  card.append(panel);
  document.body.append(card);
}

export interface GraphicsBanner {
  /** "the context went away" — stays up until the context comes back or the player reloads */
  lost(message?: string): void;
  /** "we are drawing again" — hides the banner on its own */
  restored(): void;
  hide(): void;
}

/** The thin bar for transient graphics trouble. Mounted once, does nothing until it is needed. */
export function graphicsBanner(onReload: () => void): GraphicsBanner {
  const bar = document.createElement('div');
  bar.className = 'fch-gfx-banner';
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-live', 'polite');
  bar.hidden = true;
  bar.style.cssText = [
    'position:fixed', 'left:50%', 'top:14px', 'transform:translateX(-50%)', 'z-index:2147482000',
    'display:flex', 'gap:12px', 'align-items:center', 'max-width:min(560px,92vw)',
    'padding:10px 14px', 'border-radius:999px', `background:${PALETTE.paper}`,
    `border:1px solid ${PALETTE.line}`, 'box-shadow:0 8px 22px rgba(91,64,56,.16)',
    'font:14px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif', `color:${PALETTE.ink}`,
  ].join(';');

  const text = document.createElement('span');
  const reload = document.createElement('button');
  reload.type = 'button';
  reload.textContent = 'Reload';
  reload.style.cssText = `font:inherit;font-weight:600;padding:5px 12px;border-radius:999px;border:0;background:${PALETTE.accent};color:${PALETTE.accentInk};cursor:pointer;flex:none`;
  reload.addEventListener('click', onReload);
  bar.append(text, reload);
  document.body.append(bar);

  let restoredTimer = 0;
  return {
    lost(message = 'The graphics context was reset.') {
      window.clearTimeout(restoredTimer);
      text.textContent = `${message} Reload to carry on.`;
      bar.hidden = false;
    },
    restored() {
      text.textContent = 'Graphics restored.';
      bar.hidden = false;
      window.clearTimeout(restoredTimer);
      restoredTimer = window.setTimeout(() => {
        bar.hidden = true;
      }, 2500);
    },
    hide() {
      window.clearTimeout(restoredTimer);
      bar.hidden = true;
    },
  };
}
