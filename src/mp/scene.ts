/**
 * The shared 3D layer for online play: one town, one renderer, two camera modes.
 *
 * - **Hub** — the local avatar walks around the festival with WASD / arrows / a thumb stick, the
 *   camera follows it, the other player in the room appears next to you with a nameplate, emotes and
 *   chat bubbles. Tapping the ground does nothing: the hub is a place to stand, not a puzzle.
 * - **Hunt** — the map from the offline game, unchanged: the seeker gets a busy opening crop away
 *   from the target and clicks people; the hider's avatar is *this same crowd slot* in both towns.
 *
 * The camera is the game's isometric rig (the renderer has no perspective camera — see README), so
 * "third person" here means the camera rides with your character: it follows, and it can be nudged
 * with the pointer the same way the hunt camera can.
 */
import type { AvatarConfig } from '../../shared/avatar';
import { emoteById } from '../../shared/catalog';
import type { PlayerCard } from '../../shared/mp';
import { type ViewSpec, basePpm, clampView, projectPoint } from '../game/composition';
import { Game } from '../game/game';
import { Engine, type QualityName } from '../render/engine';
import { Town } from '../world/town';
import type { DistrictId } from '../world/layout';
import { avatarToLook } from './avatar';

const IDLE = 'idle.hips';
const WALK = 'walk.armin';
const RUN = 'jog.run';
const JUMP = 'starjump.jump';

const WALK_SPEED = 3.4;
const RUN_SPEED = 6.6;
const JUMP_MS = 620;

export interface Pose {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly move: 'idle' | 'walk' | 'run' | 'jump';
}

interface Remote {
  readonly card: PlayerCard;
  readonly person: number;
  x: number;
  z: number;
  heading: number;
  move: Pose['move'];
  emoteUntil: number;
  bubbleUntil: number;
  plate: HTMLElement;
  bubble: HTMLElement;
}

export interface MpScene {
  readonly engine: Engine;
  readonly game: Game;
  readonly town: Town;
  readonly seed: string;
  setLocalAvatar(avatar: AvatarConfig): void;
  setLocalCard(card: PlayerCard | null): void;
  upsertRemote(card: PlayerCard): void;
  removeRemote(id: string): void;
  setRemotePose(id: string, pose: Omit<Pose, 'move'> & { readonly move: Pose['move'] }): void;
  playEmote(playerId: string, emoteId: string): void;
  showBubble(playerId: string, text: string): void;
  /** thumb stick (-1..1 each), merged with the keyboard */
  setStick(x: number, y: number, run: boolean): void;
  jump(): void;
  emote(emoteId: string): void;
  toggleRun(on: boolean): void;
  beginSearch(target: { readonly person: number; readonly avatar: AvatarConfig; readonly seed: string }): void;
  endSearch(): void;
  focusPerson(person: number): void;
  focusSelf(): void;
  /** pull the local position/label/outfit back from the town after a hide */
  syncSelfPose(): void;
  onLocalPose: ((pose: Pose) => void) | null;
  onOnlineClaim: ((person: number) => void) | null;
  setReducedMotion(on: boolean): void;
  setQuality(quality: QualityName): void;
  /** GPU trouble: the browser took the context away, or gave it back */
  onContextEvent: ((event: 'lost' | 'restored', losses: number) => void) | null;
  dispose(): void;
}

