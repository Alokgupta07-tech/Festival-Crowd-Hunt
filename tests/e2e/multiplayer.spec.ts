/**
 * Online play, end to end, in a real browser against the real server.
 *
 * One page and one plain socket client (also a real client — it uses the same protocol the browser
 * does, just without a renderer). That keeps the test to a single town build, which on a software
 * WebGL machine already takes a couple of minutes, while still covering the parts a player can feel
 * going wrong: guest sign-in, matchmaking, the ready handshake, the server starting the round, the
 * hider finding a verified spot in the crowd, and the seeker being handed a target to search for.
 *
 * The two-client protocol itself (roles, wrong clicks, forfeits, payouts) is covered without a
 * browser in tests/unit/mp-match.test.ts.
 */
import { expect, test } from '@playwright/test';
import { io as connect, type Socket } from 'socket.io-client';

test.describe.configure({ mode: 'serial' });
test.setTimeout(900_000);

interface GuestSession {
  token: string;
  id: string;
}

async function guest(baseURL: string, name: string): Promise<GuestSession> {
  const response = await fetch(`${baseURL}/api/mp/guest`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  expect(response.ok, 'guest sign-in endpoint').toBe(true);
  return (await response.json()) as GuestSession;
}

function opponent(baseURL: string, session: GuestSession): Socket {
  return connect(baseURL, { path: '/mp-socket', auth: { token: session.token }, transports: ['websocket'], reconnection: false });
}

test('a browser player and a socket player meet, hide and hunt', async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });

  const rival = await guest(baseURL!, 'Rival');
  const rivalSocket = opponent(baseURL!, rival);
  const seen: Record<string, unknown> = {};
  const collected: { person: number | null } = { person: null };
  const targetArrived = new Promise<void>((resolve) => {
    rivalSocket.on('room:state', (room: { code: string; players: unknown[]; phase: string }) => {
      seen['code'] = room.code;
      seen['players'] = room.players.length;
      if (room.phase === 'waiting') rivalSocket.emit('room:ready', { ready: true });
    });
    rivalSocket.on('round:start', (round: { role: string }) => {
      seen['rivalRole'] = round.role;
    });
    rivalSocket.on('round:target', (payload: { person: number }) => {
      collected.person = payload.person;
      resolve();
    });
    rivalSocket.on('error', (payload: { code: string; message: string }) => errors.push(`server: ${payload.code} ${payload.message}`));
  });

  /* the browser player */
  await page.goto('/mp.html?name=Browser');
  await expect(page.locator('.fch-mp-header')).toBeVisible({ timeout: 420_000 });
  await expect(page.locator('.fch-mp-me-name')).toContainText('Guest');
  await expect(page.locator('.fch-mp-status-online')).toBeVisible();

  /* both clients must have built the same town before the server allows a match: the page publishes
   * the size of its town, and the socket client reports the same number */
  const people = Number(await page.evaluate(() => document.documentElement.dataset['fchPeople'] ?? '0'));
  expect(people).toBeGreaterThan(1000);
  rivalSocket.emit('world:info', { people, version: 1 });

  await page.locator('.fch-mp-nav-item', { hasText: 'Play' }).click({ force: true });
  await page.getByRole('button', { name: 'Quick match', exact: true }).click({ force: true });
  rivalSocket.emit('queue:join', { mode: 'quick' });

  /* matched: a room with a code, two seats */
  await expect(page.locator('.fch-mp-code strong')).toBeVisible({ timeout: 45_000 });
  const code = ((await page.locator('.fch-mp-code strong').textContent()) ?? '').trim();
  expect(code.length).toBeGreaterThanOrEqual(4);
  await expect(page.locator('.fch-mp-seat')).toHaveCount(2, { timeout: 30_000 });
  await expect(page.getByText('Rival', { exact: false }).first()).toBeVisible();

  /* the browser readies up; the rival already did as soon as it saw the room */
  await page.getByRole('button', { name: 'Ready', exact: true }).click({ force: true });

  await expect(page.locator('.fch-mp-overlay')).toBeVisible({ timeout: 60_000 });

  const hider = await page.getByText('Choose where to hide').isVisible().catch(() => false);
  if (hider) {
    await page.getByRole('button', { name: /In the thick of it/ }).click({ force: true });
    await expect(page.getByText('You are hidden')).toBeVisible({ timeout: 240_000 });
    await targetArrived;
    expect(collected.person).not.toBeNull();
    expect(collected.person ?? -1).toBeGreaterThanOrEqual(0);
  } else {
    /* the browser is seeking: the rival hides in a crowd slot and the page gets a target */
    await expect(page.locator('.fch-mp-matchcard h2').filter({ hasText: 'is hiding' }).first()).toBeVisible({ timeout: 120_000 });
    rivalSocket.emit('hide:place', { person: 5000, district: 'market', style: 'crowd' });
    await expect(page.locator('.fch-mp-hint-card strong')).toHaveText('Find Rival', { timeout: 180_000 });
    await expect(page.getByText(/Tap the person you think it is/)).toBeVisible();
    await expect(page.locator('.fch-mp-clock strong')).not.toHaveText('0:00');
  }

  /* both players agree on the room */
  expect(seen['players']).toBe(2);
  expect(seen['code']).toBe(code);
  expect(errors, errors.join('\n')).toEqual([]);

  rivalSocket.disconnect();
});
