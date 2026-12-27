/**
 * The online shell: a dashboard over the living town.
 *
 * Ten destinations, all of them backed by something real — quick match and private rooms call the
 * server, the avatar studio saves to the profile the server holds, the shop debits coins on the
 * server, the boards and the goal progress come from the server's own counters. There is no button
 * in here whose only effect is a toast.
 */
import {
  type AvatarConfig,
  AVATAR_PRESETS,
  COLORS,
  GLASSES,
  HAIR_STYLES,
  HATS,
  PATTERNS,
  PATTERN_NAMES,
  avatarSummary,
} from '../../shared/avatar';
import { CATALOG, type ShopItem, RARITY_COLOR, emoteById, itemById, FREE_EMOTES } from '../../shared/catalog';
import {
  type ChatLine,
  type MatchEnd,
  type PlayerCard,
  type PlayerProfile,
  type RoomState,
  type RoundEnd,
  type RoundStart,
  type RoundTarget,
  GOALS,
  RANKS,
  goalState,
  levelFromXp,
  rankFor,
  xpForLevel,
} from '../../shared/mp';
import { SWATCH, avatarPortrait } from './avatar';
import type { ServerClock, MpSocket } from './net';
import type { MpScene } from './scene';

export type Tab = 'home' | 'play' | 'avatar' | 'shop' | 'inventory' | 'missions' | 'board' | 'friends' | 'profile' | 'settings';

export interface AppState {
  profile: PlayerProfile | null;
  room: RoomState | null;
  queue: { state: 'idle' | 'searching' | 'matched'; waiting: number } | null;
  chat: ChatLine[];
  round: RoundStart | null;
  target: RoundTarget | null;
  roundEnd: RoundEnd | null;
  matchEnd: MatchEnd | null;
  online: 'connecting' | 'online' | 'offline';
  board: { rows: { username: string; level: number; rank: string; wins: number; matches: number }[]; you: number | null } | null;
  recent: { players: PlayerCard[]; online: string[] } | null;
  notice: { kind: 'info' | 'error'; text: string } | null;
  phaseEndsAt: number | null;
}

