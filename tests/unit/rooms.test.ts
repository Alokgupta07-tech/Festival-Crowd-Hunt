import { expect, it, vi } from 'vitest';
import { Battle, battleManager } from '../../server/mp/battle';
import { spawn, idle, hz, wardrobe } from '../../shared/royale';
import type { Socket } from 'socket.io';
import type { MpStore } from '../../server/mp/store';
const look = { shirt: 'ink', pants: 'sage' } as const;
const names = ['Jade', 'Kai', 'Lee', 'Ari'];
function teams() {
  const g = new Battle(
    names.map((id) => ({ id, look, landing: 1 })),
    false,
    3,
  );
  g.configureTeams(names, 2);
  g.embark();
  while (g.flight) g.advance();
  return g;
}
it('validates invite settings and never accepts a team id from the browser', () => {
  const data = { ...look, username: 'Guest', mode: 'invite', practice: false, roomCode: 'A23BC4' };
  expect(wardrobe.safeParse(data).success).toBe(true);
  expect(wardrobe.safeParse({ ...data, team: 1 }).success).toBe(false);
  expect(wardrobe.safeParse({ ...data, teamSize: 10 }).success).toBe(false);
  expect(wardrobe.safeParse({ ...data, mode: 'cup', roundLimit: 5 }).success).toBe(true);
  expect(wardrobe.safeParse({ ...data, mode: 'cup', roundLimit: 500 }).success).toBe(false);
});
it('ignores friendly damage and allows a stationary six-second rescue', () => {
  const g = teams(),
    [a, b, c] = g.players;
  g.damage(a, 110, b);
  expect(a.hp).toBe(100);
  g.damage(a, 110, c);
  expect(a.hp).toBe(20);
  expect(g.frame(b).battle?.revivable).toBe(true);
  expect(g.frame(c).battle?.revivable).toBe(false);
  const hold = (n: number) => {
    for (let i = 0; i < n; i++) {
      b.keys = { ...idle, revive: true };
      b.last = g.tick;
      g.advance();
    }
  };
  hold(12);
  expect(b.body.kneel).toBe(true);
  g.damage(b, 5, c);
  expect(b.rescue).toBe(0);
  hold(119);
  expect(a.body.down).toBe(true);
  hold(1);
  expect(a.hp).toBe(40);
  expect(a.body.down).toBe(false);
  expect(b.revives).toBe(1);
});
it('prevents a downed player shooting and completes a squad elimination', () => {
  const g = teams(),
    [a, b, c] = g.players;
  g.damage(a, 105, c);
  a.aim.fire = true;
  a.command = 'heal';
  g.advance();
  expect(a.shot).toBeLessThan(0);
  expect(a.heal).toBe(0);
  g.damage(b, 110, c);
  expect(g.done()).toBe(true);
  expect(a.hp + b.hp).toBe(0);
  expect(c.kills).toBe(2);
});
it('bleeds out in twelve seconds and gives credit to the attacker', () => {
  const g = teams(),
    [a, , c] = g.players;
  g.damage(a, 110, c);
  for (let i = 0; i < 12 * hz; i++) g.advance();
  expect(a.hp).toBe(0);
  expect(c.kills).toBe(1);
  expect(g.done()).toBe(false);
});
it('isolates invite rooms, transfers the host role and blocks incomplete or unauthorized starts', () => {
  const m = battleManager({} as MpStore);
  const clients = names.map((id) => {
    const handlers: Record<string, () => void> = {};
    let code = '',
      host = false,
      frames = 0;
    const events = {
      on: (key: string, fn: () => void) => {
        handlers[key] = fn;
      },
      emit: (e: string, v: { code: string; host: boolean }) => {
        if (e === 'queued') {
          code = v.code;
          host = v.host;
        }
        if (e === 'frame') frames++;
      },
    };
    const socket = { ...events, volatile: events } as unknown as Socket;
    m.bind(id, socket);
    return {
      client: { id, socket, username: id, level: 1, rank: 'Beginner', body: spawn(0, look) },
      launch: () => handlers.launch(),
      state: () => ({ host, code, frames }),
    };
  });
  const [a, b, c, d] = clients;
  m.join(a.client, false, 'host', undefined, 2);
  const code = a.state().code;
  expect(code).toMatch(/^[A-Z0-9]{6}$/);
  m.join(b.client, false, 'invite', code);
  m.join(c.client, false, 'invite', code);
  a.launch();
  m.tick();
  expect(a.state().frames).toBe(0);
  m.leave(a.client.id, true);
  expect(b.state().host).toBe(true);
  for (const x of [a, d]) m.join(x.client, false, 'invite', code);
  c.launch();
  m.tick();
  expect(c.state().frames).toBe(0);
  b.launch();
  m.tick();
  expect(clients.every((x) => x.state().frames === 1)).toBe(true);
});
it('resolves eight pellet rays for one shell, with fewer hits at the edge', () => {
  function shoot(x: number) {
    const g = new Battle(names.slice(0, 2).map((id) => ({ id, look })));
    const [a, b] = g.players;
    Object.assign(a.body, { x: 0, z: 3 });
    Object.assign(b.body, { x, z: 0 });
    a.bag = [{ gun: 'Shotgun', mag: 2 }];
    a.aim.yaw = 0;
    g.fire(a);
    expect(a.bag[0].mag).toBe(1);
    return 100 - b.hp;
  }
  expect(shoot(0)).toBe(72);
  expect(shoot(0.5)).toBeGreaterThan(0);
  expect(shoot(0.5)).toBeLessThan(72);
});
it('advances a marksman round independently of the shooter and allows dodging', () => {
  for (const dodged of [true, false]) {
    const g = new Battle(names.slice(0, 2).map((id) => ({ id, look })));
    const [a, b] = g.players;
    Object.assign(a.body, { x: 0, z: 10 });
    Object.assign(b.body, { x: 0, z: -10 });
    a.bag = [{ gun: 'Marksman', mag: 10 }];
    a.aim.yaw = 0;
    g.fire(a);
    a.body.x = 2;
    g.advance();
    g.advance();
    expect(b.hp).toBe(100);
    if (dodged) b.body.x = 2;
    g.advance();
    expect(b.hp).toBe(dodged ? 100 : 28);
  }
});

