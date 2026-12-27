/**
 * The opening card. It explains the controls and lets the players choose solo play or a
 * two-player pass & play round (one hides, one searches). Until the players press Start the clock
 * waits and the town cannot be moved or clicked, so reading the card costs no time and nobody can
 * search with the clock stopped.
 */
import type { GameMode, GameState } from '../game/api';
import { button, el, setAttr, setHidden } from './dom';
import { enteredStatus } from './diff';
import type { HudContext, HudPart } from './types';

/* how to play only: the outfit (the character is invented, so players must be told what to look
 * for) and the controls — never a word about where he is */
const STEPS: readonly string[] = [
  'Ziggy is hiding somewhere in the crowd.',
  'Drag to look around the town. You can also scroll or use the arrow keys.',
  'Click him when you spot him. The fastest times go on the leaderboard.',
];

const MODES: readonly { readonly value: GameMode; readonly label: string; readonly note: string }[] = [
  { value: 'solo', label: 'Solo', note: 'search on your own' },
  { value: 'duo', label: '2 players', note: 'one hides, one searches' },
];

export function createHowToPlay(ctx: HudContext): HudPart {
  let chosen: GameMode = 'solo';
  const modeButtons = MODES.map((m) => {
    const b = button({
      className: 'fch-mode',
      label: `${m.label} — ${m.note}`,
      onClick: () => {
        chosen = m.value;
        modeButtons.forEach((other) => setAttr(other, 'aria-pressed', String(other.dataset['value'] === chosen)));
      },
    });
    b.dataset['value'] = m.value;
    b.append(el('span', { className: 'fch-mode-title', text: m.label }), el('span', { className: 'fch-mode-note', text: m.note }));
    setAttr(b, 'aria-pressed', String(m.value === chosen));
    return b;
  });
  const modeGroup = el('div', { className: 'fch-modes', attrs: { role: 'group', 'aria-label': 'Players' } }, modeButtons);

  const start = el('button', { className: 'fch-btn fch-btn-primary fch-howto-start', text: 'Start', attrs: { type: 'button' } });
  /* Offered only by a server that answers /api/mp/config: the published static site has no server,
   * so nothing there links to a page that could not work. */
  const online = el('a', { className: 'fch-howto-online', text: 'Or play online with a friend', attrs: { href: './mp.html' } });
  online.hidden = true;
  void import('../mp/session')
    .then((m) => m.multiplayerAvailable())
    .then((available) => {
      online.hidden = !available;
    })
    .catch(() => undefined);
  /* the classic outfit, straight from the disguise list solo play always uses */
  const classic = ctx.api.disguiseOptions[0]?.blurb ?? 'a red-and-white hooped shirt and a bobble hat';
  const card = el('div', { className: 'fch-howto-card', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fch-howto-title' } }, [
    el('h2', { className: 'fch-howto-title', text: 'Find Ziggy', attrs: { id: 'fch-howto-title' } }),
    el('ol', { className: 'fch-howto-steps' }, STEPS.map((text) => el('li', { text }))),
    el('p', { className: 'fch-howto-look' }, [el('strong', { text: 'Look for: ' }), document.createTextNode(`${classic}.`)]),
    modeGroup,
    el('p', { className: 'fch-howto-clock', text: 'The clock starts when you press Start.' }),
    start,
    online,
  ]);
  /* the layer covers the whole screen so the town underneath cannot be dragged or clicked */
  const root = el('div', { className: 'fch-howto-root' }, [card]);
  root.hidden = true;
  let shown = false;
  /* hold the game from the outset, not from the first frame the card appears on: the clock must
   * read exactly zero when Start is pressed */
  ctx.api.setWaiting(true);

  start.addEventListener('click', () => {
    setHidden(root, true);
    /* duo play opens on player 1's hiding card instead of the clock */
    if (chosen === 'duo') {
      ctx.api.setMode('duo');
      ctx.api.setWaiting(true);
      ctx.announce('Player 1: hide Ziggy. Pick an outfit, a part of town and a style.');
      return;
    }
    ctx.api.setMode('solo');
    ctx.api.setWaiting(false);
    ctx.announce('The clock is running. Find Ziggy.');
  });

  return {
    el: root,
    update(prev: GameState | null, next: GameState): void {
      /* once per visit, the first time a round is ready (a duo round opens on the hiding step) */
      if (shown) return;
      if (!enteredStatus(prev, next, 'playing') && !enteredStatus(prev, next, 'hiding')) return;
      shown = true;
      setHidden(root, false);
      start.focus({ preventScroll: true });
    },
  };
}
