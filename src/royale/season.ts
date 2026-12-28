import {
  epoch,
  length,
  rankName,
  missions,
  achievements,
  passTier,
  freeTier,
  prize,
  type Season,
  type Board,
} from '../../shared/season';
import type { Socket } from 'socket.io-client';

const el = (id: string) => document.getElementById(id)!;
export function seasonPanel(client: Socket) {
  const dialog = el('season') as HTMLDialogElement;
  const send = (id: number, tier: number) => client.emit('pass', { id, tier });
  el('seasonOpen').onclick = () => {
    dialog.showModal();
    client.emit('seasonTable');
  };
  el('dismiss').onclick = () => dialog.close();
  client.on('disconnect', () => dialog.close());
  client.on('standings', (rows: Board[], hunt: Board[] = []) => {
    el('huntTable').textContent =
      hunt
        .map((p, i) => [i + 1, p.username, p.rating + ' points', p.wins + ' wins'].join('   ·   '))
        .join('\n') || 'Complete five public Criminal Hunts to enter.';

    el('table').textContent =
      rows
        .map((p, i) =>
          [i + 1, p.username, rankName(p.rating), p.rating + ' RP', p.wins + ' wins'].join('   ·   '),
        )
        .join('\n') || 'Complete five placement matches to enter this season’s table.';
  });
  let prior: Season | undefined;
  client.on('result', ({ reward, damage }) => {
    const label = el('rankDelta');
    label.textContent = '';
    if (!reward || !prior || prior.id !== reward.id) return;
    const change = reward.rating - prior.rating;
    const rank = reward.games < 5 ? 'Placement ' + reward.games + '/5' : rankName(reward.rating);
    const promoted =
      reward.games >= 5 && (prior.total.games < 5 || (rankName(prior.rating) !== rank && change > 0));
    label.textContent =
      (promoted ? '★ New rank · ' : '') +
      rank +
      ' · ' +
      (change >= 0 ? '+' : '') +
      change +
      ' RP · +' +
      (reward.xp - prior.xp) +
      ' XP · ' +
      damage +
      ' damage';
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      requestAnimationFrame(() =>
        label.animate(
          [
            { opacity: 0, transform: 'translateY(14px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
          { duration: 600, easing: 'ease-out' },
        ),
      );
  });
  function show({ season: s, coins }: { season: Season; coins: number }) {
    if (!s) return;
    prior = s;
    const level = passTier(s),
      unlocks = achievements(s);
    const rank = s.total.games < 5 ? 'Placement ' + s.total.games + '/5' : rankName(s.rating);
    el('seasonOpen').textContent = 'Season ' + s.id + '  /  ' + rank + '  /  Pass ' + level + ' of 60';
    el('seasonTitle').textContent = 'Season ' + s.id + ' · ' + rank;
    el('seasonLine').textContent =
      s.rating +
      ' RP  /  ' +
      coins +
      ' coins  /  Ends ' +
      new Date(epoch + s.id * length).toISOString().slice(0, 10) +
      ' UTC';
    el('seasonStats').innerText =
      s.total.wins +
      ' wins · ' +
      (s.total.kills / Math.max(1, s.deaths)).toFixed(2) +
      ' K/D · ' +
      s.total.games +
      ' matches · Average place ' +
      (s.places / Math.max(1, s.total.games)).toFixed(1) +
      '\n' +
      s.history
        .map(
          (r) =>
            r.mode.toUpperCase() +
            ' · ' +
            (r.left ? 'Left' : r.win ? 'Won' : r.draw ? 'Draw' : 'Lost') +
            ' · ' +
            r.kills +
            ' KOs · ' +
            r.damage +
            ' damage',
        )
        .join('\n');
    el('passText').textContent =
      'Tier ' +
      level +
      ' of 60 · ' +
      s.xp +
      ' season XP · ' +
      (level === 60 ? 'Complete' : 200 - (s.xp % 200) + ' XP to next tier');
    const progress = el('tierProgress') as HTMLProgressElement;
    progress.value = Math.min(12000, s.xp);
    const upgrade = el('unlock') as HTMLButtonElement;
    upgrade.hidden = s.paid;
    upgrade.disabled = coins < 500;
    upgrade.onclick = () => {
      if (confirm('Spend 500 earned game coins to unlock the extra rewards for this season?')) send(s.id, 0);
    };
    const slots = el('tiers');
    slots.replaceChildren();
    for (let i = 1; i <= 60; i++) {
      const b = document.createElement('button'),
        claimed = s.claimed.includes(i),
        allowed = freeTier(i) || s.paid;
      b.disabled = claimed || !allowed || i > level;
      b.textContent =
        i +
        ' · ' +
        (freeTier(i) ? 'Free' : 'Plus') +
        '\n' +
        (claimed ? 'Collected' : b.disabled ? prize(i) + ' coins' : 'Claim ' + prize(i));
      b.onclick = () => send(s.id, i);
      slots.append(b);
    }
    el('missions').textContent = missions(s)
      .map(
        (m) =>
          m.period +
          '  /  ' +
          m.stat +
          '  ' +
          Math.min(m.target, m.progress) +
          ' of ' +
          m.target +
          '   ·   ' +
          (m.target <= m.progress ? '✓' : '+' + m.xp + ' XP'),
      )
      .join('\n');
    el('badges').textContent = 'Achievements · ' + unlocks.filter((a) => a.done).length + ' / 60';
    el('awards').textContent = unlocks
      .map((a) => (a.done ? '◆ ' : '◇ ') + a.target + ' ' + a.key)
      .join('    ');
  }
  client.on('passState', show);
  client.on('profile', show);
}