it('locks tournament entry at twelve, carries points over three rounds and keeps private results unranked', () => {
  const m = battleManager({} as MpStore);
  const original = Battle.prototype.embark;
  const rounds: Battle[] = [];
  const spy = vi.spyOn(Battle.prototype, 'embark').mockImplementation(function (this: Battle) {
    original.call(this);
    rounds.push(this);
  });
  try {
    let code = '',
      launch = () => {};
    const results: { title: string; saved: boolean; reason: string }[] = [];
    for (let i = 0; i < 12; i++) {
      const id = 'Player' + i;
      const events = {
        on(key: string, handler: () => void) {
          if (!i && key === 'launch') launch = handler;
        },
        emit(key: string, val: { code: string; title: string; saved: boolean; reason: string }) {
          if (key === 'queued') code = val.code;
          if (key === 'result') results.push(val);
        },
      };
      const socket = { ...events, volatile: events } as unknown as Socket;
      m.bind(id, socket);
      m.join(
        { id, socket, username: id, level: 1, rank: 'Beginner', body: spawn(0, look) },
        false,
        i ? 'invite' : 'cup',
        code,
      );
      if (i === 10) {
        launch();
        expect(rounds).toHaveLength(0);
      }
    }
    launch();
    for (let i = 0; i < 3; i++) {
      const g = rounds[i];
      expect(g.round).toBe(i + 1);
      if (i) expect(g.standings[0]).toContain('Player0');
      while (g.flight) g.advance();
      for (const p of g.players.slice(1)) g.damage(p, 200, g.players[0], true);
      m.tick();
    }
    expect(results).toHaveLength(12);
    expect(results.filter((r) => r.title === 'Victory')).toHaveLength(1);
    expect(results.every((r) => !r.saved && r.reason.includes('Player0 · 102'))).toBe(true);
  } finally {
    spy.mockRestore();
  }
});
