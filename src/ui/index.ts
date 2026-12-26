/** Game overlay: elapsed time and the top ten in the corner, then congratulations when Ziggy is found. */
import './hud.css';
import type { GameApi, GameState } from '../game/api';
import { changed, enteredStatus } from './diff';
import { createDisposer, el, setText } from './dom';
import { staticBuild } from './env';
import { formatTime } from './format';
import { createHiderCard, createPassCard, createTurnBadge } from './duoCards';
import { createHowToPlay } from './howToPlay';
import { createBoardModel } from './leaderboard/model';
import { createSideBoard } from './leaderboard/sideBoard';
import { rememberReducedMotion } from './preferences';
import { trackSafeInsets } from './safeInsets';
import type { HudContext, HudPart } from './types';
import { createWinCard } from './winCard';

export { hudSafeInsets, onHudSafeInsetsChange } from './safeInsets';
export type { HudRect, HudSafeInsets } from './safeInsets';

export interface HudHandle {
  dispose(): void;
}

function createAnnouncer(): { el: HTMLElement; announce(text: string): void } {
  const node = el('div', { className: 'fch-sr', attrs: { 'aria-live': 'polite', 'aria-atomic': 'true' } });
  let flip = false;
  return {
    el: node,
    announce(text: string): void {
      // a trailing invisible toggle makes repeated identical messages announce again
      flip = !flip;
      setText(node, flip ? text : `${text} `);
    },
  };
}

function syncRootFlags(hud: HTMLElement, prev: GameState | null, next: GameState): void {
  if (changed(prev, next, 'status')) hud.dataset['status'] = next.status;
  if (changed(prev, next, 'reducedMotion')) hud.dataset['reducedMotion'] = String(next.reducedMotion);
  if (changed(prev, next, 'paused')) hud.dataset['paused'] = String(next.paused);
}

export function mountHud(root: HTMLElement, api: GameApi): HudHandle {
  const disposer = createDisposer();
  const announcer = createAnnouncer();
  const ctx: HudContext = { api, disposer, announce: announcer.announce, rememberReducedMotion };
  const hud = el('div', { className: 'fch-hud', attrs: { 'data-status': 'loading' } });

  const timer = el('div', {
    className: 'fch-timer',
    text: '00:00',
    attrs: { role: 'timer', 'aria-label': 'Elapsed time', 'aria-live': 'off' },
  });
  // Game time advances without emitting state changes every frame.
  const refreshClock = (): void => setText(timer, formatTime(api.getState().elapsedMs));
  const clock = window.setInterval(refreshClock, 250);
  disposer.add(() => window.clearInterval(clock));
  const board = createBoardModel(undefined, { offline: staticBuild });
  const side = createSideBoard(board);
  disposer.add(side.dispose);
  /* the clock with the top ten under it, in the top right corner */
  const corner = el('div', { className: 'fch-corner' }, [timer, side.el]);
  /* a static build has no /api/leaderboard, so the corner board is left out to keep the frame clean */
  if (staticBuild) side.el.hidden = true;
  const win = createWinCard(ctx, board);
  const howTo = createHowToPlay(ctx);
  const hider = createHiderCard(ctx);
  const passer = createPassCard(ctx);
  const turnBadge = createTurnBadge(ctx);
  const parts: readonly HudPart[] = [howTo, hider, passer, turnBadge, win];

  hud.append(
    corner,
    turnBadge.el,
    howTo.el,
    hider.el,
    passer.el,
    win.el,
    announcer.el,
  );
  root.appendChild(hud);

  let prev: GameState | null = null;
  const render = (next: GameState): void => {
    if (next === prev) return;
    syncRootFlags(hud, prev, next);
    refreshClock();
    /* a puzzle has started: show the current top ten (the win card refreshes it again later) */
    if (!staticBuild && enteredStatus(prev, next, 'playing')) {
      board.startRun();
      void board.refresh();
    }
    parts.forEach((p) => p.update(prev, next));
    prev = next;
  };

  /* The game always starts fully animated. It used to switch itself to reduced motion from the
   * operating system's "reduce motion" setting, but this overlay has no control to switch it back,
   * so on such machines the whole crowd simply stood frozen. */
  render(api.getState());
  disposer.add(api.subscribe(render));
  disposer.add(trackSafeInsets(hud));

  return {
    dispose(): void {
      disposer.dispose();
      hud.remove();
    },
  };
}
