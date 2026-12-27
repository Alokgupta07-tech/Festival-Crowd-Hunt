/** The "more" popover menu: open/close, Escape, outside-click and focus return. */
import type { GameState } from '../game/api';
import { button, el, focusables, setAttr } from './dom';
import { icon } from './icons';
import {
  createLegendSection,
  createMotionSection,
  createPuzzleSection,
  createQualitySection,
} from './menuSections';
import type { HudContext, HudPart } from './types';

export interface MenuPart extends HudPart {
  toggle(): void;
  close(returnFocus: boolean): void;
  isOpen(): boolean;
}

export function createMenu(ctx: HudContext, anchor: HTMLButtonElement): MenuPart {
  const panel = el('div', {
    className: 'fch-menu fch-surface',
    attrs: { id: 'fch-menu', role: 'dialog', 'aria-modal': 'false', 'aria-label': 'More options' },
  });
  panel.hidden = true;

  const close = (returnFocus: boolean): void => {
    if (panel.hidden) return;
    panel.hidden = true;
    setAttr(anchor, 'aria-expanded', 'false');
    if (returnFocus) anchor.focus();
  };
  const open = (): void => {
    panel.hidden = false;
    setAttr(anchor, 'aria-expanded', 'true');
    const first = focusables(panel)[0];
    first?.focus();
  };
  const toggle = (): void => (panel.hidden ? open() : close(true));

  const closeBtn = button({
    className: 'fch-btn fch-btn-icon fch-btn-plain fch-menu-close',
    label: 'Close menu',
    icon: icon('close'),
    onClick: () => close(true),
  });
  const parts: HudPart[] = [
    createMotionSection(ctx),
    createQualitySection(ctx),
    createPuzzleSection(ctx, () => close(true)),
  ];
  /* Only offered when this server actually runs the multiplayer endpoints: no dead links on the
   * published static site, which has no server at all. */
  const online = el('div', { className: 'fch-menu-section' }, [
    el('p', { className: 'fch-menu-title', text: 'Play with someone' }),
    el('a', { className: 'fch-online-link', text: 'Play online — hide & seek vs a friend', attrs: { href: './mp.html' } }),
    el('p', { className: 'fch-menu-note', text: 'Opens the online hub: quick match, private rooms, avatars and coins.' }),
  ]);
  online.hidden = true;
  void import('../mp/session')
    .then((m) => m.multiplayerAvailable())
    .then((available) => {
      online.hidden = !available;
    })
    .catch(() => undefined);

  panel.append(
    el('div', { className: 'fch-menu-head' }, [el('p', { className: 'fch-menu-title', text: 'Options' }), closeBtn]),
    ...parts.map((p) => p.el),
    online,
    createLegendSection(),
  );

  ctx.disposer.listen(panel, 'keydown', (ev) => {
    if (ev instanceof KeyboardEvent && ev.key === 'Escape') {
      ev.stopPropagation();
      close(true);
    }
  });
  ctx.disposer.listen(document, 'pointerdown', (ev) => {
    const t = ev.target;
    if (panel.hidden || !(t instanceof Node)) return;
    if (!panel.contains(t) && !anchor.contains(t)) close(false);
  }, { capture: true });

  return {
    el: panel,
    toggle,
    close,
    isOpen: () => !panel.hidden,
    update(prev: GameState | null, next: GameState): void {
      parts.forEach((p) => p.update(prev, next));
    },
  };
}