const TABS: readonly { id: Tab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'play', label: 'Play' },
  { id: 'avatar', label: 'Avatar' },
  { id: 'shop', label: 'Shop' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'missions', label: 'Missions' },
  { id: 'board', label: 'Leaderboard' },
  { id: 'friends', label: 'Friends' },
  { id: 'profile', label: 'Profile' },
  { id: 'settings', label: 'Settings' },
];

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function tag(name: string, className?: string, text?: string): HTMLElement {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface AppDeps {
  readonly socket: MpSocket;
  readonly scene: MpScene;
  readonly clock: ServerClock;
  readonly state: AppState;
  readonly guest: boolean;
  readonly onChange: () => void;
  readonly onSignOut: () => void;
}

export interface App {
  render(): void;
  tick(): void;
  setTab(tab: Tab): void;
}

export function mountApp(root: HTMLElement, deps: AppDeps): App {
  const { socket, scene, clock, state } = deps;
  let tab: Tab = 'home';
  let shopFilter = 'all';
  let draft: AvatarConfig | null = null;

  /* ---------------------------------------------------------------- scaffold */

  root.replaceChildren();
  const header = make('header', 'fch-mp-header');
  const nav = make('nav', 'fch-mp-nav');
  const panel = make('aside', 'fch-mp-panel');
  const overlay = make('div', 'fch-mp-overlay');
  const toast = make('div', 'fch-mp-toast');
  toast.hidden = true;
  root.append(header, nav, panel, overlay, toast);

  /* ---------------------------------------------------------------- header */

  function renderHeader(): void {
    header.replaceChildren();
    if (!state.profile) return;
    const { profile } = state;
    const logo = make('div', 'fch-mp-logo');
    logo.append(make('span', 'fch-mp-logo-mark', 'FCH'), make('strong', '', 'Festival Crowd Hunt'));
    logo.append(make('span', 'fch-mp-logo-sub', 'Online'));

    const me = make('div', 'fch-mp-me');
    const portrait = make('div', 'fch-mp-me-portrait');
    portrait.innerHTML = avatarPortrait(profile.avatar, 44, profile.username);
    const ident = make('div', 'fch-mp-me-ident');
    const nameLine = make('div', 'fch-mp-me-name');
    nameLine.append(make('span', `fch-plate-${profile.nameplate}`, profile.username));
    nameLine.append(make('span', 'fch-mp-me-rank', profile.rank));
    ident.append(nameLine);
    const xp = levelFromXp(profile.xp);
    const bar = make('div', 'fch-mp-xp');
    const fill = make('div', 'fch-mp-xp-fill');
    fill.style.width = `${Math.round((xp.into / xp.need) * 100)}%`;
    bar.append(fill);
    ident.append(make('span', 'fch-mp-me-level', `Level ${profile.level} · ${xp.into}/${xp.need} XP`), bar);

    const coins = make('div', 'fch-mp-coins');
    coins.append(make('span', 'fch-mp-coin-dot', ''), make('strong', '', String(profile.coins)));
    coins.title = 'Coins';
    const status = make('span', `fch-mp-status fch-mp-status-${state.online}`, state.online === 'online' ? 'Online' : state.online === 'connecting' ? 'Connecting' : 'Offline');
    me.append(portrait, ident, coins, status);
    header.append(logo, me);
  }

  /* ---------------------------------------------------------------- nav */

  function renderNav(): void {
    nav.replaceChildren();
    for (const entry of TABS) {
      const btn = make('button', `fch-mp-nav-item${tab === entry.id ? ' is-active' : ''}`, entry.label);
      btn.type = 'button';
      btn.setAttribute('aria-current', tab === entry.id ? 'page' : 'false');
      btn.addEventListener('click', () => {
        tab = entry.id;
        if (entry.id === 'avatar') scene.focusSelf();
        if (entry.id === 'board') socket.emit('board:top');
        if (entry.id === 'friends') socket.emit('social:recent');
        render();
      });
      nav.append(btn);
    }
  }

  /* ---------------------------------------------------------------- helpers */

  const notice = (kind: 'info' | 'error', text: string): void => {
    state.notice = { kind, text };
    toast.textContent = text;
    toast.className = `fch-mp-toast fch-mp-toast-${kind}`;
    toast.hidden = false;
    window.setTimeout(() => {
      if (toast.textContent === text) toast.hidden = true;
    }, 4200);
  };

  const act = (label: string, onClick: () => void, className = 'fch-mp-btn'): HTMLButtonElement => {
    const btn = make('button', className, label) as HTMLButtonElement;
    btn.type = 'button';
    btn.addEventListener('click', onClick);
    return btn;
  };

  const stat = (label: string, value: string): HTMLElement => {
    const box = make('div', 'fch-mp-stat');
    box.append(make('span', 'fch-mp-stat-value', value), make('span', 'fch-mp-stat-label', label));
    return box;
  };

  const card = (title?: string): HTMLElement => {
    const box = make('section', 'fch-mp-card');
    if (title) box.append(make('h2', 'fch-mp-card-title', title));
    return box;
  };

  /* ---------------------------------------------------------------- panels */

  function renderHome(): void {
    const profile = state.profile!;
    const xp = levelFromXp(profile.xp);
    const hero = card();
    hero.append(make('h1', 'fch-mp-hero-title', `Evening, ${profile.username}`));
    hero.append(
      make(
        'p',
        'fch-mp-hero-text',
        'A festival town of ten thousand people, and one of them is the other player. Find them, or hide among them.',
      ),
    );
    const actions = make('div', 'fch-mp-row');
    actions.append(
      act('Play online', () => {
        tab = 'play';
        render();
      }),
      act('Avatar studio', () => {
        tab = 'avatar';
        scene.focusSelf();
        render();
      }, 'fch-mp-btn fch-mp-btn-ghost'),
      act('Shop', () => {
        tab = 'shop';
        render();
      }, 'fch-mp-btn fch-mp-btn-ghost'),
    );
    hero.append(actions);

    const stats = make('div', 'fch-mp-stats');
    stats.append(
      stat('Level', `${profile.level}`),
      stat('Rank', profile.rank),
      stat('Wins', `${profile.wins}`),
      stat('Win streak', `${profile.winStreak}`),
      stat('Matches', `${profile.matches}`),
      stat('Coins', `${profile.coins}`),
    );
    hero.append(stats);

    const nextRanks = RANKS.filter((r) => r.min > profile.level).slice(-1)[0];
    hero.append(
      make('p', 'fch-mp-muted', `${xp.into}/${xp.need} XP to level ${profile.level + 1}${nextRanks ? ` · next rank ${nextRanks.name} at level ${nextRanks.min}` : ''}`),
    );

    const goals = card('Next goals');
    for (const goal of GOALS.filter((g) => !goalState(profile, g).paid).slice(0, 3)) {
      const st = goalState(profile, goal);
      const row = make('div', 'fch-mp-goal');
      const head = make('div', 'fch-mp-goal-head');
      head.append(make('strong', '', goal.name), make('span', 'fch-mp-muted', `${st.progress}/${goal.target} · ${goal.coins} coins`));
      const bar = make('div', 'fch-mp-xp');
      const fill = make('div', 'fch-mp-xp-fill');
      fill.style.width = `${Math.round((st.progress / goal.target) * 100)}%`;
      bar.append(fill);
      row.append(head, bar);
      if (st.done) row.append(act('Claim', () => socket.emit('goal:claim', { id: goal.id })));
      goals.append(row);
    }

    const recent = card('How a match runs');
    const list = make('ol', 'fch-mp-steps');
    for (const line of [
      'Quick match pairs you with someone of a similar rating; both press ready.',
      'One of you hides: pick a district and a style, and the game places your character in a verified spot in the crowd.',
      'The other searches the same town for the character — the clock and the verdict are the server’s.',
      'Roles swap for round two. Fastest find breaks a tie.',
    ]) {
      list.append(make('li', '', line));
    }
    recent.append(list);

    panel.replaceChildren(hero, goals, recent);
  }

  function renderPlay(): void {
    const wrap = card(state.room ? 'Room' : 'Play online');
    if (!state.room) {
      wrap.append(
        make('p', 'fch-mp-muted', 'Quick match pairs you with the closest rating in the queue. A private room gives you a code to share.'),
      );
      const row = make('div', 'fch-mp-row');
      const searching = state.queue?.state === 'searching';
      row.append(
        act(searching ? 'Searching…' : 'Quick match', () => {
          if (searching) socket.emit('queue:leave');
          else socket.emit('queue:join', { mode: 'quick' });
        }, `fch-mp-btn${searching ? ' fch-mp-btn-busy' : ''}`),
        act('Create private room', () => socket.emit('room:create'), 'fch-mp-btn fch-mp-btn-ghost'),
      );
      wrap.append(row);

      const joinRow = make('div', 'fch-mp-row');
      const input = make('input', 'fch-mp-input') as HTMLInputElement;
      input.placeholder = 'Room code';
      input.maxLength = 6;
      input.setAttribute('aria-label', 'Room code');
      joinRow.append(
        input,
        act('Join', () => {
          const code = input.value.trim().toUpperCase();
          if (code.length >= 4) socket.emit('room:join', { code });
          else notice('error', 'Room codes are at least four characters.');
        }, 'fch-mp-btn fch-mp-btn-ghost'),
      );
      wrap.append(joinRow);
      if (state.queue?.state === 'searching') wrap.append(make('p', 'fch-mp-muted', `${state.queue.waiting} player${state.queue.waiting === 1 ? '' : 's'} in the queue.`));
    } else {
      wrap.append(renderRoom(state.room));
    }
    panel.replaceChildren(wrap, renderChatCard());
  }

  function renderRoom(room: RoomState): HTMLElement {
    const box = make('div', 'fch-mp-room');
    const codeRow = make('div', 'fch-mp-code');
    codeRow.append(make('span', 'fch-mp-muted', room.isPrivate ? 'Private room code' : 'Room'));
    codeRow.append(make('strong', '', room.code));
    codeRow.append(
      act('Copy', () => {
        void navigator.clipboard?.writeText(room.code).then(
          () => notice('info', 'Room code copied.'),
          () => notice('error', 'Copying is blocked in this browser.'),
        );
      }, 'fch-mp-btn fch-mp-btn-ghost fch-mp-btn-small'),
    );
    box.append(codeRow);

    const seats = make('div', 'fch-mp-seats');
    for (const player of room.players) {
      const seat = make('div', 'fch-mp-seat');
      const portrait = make('div', 'fch-mp-seat-portrait');
      portrait.innerHTML = avatarPortrait(player.avatar, 56, player.username);
      const info = make('div', 'fch-mp-seat-info');
      info.append(make('strong', '', player.username));
      info.append(make('span', 'fch-mp-muted', `${player.rank} · level ${player.level}`));
      const badges = make('div', 'fch-mp-badges');
      if (player.id === room.hostId) badges.append(make('span', 'fch-mp-badge', 'Host'));
      badges.append(make('span', 'fch-mp-badge', player.ready ? 'Ready' : 'Not ready'));
      if (!player.connected) badges.append(make('span', 'fch-mp-badge fch-mp-badge-warn', 'Reconnecting'));
      info.append(badges);
      seat.append(portrait, info);
      seats.append(seat);
    }
    if (room.players.length < 2) {
      const empty = make('div', 'fch-mp-seat fch-mp-seat-empty');
      empty.append(make('span', 'fch-mp-muted', 'Waiting for the second player — share the code.'));
      seats.append(empty);
    }
    box.append(seats);

    const me = room.players.find((p) => p.id === state.profile?.id);
    const row = make('div', 'fch-mp-row');
    if (room.phase !== 'waiting') {
      box.append(make('p', 'fch-mp-muted', 'The round is live — the match panel above has the timer.'));
      return box;
    }
    if (room.players.length === 2) {
      row.append(
        act(me?.ready ? 'Not ready' : 'Ready', () => socket.emit('room:ready', { ready: !me?.ready })),
      );
    }
    row.append(act('Leave room', () => socket.emit('room:leave'), 'fch-mp-btn fch-mp-btn-ghost'));
    box.append(row);
    box.append(make('p', 'fch-mp-muted', `Phase: ${room.phase}${room.round > 0 ? ` · round ${room.round}/${room.totalRounds}` : ''}`));
    return box;
  }

  function renderChatCard(): HTMLElement {
    const box = card('Chat');
    const log = make('div', 'fch-mp-chat');
    for (const line of state.chat.slice(-40)) {
      const entry = make('div', `fch-mp-chat-line${line.system ? ' fch-mp-chat-system' : ''}`);
      entry.append(make('span', 'fch-mp-chat-who', line.system ? 'Festival' : line.fromName), make('span', '', line.text));
      log.append(entry);
    }
    log.scrollTop = log.scrollHeight;
    const form = make('form', 'fch-mp-row');
    const input = make('input', 'fch-mp-input') as HTMLInputElement;
    input.placeholder = state.room ? 'Say something' : 'Join a room to chat';
    input.maxLength = 240;
    input.disabled = !state.room;
    const send = make('button', 'fch-mp-btn fch-mp-btn-small', 'Send') as HTMLButtonElement;
    send.type = 'submit';
    form.append(input, send);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      socket.emit('chat:send', { text });
      input.value = '';
    });
    box.append(log, form);
    return box;
  }

  /* ---------------------------------------------------------------- studio */

  function renderAvatar(): void {
    const profile = state.profile!;
    const avatar = draft ?? profile.avatar;
    const box = card('Avatar studio');
    box.append(make('p', 'fch-mp-muted', 'Your character stands in the plaza behind this panel. Changes save on the server as you make them.'));

    const presets = make('div', 'fch-mp-chips');
    for (const preset of AVATAR_PRESETS) {
      presets.append(
        act(preset.name, () => {
          draft = preset.avatar;
          save(preset.avatar);
        }, 'fch-mp-chip'),
      );
    }
    box.append(presets);

    const group = (label: string, children: HTMLElement[]): void => {
      const sec = make('div', 'fch-mp-group');
      sec.append(make('h3', 'fch-mp-group-title', label));
      const row = make('div', 'fch-mp-chips');
      row.append(...children);
      sec.append(row);
      box.append(sec);
    };

    const swatchRow = (label: string, key: 'shirt' | 'shirt2' | 'pants' | 'shoes' | 'hatTint'): void => {
      group(
        label,
        COLORS.map((colour) => {
          const btn = act('', () => save({ ...avatar, [key]: colour }), 'fch-mp-swatch');
          btn.style.background = SWATCH[colour] ?? '#ccc';
          btn.title = colour;
          btn.setAttribute('aria-label', `${label}: ${colour}`);
          if (avatar[key] === colour) btn.classList.add('is-active');
          return btn;
        }),
      );
    };

    group(
      'Skin',
      [0, 1, 2, 3, 4, 5].map((skin) =>
        act(String(skin + 1), () => save({ ...avatar, skin: skin as AvatarConfig['skin'] }), `fch-mp-chip${avatar.skin === skin ? ' is-active' : ''}`),
      ),
    );
    group(
      'Hair',
      HAIR_STYLES.map((style) => act(style === 'none' ? 'Bald' : style.replace('hair.', ''), () => save({ ...avatar, hairStyle: style }), `fch-mp-chip${avatar.hairStyle === style ? ' is-active' : ''}`)),
    );
    group(
      'Hat',
      HATS.map((hat) => act(hat === 'none' ? 'No hat' : hat.replace('hat.', ''), () => save({ ...avatar, hat }), `fch-mp-chip${avatar.hat === hat ? ' is-active' : ''}`)),
    );
    group(
      'Glasses',
      GLASSES.map((glasses) => act(glasses === 'none' ? 'None' : glasses.replace('face.', '').replace('glasses.', ''), () => save({ ...avatar, glasses }), `fch-mp-chip${avatar.glasses === glasses ? ' is-active' : ''}`)),
    );
    group(
      'Pattern',
      PATTERNS.map((pattern) =>
        act(PATTERN_NAMES[pattern] ?? String(pattern), () => save({ ...avatar, pattern }), `fch-mp-chip${avatar.pattern === pattern ? ' is-active' : ''}`),
      ),
    );
    swatchRow('Shirt', 'shirt');
    swatchRow('Second colour', 'shirt2');
    swatchRow('Hat colour', 'hatTint');
    swatchRow('Trousers', 'pants');
    swatchRow('Shoes', 'shoes');
    group('Sleeves and legs', [
      act(avatar.longSleeves ? 'Long sleeves' : 'Short sleeves', () => save({ ...avatar, longSleeves: !avatar.longSleeves }), 'fch-mp-chip'),
      act(avatar.longLegs ? 'Trousers' : 'Shorts', () => save({ ...avatar, longLegs: !avatar.longLegs }), 'fch-mp-chip'),
    ]);
    box.append(make('p', 'fch-mp-muted', avatarSummary(avatar)));
    panel.replaceChildren(box);
  }

  function save(avatar: AvatarConfig): void {
    draft = avatar;
    scene.setLocalAvatar(avatar);
    socket.emit('avatar:save', { avatar });
    render();
  }

  /* ---------------------------------------------------------------- shop */

  function renderShop(): void {
    const profile = state.profile!;
    const slots = ['all', 'hat', 'hair', 'glasses', 'shirt', 'pattern', 'pants', 'shoes', 'emote', 'nameplate'] as const;
    const box = card('Shop');
    const chips = make('div', 'fch-mp-chips');
    for (const slot of slots) {
      chips.append(
        act(slot === 'all' ? 'All' : slot, () => {
          shopFilter = slot;
          render();
        }, `fch-mp-chip${shopFilter === slot ? ' is-active' : ''}`),
      );
    }
    box.append(chips);

    const grid = make('div', 'fch-mp-grid');
    for (const item of CATALOG.filter((i) => shopFilter === 'all' || i.slot === shopFilter)) {
      grid.append(renderItem(profile, item));
    }
    box.append(grid);
    panel.replaceChildren(box);
  }

  function renderItem(profile: PlayerProfile, item: ShopItem): HTMLElement {
    const owned = profile.inventory.includes(item.id);
    const box = make('article', 'fch-mp-item');
    const top = make('div', 'fch-mp-item-top');
    const preview = make('div', 'fch-mp-item-preview');
    if (item.slot === 'emote' || item.slot === 'nameplate') {
      preview.append(make('span', 'fch-mp-item-glyph', item.slot === 'emote' ? '◡' : '❖'));
    } else {
      preview.innerHTML = avatarPortrait({ ...profile.avatar, ...(item.value as Partial<AvatarConfig>) }, 52, item.name);
    }
    top.append(preview);
    const head = make('div', 'fch-mp-item-head');
    head.append(make('strong', '', item.name));
    const rarity = make('span', 'fch-mp-rarity', item.rarity);
    rarity.style.color = RARITY_COLOR[item.rarity];
    head.append(rarity);
    top.append(head);
    box.append(top, make('p', 'fch-mp-item-desc', item.description));
    const foot = make('div', 'fch-mp-row');
    foot.append(make('span', 'fch-mp-price', item.price === 0 ? 'Free' : `${item.price} coins`));
    if (owned) foot.append(act('Equip', () => socket.emit('inventory:equip', { item: item.id }), 'fch-mp-btn fch-mp-btn-ghost fch-mp-btn-small'));
    else foot.append(act('Buy', () => socket.emit('shop:buy', { item: item.id }), 'fch-mp-btn fch-mp-btn-small'));
    box.append(foot);
    return box;
  }

  /* ---------------------------------------------------------------- inventory */

  function renderInventory(): void {
    const profile = state.profile!;
    const box = card('Inventory');
    box.append(make('p', 'fch-mp-muted', `${profile.inventory.length} items owned. Equipping an outfit item applies it to your character straight away.`));
    const grid = make('div', 'fch-mp-grid');
    for (const id of profile.inventory) {
      const item = itemById(id);
      if (!item) {
        const plain = make('article', 'fch-mp-item');
        plain.append(make('strong', '', id.replace('plate.', 'Nameplate: ').replace('emote.', 'Emote: ')));
        if (id.startsWith('emote.')) plain.append(act('Equip', () => socket.emit('inventory:equip', { item: id }), 'fch-mp-btn fch-mp-btn-small'));
        grid.append(plain);
        continue;
      }
      grid.append(renderItem(profile, item));
    }
    box.append(grid);
    const emotes = card('Emotes');
    const row = make('div', 'fch-mp-chips');
    for (const emote of FREE_EMOTES) {
      row.append(act(emote.name, () => {
        scene.emote(emote.id);
        socket.emit('emote', { id: emote.id });
      }, `fch-mp-chip${profile.equippedEmote === emote.id ? ' is-active' : ''}`));
    }
    for (const id of profile.inventory.filter((i) => i.startsWith('emote.'))) {
      const emote = emoteById(id.replace('emote.', ''));
      if (!emote) continue;
      row.append(act(emote.name, () => {
        scene.emote(emote.id);
        socket.emit('emote', { id: emote.id });
        socket.emit('inventory:equip', { item: id });
      }, `fch-mp-chip${profile.equippedEmote === emote.id ? ' is-active' : ''}`));
    }
    emotes.append(row);
    panel.replaceChildren(box, emotes);
  }

  /* ---------------------------------------------------------------- missions */

  function renderMissions(): void {
    const profile = state.profile!;
    const box = card('Missions');
    box.append(make('p', 'fch-mp-muted', 'Goals are checked and paid by the server against your own match record.'));
    for (const goal of GOALS) {
      const st = goalState(profile, goal);
      const row = make('div', 'fch-mp-goal');
      const head = make('div', 'fch-mp-goal-head');
      head.append(make('strong', '', goal.name), make('span', 'fch-mp-muted', `${st.progress}/${goal.target} · ${goal.coins} coins`));
      row.append(head, make('p', 'fch-mp-item-desc', goal.description));
      const bar = make('div', 'fch-mp-xp');
      const fill = make('div', 'fch-mp-xp-fill');
      fill.style.width = `${Math.round((st.progress / goal.target) * 100)}%`;
      bar.append(fill);
      row.append(bar);
      if (st.paid) row.append(make('span', 'fch-mp-badge fch-mp-badge-good', 'Paid'));
      else if (st.done) row.append(act('Claim', () => socket.emit('goal:claim', { id: goal.id }), 'fch-mp-btn fch-mp-btn-small'));
      box.append(row);
    }
    panel.replaceChildren(box);
  }

  /* ---------------------------------------------------------------- board */

  function renderBoard(): void {
    const box = card('Leaderboard');
    if (!state.board) {
      box.append(make('p', 'fch-mp-muted', 'Loading…'));
      socket.emit('board:top');
    } else if (state.board.rows.length === 0) {
      box.append(make('p', 'fch-mp-muted', 'Nobody has finished a match on this server yet. Be the first.'));
    } else {
      const table = make('table', 'fch-mp-table');
      const thead = make('thead');
      const head = make('tr');
      for (const label of ['#', 'Player', 'Level', 'Rank', 'Wins', 'Played']) head.append(make('th', '', label));
      thead.append(head);
      table.append(thead);
      const body = make('tbody');
      state.board.rows.forEach((row, index) => {
        const tr = make('tr', state.board?.you === index + 1 ? 'is-me' : '');
        tr.append(make('td', '', String(index + 1)), make('td', '', row.username), make('td', '', String(row.level)), make('td', '', row.rank), make('td', '', String(row.wins)), make('td', '', String(row.matches)));
        body.append(tr);
      });
      table.append(body);
      box.append(table);
      if (state.board.you === null) box.append(make('p', 'fch-mp-muted', 'Finish a match to enter the board.'));
    }
    panel.replaceChildren(box);
  }

  /* ---------------------------------------------------------------- friends */

  function renderFriends(): void {
    const box = card('Friends');
    box.append(make('p', 'fch-mp-muted', 'Players you have shared a match with on this server. Invite one back with a private room code.'));
    if (!state.recent) {
      socket.emit('social:recent');
      box.append(make('p', 'fch-mp-muted', 'Loading…'));
    } else if (state.recent.players.length === 0) {
      box.append(make('p', 'fch-mp-muted', 'No matches yet. Play a quick match and your opponents appear here.'));
    } else {
      for (const player of state.recent.players) {
        const row = make('div', 'fch-mp-seat');
        const portrait = make('div', 'fch-mp-seat-portrait');
        portrait.innerHTML = avatarPortrait(player.avatar, 48, player.username);
        const info = make('div', 'fch-mp-seat-info');
        info.append(make('strong', '', player.username));
        info.append(make('span', 'fch-mp-muted', `${player.rank} · level ${player.level}`));
        const live = state.recent.online.includes(player.id);
        info.append(make('span', `fch-mp-badge ${live ? 'fch-mp-badge-good' : ''}`, live ? 'Online now' : 'Offline'));
        row.append(portrait, info);
        box.append(row);
      }
    }
    box.append(act('Create a private room', () => socket.emit('room:create')));
    panel.replaceChildren(box);
  }

  /* ---------------------------------------------------------------- profile */

  function renderProfile(): void {
    const profile = state.profile!;
    const box = card('Profile');
    const head = make('div', 'fch-mp-profile-head');
    const portrait = make('div', 'fch-mp-me-portrait fch-mp-me-portrait-large');
    portrait.innerHTML = avatarPortrait(profile.avatar, 96, profile.username);
    const ident = make('div', 'fch-mp-seat-info');
    ident.append(make('h2', 'fch-mp-card-title', profile.username));
    ident.append(make('p', 'fch-mp-muted', `${profile.rank} · level ${profile.level} · ${profile.xp} XP`));
    ident.append(make('p', 'fch-mp-muted', avatarSummary(profile.avatar)));
    head.append(portrait, ident);
    box.append(head);

    const stats = make('div', 'fch-mp-stats');
    stats.append(
      stat('Matches', String(profile.matches)),
      stat('Wins', String(profile.wins)),
      stat('Losses', String(profile.losses)),
      stat('Best streak', String(profile.bestStreak)),
      stat('Coins', String(profile.coins)),
      stat('Items', String(profile.inventory.length)),
    );
    box.append(stats);

    const form = make('form', 'fch-mp-row');
    const input = make('input', 'fch-mp-input') as HTMLInputElement;
    input.value = profile.username;
    input.maxLength = 16;
    input.setAttribute('aria-label', 'Username');
    const submit = make('button', 'fch-mp-btn fch-mp-btn-small', 'Save name') as HTMLButtonElement;
    submit.type = 'submit';
    form.append(input, submit);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      socket.emit('profile:username', { username: input.value.trim() });
    });
    box.append(form);

    const achievements = card('Achievements');
    const list = make('div', 'fch-mp-chips');
    const badges: [string, boolean][] = [
      ['First match', profile.matches >= 1],
      ['First win', profile.wins >= 1],
      ['Streak of 3', profile.bestStreak >= 3],
      ['Level 5', profile.level >= 5],
      ['Level 10', profile.level >= 10],
      ['5 items owned', profile.inventory.length >= 5],
      ['10 matches', profile.matches >= 10],
      ['10 wins', profile.wins >= 10],
    ];
    for (const [label, earned] of badges) list.append(make('span', `fch-mp-chip${earned ? ' is-active' : ''}`, `${earned ? '✓' : '·'} ${label}`));
    achievements.append(list);
    panel.replaceChildren(box, achievements);
  }

  /* ---------------------------------------------------------------- settings */

  function renderSettings(): void {
    const box = card('Settings');
    const quality = (localStorage.getItem('fch-mp-quality') ?? 'medium') as 'low' | 'medium' | 'high' | 'auto';
    const motion = localStorage.getItem('fch-mp-motion') === 'on';
    const group = (label: string, children: HTMLElement[]): void => {
      const sec = make('div', 'fch-mp-group');
      sec.append(make('h3', 'fch-mp-group-title', label));
      const row = make('div', 'fch-mp-chips');
      row.append(...children);
      sec.append(row);
      box.append(sec);
    };
    group(
      'Graphics',
      (['low', 'medium', 'high', 'auto'] as const).map((q) =>
        act(q, () => {
          localStorage.setItem('fch-mp-quality', q);
          scene.setQuality(q);
          render();
        }, `fch-mp-chip${quality === q ? ' is-active' : ''}`),
      ),
    );
    group('Motion', [
      act(motion ? 'Reduced motion: on' : 'Reduced motion: off', () => {
        localStorage.setItem('fch-mp-motion', motion ? 'off' : 'on');
        scene.setReducedMotion(!motion);
        render();
      }, 'fch-mp-chip'),
    ]);
    group('Session', [
      act('Sign out', () => deps.onSignOut(), 'fch-mp-btn fch-mp-btn-ghost'),
      act('Back to the offline game', () => location.assign('./index.html'), 'fch-mp-btn fch-mp-btn-ghost'),
    ]);
    box.append(
      make(
        'p',
        'fch-mp-muted',
        deps.guest
          ? 'You are playing as a guest. Your coins and wardrobe live on this server and this browser only — connect Google sign-in to keep them.'
          : 'Signed in. Your progress follows your account on any device.',
      ),
    );
    panel.replaceChildren(box);
  }

  /* ---------------------------------------------------------------- match overlay */

  let lastPhase: string = '';

  function renderOverlay(): void {
    overlay.replaceChildren();
    const room = state.room;
    const profile = state.profile;
    if (!room || !profile) {
      overlay.hidden = true;
      return;
    }
    const active = room.phase === 'hiding' || room.phase === 'searching' || room.phase === 'roundEnd';
    const finished = state.matchEnd !== null;
    if (!active && !finished) {
      overlay.hidden = true;
      return;
    }
    overlay.hidden = false;

    const mine = room.players.find((p) => p.id === profile.id);
    const theirs = room.players.find((p) => p.id !== profile.id);
    const bar = make('div', 'fch-mp-matchbar');
    const left = make('div', 'fch-mp-matchbar-side');
    left.append(make('strong', '', mine?.username ?? ''), make('span', 'fch-mp-muted', mine?.role === 'hider' ? 'Hiding' : 'Seeking'));
    const centre = make('div', 'fch-mp-clock');
    const initialMs = clock.remaining(room.endsAt);
    const initialSecs = Math.ceil(initialMs / 1000);
    const clockValue = make('strong', '', `${Math.floor(initialSecs / 60)}:${String(initialSecs % 60).padStart(2, '0')}`);
    centre.append(clockValue, make('span', 'fch-mp-muted', `Round ${room.round}/${room.totalRounds}`));
    const right = make('div', 'fch-mp-matchbar-side fch-mp-right');
    if (theirs) {
      const opponentPortrait = make('span', 'fch-mp-opponent');
      opponentPortrait.innerHTML = avatarPortrait(theirs.avatar, 30, theirs.username);
      right.append(make('strong', '', theirs.username), opponentPortrait);
    }
    bar.append(left, centre, right);
    overlay.append(bar);

    if (room.phase === 'hiding' && mine?.role === 'hider') {
      const cardEl = make('div', 'fch-mp-matchcard');
      cardEl.append(make('h2', '', 'Choose where to hide'));
      cardEl.append(make('p', 'fch-mp-muted', 'Pick a style and a district. Your character is placed somewhere in that crowd — the seeker gets only the slot, never your name.'));
      const styles: { id: 'crowd' | 'sneaky' | 'bold'; label: string; blurb: string }[] = [
        { id: 'crowd', label: 'In the thick of it', blurb: 'Shoulder to shoulder with the busiest crowd.' },
        { id: 'sneaky', label: 'At the edge', blurb: 'The least visible spot that still counts as visible.' },
        { id: 'bold', label: 'Out in the open', blurb: 'Somewhere obvious. Brave.' },
      ];
      for (const style of styles) {
        const btn = act(style.label, () => {
          void hideMe(style.id);
        }, 'fch-mp-btn fch-mp-btn-wide');
        btn.append(make('span', 'fch-mp-btn-blurb', style.blurb));
        cardEl.append(btn);
      }
      overlay.append(cardEl);
    }

    if (room.phase === 'hiding' && mine?.role === 'seeker') {
      const cardEl = make('div', 'fch-mp-matchcard fch-mp-centre-card');
      cardEl.append(make('h2', '', `${theirs?.username ?? 'Your opponent'} is hiding…`));
      cardEl.append(make('p', 'fch-mp-muted', 'The town is being prepared. You will get the crowd to search in a moment.'));
      overlay.append(cardEl);
    }

    if (room.phase === 'searching' && mine?.role === 'seeker' && state.target) {
      const cardEl = make('div', 'fch-mp-matchcard fch-mp-hint-card');
      cardEl.append(make('strong', '', `Find ${state.target.username}`));
      const look = make('span', 'fch-mp-muted', avatarSummary(state.target.avatar));
      cardEl.append(look);
      cardEl.append(make('p', 'fch-mp-muted', 'Tap the person you think it is. A wrong tap costs time.'));
      overlay.append(cardEl);
    }

    if (room.phase === 'searching' && mine?.role === 'hider') {
      const cardEl = make('div', 'fch-mp-matchcard fch-mp-centre-card');
      cardEl.append(make('h2', '', 'You are hidden'));
      cardEl.append(make('p', 'fch-mp-muted', `${theirs?.username ?? 'The seeker'} is hunting. Stand still and enjoy the festival.`));
      overlay.append(cardEl);
    }

    if (state.roundEnd && room.phase === 'roundEnd') {
      const cardEl = make('div', 'fch-mp-matchcard fch-mp-centre-card');
      const won = state.roundEnd.winner === mine?.role;
      cardEl.append(make('h2', '', won ? 'Round won' : 'Round lost'));
      cardEl.append(
        make(
          'p',
          'fch-mp-muted',
          state.roundEnd.reason === 'found'
            ? `Found in ${(state.roundEnd.elapsedMs / 1000).toFixed(1)} seconds.`
            : state.roundEnd.reason === 'timeout'
              ? 'The clock ran out — the hider survived.'
              : 'The hider never picked a spot.',
        ),
      );
      if (state.roundEnd.person !== null) {
        cardEl.append(act('Show me where', () => scene.focusPerson(state.roundEnd!.person ?? 0), 'fch-mp-btn fch-mp-btn-ghost'));
      }
      overlay.append(cardEl);
    }

    if (finished && state.matchEnd) {
      const end = state.matchEnd;
      const mineReward = end.rewards[profile.id];
      const cardEl = make('div', 'fch-mp-matchcard fch-mp-centre-card');
      cardEl.append(make('h2', '', end.winnerId === profile.id ? 'Match won' : end.winnerId === null ? 'A draw' : 'Match lost'));
      const rounds = make('div', 'fch-mp-rounds');
      for (const round of end.rounds) {
        const row = make('div', 'fch-mp-round');
        row.append(make('span', 'fch-mp-muted', `Round ${round.round}`), make('strong', '', round.winner === 'seeker' ? 'Seeker' : 'Hider'));
        row.append(make('span', 'fch-mp-muted', round.reason === 'found' ? `${(round.elapsedMs / 1000).toFixed(1)}s` : round.reason));
        rounds.append(row);
      }
      cardEl.append(rounds);
      if (mineReward) {
        cardEl.append(
          make(
            'p',
            'fch-mp-reward',
            `+${mineReward.coins} coins · +${mineReward.xp} XP${mineReward.levelAfter > mineReward.levelBefore ? ` · level ${mineReward.levelAfter}!` : ''}`,
          ),
        );
      }
      cardEl.append(
        act('Play again', () => {
          state.matchEnd = null;
          socket.emit('room:leave');
          socket.emit('queue:join', { mode: 'quick' });
          render();
        }),
        act('Back to the hub', () => {
          state.matchEnd = null;
          state.round = null;
          state.target = null;
          scene.endSearch();
          socket.emit('room:leave');
          render();
        }, 'fch-mp-btn fch-mp-btn-ghost'),
      );
      overlay.append(cardEl);
    }
  }

  async function hideMe(style: 'crowd' | 'sneaky' | 'bold'): Promise<void> {
    const room = state.room;
    if (!room) return;
    notice('info', 'Looking for a spot in the crowd…');
    const spot = await scene.game.hideForOnline('any', style, `${room.seed}|${room.round}`);
    if (!spot) {
      notice('error', 'No verified spot was found. Try another style.');
      return;
    }
    scene.syncSelfPose();
    socket.emit('hide:place', { person: spot.person, district: spot.district, style });
    notice('info', 'Hidden. Waiting for the seeker.');
  }

  /* ---------------------------------------------------------------- render */

  function render(): void {
    renderHeader();
    renderNav();
    if (!state.profile) return;
    switch (tab) {
      case 'home':
        renderHome();
        break;
      case 'play':
        renderPlay();
        break;
      case 'avatar':
        renderAvatar();
        break;
      case 'shop':
        renderShop();
        break;
      case 'inventory':
        renderInventory();
        break;
      case 'missions':
        renderMissions();
        break;
      case 'board':
        renderBoard();
        break;
      case 'friends':
        renderFriends();
        break;
      case 'profile':
        renderProfile();
        break;
      case 'settings':
        renderSettings();
        break;
    }
    renderOverlay();
    if (state.notice) notice(state.notice.kind, state.notice.text);
  }

  function tick(): void {
    const endsAt = state.room?.endsAt ?? null;
    const clockEl = overlay.querySelector('.fch-mp-clock strong');
    if (clockEl) {
      const ms = clock.remaining(endsAt);
      const total = Math.ceil(ms / 1000);
      clockEl.textContent = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
      clockEl.classList.toggle('is-urgent', ms < 10_000);
    }
    if (state.room && state.room.phase !== lastPhase) {
      lastPhase = state.room.phase;
      render();
    }
  }

  render();
  return {
    render,
    tick,
    setTab(next: Tab) {
      tab = next;
      render();
    },
  };
}

export { CATALOG, itemById, xpForLevel, rankFor };
