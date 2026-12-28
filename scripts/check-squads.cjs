const { io } = require('socket.io-client');
const assert = require('node:assert/strict');
const url = 'http://127.0.0.1:' + Number(process.env.PORT ?? 5193);
const once = (s, e) => new Promise((resolve) => s.once(e, resolve));
(async () => {
  const a = [];
  let roomCode;
  for (let i = 0; i < 4; i++) {
    const { token } = await (
      await fetch(url + '/api/mp/guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
    ).json();
    const s = io(url + '/royale', {
      path: '/mp-socket',
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
    });
    a.push(s);
    s.on('notice', console.log);
    const p = await once(s, 'profile');
    s.emit('join', {
      username: p.username,
      shirt: 'ink',
      pants: 'sage',
      practice: false,
      mode: i ? 'invite' : 'host',
      teamSize: 2,
      roomCode,
      landing: 2,
    });
    const l = await once(s, 'queued');
    roomCode = l.code;
    assert.equal(l.count, i + 1);
    assert.equal(l.host, i === 0);
  }
  const frames = Promise.all(a.map((s) => once(s, 'frame')));
  a[0].emit('launch');
  const all = await frames;
  assert.deepEqual(
    all.map((f) => f.battle.team),
    [1, 1, 2, 2],
  );
  assert(all.every((f) => f.battle.custom && f.battle.allies.length === 1));
  console.log('Four guests joined a private room with two distinct teams');
  const res = Promise.all(a.slice(0, 2).map((s) => once(s, 'result')));
  a[2].emit('leave');
  a[3].emit('leave');
  assert((await res).every((r) => r.title === 'Victory' && !r.saved && r.unranked));
  console.log('Two winners, zero ranked rewards');
  process.exit();
})();
setTimeout(() => process.exit(1), 45000);
