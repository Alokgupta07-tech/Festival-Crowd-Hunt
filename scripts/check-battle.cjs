const { io } = require('socket.io-client');
const assert = require('node:assert/strict');
const host = 'http://127.0.0.1:' + Number(process.env.PORT ?? 5193);
const once = (s, e, delay = 20000) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Error('timeout ' + e)), delay);
    s.once(e, (data) => {
      clearTimeout(t);
      resolve(data);
    });
  });
const connect = (token) =>
  io(host + '/royale', {
    path: '/mp-socket',
    transports: ['websocket'],
    forceNew: true,
    auth: { token },
    reconnection: false,
  });
const nonce = Date.now().toString(36);
(async () => {
  const people = await Promise.all(
    Array.from({ length: 12 }, async (_, i) => {
      const { token } = await (
        await fetch(host + '/api/mp/guest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).json();
      const s = connect(token);
      await once(s, 'profile');
      return { s, token };
    }),
  );
  const frames = Promise.all(people.map(({ s }) => once(s, 'frame')));
  for (const [i, { s }] of people.entries())
    s.emit('join', {
      username: 'Run' + i + nonce,
      shirt: 'sage',
      pants: 'ink',
      practice: false,
      mode: 'battle', landing:1,
    });
  const start = await frames;
  assert.equal(new Set(start.map((f) => f.seed)).size, 1);
  assert(start.every((f) => f.battle.alive === 12 && f.battle.others.length === 11));
  assert(start.every(f=>f.battle.flight && f.self.y>0));
  console.log('12 seats synchronized');
  const old = people[0];
  old.s.disconnect();
  await new Promise((r) => setTimeout(r, 350));
  old.s = connect(old.token);
  const f = await once(old.s, 'frame');
  assert.equal(f.seed, start[0].seed);
  console.log('reconnection succeeded');
  for (const { s } of people.slice(2)) s.emit('leave');
  const a = people[0].s,
    b = people[1].s;
  const next = await once(a, 'frame');
  console.log('remaining', next.battle.alive);
  const result = Promise.all([once(a, 'result'), once(b, 'result')]);
  a.on('frame', (f) => {
    if (f.battle.others.length) {
      const q = f.battle.others[0].body;
      a.emit('aim', {
        fire: true,
        zoom: true,
        yaw: Math.atan2(f.self.x - q.x, f.self.z - q.z),
        tick: f.tick,
      });
      a.emit('move', { run: false, x: 0, z: 0, jump: false, tag: false, blend: false });
    }
  });
  const [w, l] = await result;
  console.log(w, l);
  assert(w.saved && w.title === 'Victory' && l.title === 'Defeat');
  const saved = once(a, 'profile');
  a.emit('refresh');
  const p = await saved;
  assert.equal(p.wins, 1);
  console.log('Victory saved');
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