export async function createScene(options: {
  readonly host: HTMLElement;
  readonly plateLayer: HTMLElement;
  readonly onProgress: (progress: number) => void;
  readonly avatar: AvatarConfig;
  readonly card: PlayerCard;
}): Promise<MpScene> {
  const engine = new Engine(options.host);
  const game = new Game(engine);
  /* forwarded to whoever mounts the scene; see MpScene.onContextEvent */
  let contextHandler: ((event: 'lost' | 'restored', losses: number) => void) | null = null;
  engine.onContextLost = (losses) => contextHandler?.('lost', losses);
  engine.onContextRestored = () => contextHandler?.('restored', engine.contextLosses);
  /* the Game constructor claims taps for solo play; remember it and hand it back for hunts */
  const huntTap = engine.rig.onTap;
  engine.rig.onTap = null;

  /* One fixed seed for online play: the seeker has to click the same crowd slot the hider took over,
   * so every client must build byte-for-byte the same town. Bump this (and WORLD_VERSION) whenever
   * the generator changes, or a cached build and a fresh one would disagree about who is where. */
  const seed = 'festival-online-v1';
  let town: Town | null = null;
  let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* the hub is declared further down; the frame system only ever calls through this hook, so it can
   * be registered before the town exists without touching a half-initialised binding */
  let stepHub: (animDt: number) => void = () => undefined;
  engine.addSystem({
    update(animDt, e) {
      if (town) town.update(animDt, e, reducedMotion);
      game.update(animDt);
      stepHub(animDt);
    },
  });
  engine.dynamicShadows = () => (town ? town.crowd.currentTier >= 1 && town.crowd.castShadows : false);

  const built = await Town.create(seed, options.onProgress);
  town = built;
  engine.scene.add(built.group);
  await game.attach(built, seed);
  engine.start();

  const remotes = new Map<string, Remote>();
  let localCard: PlayerCard = options.card;
  let localAvatar: AvatarConfig = options.avatar;
  let localPerson = built.hero.person;
  let heading = built.hero.spot.heading;
  let emoteUntil = 0;
  let jumpStartedAt = 0;
  let lastSent = 0;
  const stick = { x: 0, y: 0, run: false };
  const keys = new Set<string>();
  const pos = { x: built.hero.spot.x, z: built.hero.spot.z, y: built.hero.spot.y };
  let searching = false;

  built.setHeroLook(avatarToLook(localAvatar));

  /* --------------------------------------------------------------- hub plate */

  const localBubble = document.createElement('div');
  localBubble.className = 'fch-mp-bubble fch-mp-bubble-self';
  let localBubbleUntil = 0;

  const localPlate = document.createElement('div');
  localPlate.className = 'fch-mp-plate fch-mp-plate-self';
  options.plateLayer.append(localBubble, localPlate);

  const paintPlate = (el: HTMLElement, card: PlayerCard): void => {
    el.replaceChildren();
    const name = document.createElement('span');
    name.className = `fch-mp-plate-name fch-plate-${card.nameplate}`;
    name.textContent = card.username;
    const meta = document.createElement('span');
    meta.className = 'fch-mp-plate-meta';
    meta.textContent = `Lv${card.level} · ${card.rank}`;
    el.append(name, meta);
  };
  paintPlate(localPlate, localCard);

  /* -------------------------------------------------------------------- keys */

  const onKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    if (searching) return;
    const key = event.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      keys.add(key);
      event.preventDefault();
    }
    if (key === 'shift') stick.run = true;
    if (key === ' ') {
      scene.jump();
      event.preventDefault();
    }
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase();
    keys.delete(key);
    if (key === 'shift') stick.run = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  /* -------------------------------------------------------------------- hub */

  const hub = {
    step(animDt: number): void {
      if (!town) return;
      if (searching || animDt <= 0) {
        hub.updatePlates();
        return;
      }
      let dx = stick.x;
      let dz = stick.y;
      if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
      if (keys.has('d') || keys.has('arrowright')) dx += 1;
      if (keys.has('w') || keys.has('arrowup')) dz -= 1;
      if (keys.has('s') || keys.has('arrowdown')) dz += 1;
      const len = Math.hypot(dx, dz);
      const running = stick.run || keys.has('shift');
      const now = performance.now();
      const jumping = now - jumpStartedAt < JUMP_MS;
      let move: Pose['move'] = 'idle';
      if (len > 0.01) {
        dx /= len;
        dz /= len;
        /* the isometric camera is rotated: screen-up is not world-north */
        const az = engine.rig.state.azimuth;
        const wx = dx * Math.cos(az) - dz * Math.sin(az);
        const wz = dx * Math.sin(az) + dz * Math.cos(az);
        const speed = running ? RUN_SPEED : WALK_SPEED;
        const nx = Math.max(-134, Math.min(134, pos.x + wx * speed * animDt));
        const nz = Math.max(-98, Math.min(98, pos.z + wz * speed * animDt));
        pos.x = nx;
        pos.z = nz;
        heading = Math.atan2(wx, wz);
        move = running ? 'run' : 'walk';
      }
      if (jumping) move = 'jump';
      const clipId = now < emoteUntil ? (emoteById(hub.emoteId)?.clip ?? IDLE) : move === 'idle' ? IDLE : move === 'run' ? RUN : move === 'jump' ? JUMP : WALK;
      town.posePerson(localPerson, { x: pos.x, z: pos.z, y: pos.y, heading, clipId });
      const total = engine.rig.state;
      const view: ViewSpec = { x: pos.x, z: pos.z - 2, azimuth: total.azimuth, elevation: total.elevation, ppm: Math.max(total.ppm, basePpm(engine.rig.size.width, engine.rig.size.height) * 1.35) };
      engine.rig.setView(clampView(view, engine.rig.size.width, engine.rig.size.height));

      if (now - lastSent > 120) {
        lastSent = now;
        scene.onLocalPose?.({ x: pos.x, z: pos.z, heading, move });
      }
      hub.updatePlates();
    },
    emoteId: 'wave',
    updatePlates(): void {
      if (!town) return;
      const { width, height } = engine.rig.size;
      const s = engine.rig.state;
      const view: ViewSpec = { x: s.x, z: s.z, azimuth: s.azimuth, elevation: s.elevation, ppm: s.ppm };
      const place = (el: HTMLElement, x: number, y: number, z: number, visible: boolean): void => {
        if (!visible) {
          el.style.opacity = '0';
          return;
        }
        const p = projectPoint(view, width, height, x, y + 2.2, z);
        const off = p.x < -80 || p.x > width + 80 || p.y < -40 || p.y > height + 60;
        el.style.opacity = off ? '0' : '1';
        el.style.transform = `translate(-50%, -100%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      };
      place(localPlate, pos.x, pos.y, pos.z, performance.now() >= localBubbleUntil);
      place(localBubble, pos.x, pos.y + 0.35, pos.z, performance.now() < localBubbleUntil);
      for (const remote of remotes.values()) {
        place(remote.plate, remote.x, 0, remote.z, true);
        place(remote.bubble, remote.x, 0, remote.z, performance.now() < remote.bubbleUntil);
      }
    },
  };

  stepHub = (animDt: number) => hub.step(animDt);

  const scene: MpScene = {
    engine,
    game,
    get town() {
      return town as Town;
    },
    get seed() {
      return seed;
    },
    setLocalAvatar(avatar) {
      localAvatar = avatar;
      built.setHeroLook(avatarToLook(avatar));
    },
    setLocalCard(card) {
      if (!card) return;
      localCard = card;
      paintPlate(localPlate, card);
    },
    upsertRemote(card) {
      const existing = remotes.get(card.id);
      if (existing) {
        existing.plate.remove();
        existing.bubble.remove();
        remotes.delete(card.id);
      }
      const angle = (remotes.size + 1) * 1.9;
      const x = pos.x + Math.cos(angle) * 1.8;
      const z = pos.z + Math.sin(angle) * 1.8;
      const person = built.addActor(avatarToLook(card.avatar), { x, y: pos.y, z, heading: angle }, IDLE, 'market' as DistrictId);
      const plate = document.createElement('div');
      plate.className = 'fch-mp-plate';
      paintPlate(plate, card);
      const bubble = document.createElement('div');
      bubble.className = 'fch-mp-bubble';
      options.plateLayer.append(plate, bubble);
      remotes.set(card.id, { card, person, x, z, heading: angle, move: 'idle', emoteUntil: 0, bubbleUntil: 0, plate, bubble });
    },
    removeRemote(id) {
      const remote = remotes.get(id);
      if (!remote) return;
      remote.plate.remove();
      remote.bubble.remove();
      built.posePerson(remote.person, { scale: 0.0001 });
      remotes.delete(id);
    },
    setRemotePose(id, pose) {
      const remote = remotes.get(id);
      if (!remote) return;
      remote.x = pose.x;
      remote.z = pose.z;
      remote.heading = pose.heading;
      remote.move = pose.move;
      const clipId =
        performance.now() < remote.emoteUntil
          ? IDLE
          : pose.move === 'run'
            ? RUN
            : pose.move === 'walk'
              ? WALK
              : pose.move === 'jump'
                ? JUMP
                : IDLE;
      built.posePerson(remote.person, { x: pose.x, z: pose.z, heading: pose.heading, clipId });
    },
    playEmote(playerId, emoteId) {
      const clip = emoteById(emoteId)?.clip;
      if (!clip) return;
      if (playerId === localCard.id) {
        hub.emoteId = emoteId;
        emoteUntil = performance.now() + 2400;
        return;
      }
      const remote = remotes.get(playerId);
      if (!remote) return;
      remote.emoteUntil = performance.now() + 2400;
      built.posePerson(remote.person, { clipId: clip });
    },
    showBubble(playerId, text) {
      if (playerId === localCard.id) {
        localBubble.textContent = text;
        localBubbleUntil = performance.now() + 6000;
        return;
      }
      const remote = remotes.get(playerId);
      if (!remote) return;
      remote.bubble.textContent = text;
      remote.bubbleUntil = performance.now() + 6000;
    },
    setStick(x, y, run) {
      stick.x = Math.max(-1, Math.min(1, x));
      stick.y = Math.max(-1, Math.min(1, y));
      stick.run = run;
    },
    jump() {
      if (searching) return;
      jumpStartedAt = performance.now();
    },
    emote(emoteId) {
      scene.playEmote(localCard.id, emoteId);
    },
    toggleRun(on) {
      stick.run = on;
    },
    beginSearch(target) {
      searching = true;
      engine.rig.onTap = huntTap;
      game.onOnlineClaim = (person) => scene.onOnlineClaim?.(person);
      game.beginOnlineSearch(target.person, avatarToLook(target.avatar), target.seed);
      built.posePerson(localPerson, { scale: 0.0001 });
      localPlate.style.opacity = '0';
    },
    endSearch() {
      searching = false;
      engine.rig.onTap = null;
      game.endOnlineSearch();
      built.posePerson(localPerson, { scale: 1 });
    },
    focusPerson(person) {
      const pose = town ? town.personPose(person) : null;
      if (!pose) return;
      engine.rig.setView(clampView({ x: pose.x, z: pose.z, azimuth: engine.rig.state.azimuth, elevation: engine.rig.state.elevation, ppm: engine.rig.state.ppm * 1.6 }, engine.rig.size.width, engine.rig.size.height), true);
    },
    onLocalPose: null,
    onOnlineClaim: null,
    setReducedMotion(on) {
      reducedMotion = on;
    },
    setQuality(quality) {
      game.setQuality(quality);
    },
    get onContextEvent() {
      return contextHandler;
    },
    set onContextEvent(handler) {
      contextHandler = handler;
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      localPlate.remove();
      for (const remote of remotes.values()) {
        remote.plate.remove();
        remote.bubble.remove();
      }
      remotes.clear();
      localBubble.remove();
      engine.scene.remove(built.group);
      /* release the GPU: the renderer keeps its context (and the whole 10,700-person town's buffers)
       * alive until it is told otherwise, and a browser only hands out so many contexts per page */
      engine.dispose();
    },
    syncSelfPose() {
      const spot = built.hero.spot;
      pos.x = spot.x;
      pos.z = spot.z;
      pos.y = spot.y;
      heading = spot.heading;
      /* the offline hiding flow dresses the hero as a disguise; online the seeker must see the
       * player's own outfit, so put it back on the spot the avatar actually occupies */
      built.setHeroLook(avatarToLook(localAvatar));
      built.posePerson(localPerson, { x: pos.x, y: pos.y, z: pos.z, heading, clipId: IDLE });
    },
    focusSelf() {
      engine.rig.setView(
        clampView({ x: pos.x, z: pos.z, azimuth: engine.rig.state.azimuth, elevation: engine.rig.state.elevation, ppm: engine.rig.state.ppm * 2.1 }, engine.rig.size.width, engine.rig.size.height),
        true,
      );
    },
  };
  return scene;
}
