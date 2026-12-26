/** The only completion UI: congratulations, the time, a share link and the save-my-time form. */
import { formatRunTime } from '../../shared/leaderboard';
import type { GameState } from '../game/api';
import { el, setAttr, setHidden, setText } from './dom';
import { staticBuild } from './env';
import { enteredStatus } from './diff';
import type { BoardModel } from './leaderboard/model';
import { createLeaderboardPanel } from './leaderboard/panel';
import { shareUrl } from './share';
import type { HudContext, HudPart } from './types';

export function createWinCard(ctx: HudContext, model: BoardModel): HudPart {
  const message = el('p', { className: 'fch-congrats', text: 'Congrats!' });
  const time = el('p', { className: 'fch-win-time' });
  /* two-player rounds: who won, where he was and what he wore */
  const verdict = el('p', { className: 'fch-win-verdict' });
  const again = el('button', { className: 'fch-btn fch-btn-primary', text: 'Play again', attrs: { type: 'button' } });
  again.addEventListener('click', () => ctx.api.newPuzzle());
  const share = el('a', {
    className: 'fch-btn fch-btn-dark fch-share',
    text: 'Share on X',
    attrs: { target: '_blank', rel: 'noopener noreferrer', href: 'https://x.com/intent/post' },
  });
  const board = createLeaderboardPanel(model, ctx.announce);
  ctx.disposer.add(board.dispose);
  /* a static build has no server to save to: say so once, calmly, instead of offering a form that
   * cannot work */
  const offline = el('p', {
    className: 'fch-win-note',
    text: 'This copy runs without a server, so the time is not shared. Run the Node server (see Deploy in the README) for a shared top ten.',
  });
  const card = el('div', { className: 'fch-win-card', attrs: { role: 'dialog', 'aria-label': 'You found Ziggy' } }, [
    message,
    time,
    verdict,
    staticBuild ? offline : board.el,
    again,
    share,
  ]);
  const root = el('div', { className: 'fch-win-root' }, [card]);
  root.hidden = true;

  return {
    el: root,
    update(prev: GameState | null, next: GameState): void {
      setHidden(root, next.status !== 'won');
      if (!enteredStatus(prev, next, 'won')) return;
      const found = formatRunTime(next.elapsedMs);
      setText(time, next.mode === 'duo' ? `Player 2 found him in ${found}` : `You found Ziggy in ${found}`);
      setAttr(share, 'href', shareUrl(next.elapsedMs, window.location.href));
      board.open({ timeMs: next.elapsedMs, wrongClicks: next.wrongClicks, seed: next.seed });
      if (next.mode === 'duo') {
        const disguise = ctx.api.disguiseOptions.find((d) => d.id === next.disguise)?.label ?? 'a disguise';
        const place = next.reveal ?? 'the crowd';
        const hiderWins = next.elapsedMs > 60_000;
        setText(verdict, hiderWins ? `Player 1 wins — he was hidden in ${place} as ${disguise}, and it took over a minute to find him.` : `Player 2 wins — he was hidden in ${place} as ${disguise}. Fast eyes!`);
        ctx.announce(`${hiderWins ? 'Player 1 wins.' : 'Player 2 wins.'} He was hidden in ${place}.`);
      } else {
        setText(verdict, '');
        ctx.announce(`Congrats! You found Ziggy in ${found}.`);
      }
    },
  };
}
