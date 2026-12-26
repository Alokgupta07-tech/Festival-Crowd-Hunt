/**
 * Contract between the game logic (src/game) and the HUD (src/ui).
 * The HUD only reads immutable GameState snapshots and calls GameApi methods; it never touches the
 * renderer, the camera or the world directly.
 */
export type QualitySetting = 'auto' | 'low' | 'medium' | 'high';

/** 0 = no hint yet, 1 = district named, 2 = vicinity ring shown, 3 = explicit reveal. */
export type HintLevel = 0 | 1 | 2 | 3;

/** solo = one player searches straight away; duo = pass & play, one hides then one searches. */
export type GameMode = 'solo' | 'duo';

/** Whose turn it is in a pass-and-play round. */
export type Turn = 'hider' | 'finder';

/** How daring the hider's spot should be. */
export type HideStyle = 'crowd' | 'sneaky' | 'bold';

/** A hiding area: one district, or the whole town. */
export type HideArea = string;

export type GameStatus = 'loading' | 'hiding' | 'pass' | 'playing' | 'won';

export interface SecondaryTarget {
  readonly id: string;
  /** short label, e.g. "the juggler" */
  readonly label: string;
  readonly found: boolean;
}

export interface ClickFeedback {
  /** hit = the hero, secondary = an optional search object, decoy = a look-alike, miss = anything else */
  readonly kind: 'hit' | 'secondary' | 'decoy' | 'miss';
  /** canvas-relative CSS pixels of the click */
  readonly x: number;
  readonly y: number;
  /** monotonically increasing id so the HUD can restart its animation */
  readonly serial: number;
  /** optional short message, e.g. "Close! Same hat, wrong shirt." */
  readonly message: string | null;
}

/** One selectable disguise on the hider's card. */
export interface DisguiseChoice {
  readonly id: string;
  readonly label: string;
  readonly blurb: string;
}

/** One selectable hiding area on the hider's card. */
export interface HideAreaChoice {
  readonly id: HideArea;
  readonly name: string;
  /** how many verified standing spots this area offers (rough guide for the hider) */
  readonly spots: number;
}

export interface GameState {
  readonly status: GameStatus;
  /** human-readable puzzle seed shown in the HUD and accepted by newPuzzle() */
  readonly seed: string;
  readonly paused: boolean;
  readonly reducedMotion: boolean;
  readonly quality: QualitySetting;
  readonly hintLevel: HintLevel;
  /** text for the current hint level, or null */
  readonly hintText: string | null;
  readonly elapsedMs: number;
  readonly wrongClicks: number;
  readonly hintsUsed: number;
  readonly secondary: readonly SecondaryTarget[];
  readonly lastClick: ClickFeedback | null;
  /** screen position (CSS px) of the hint ring / found marker when one should be drawn, else null */
  readonly marker: { readonly x: number; readonly y: number; readonly radius: number; readonly kind: 'vicinity' | 'reveal' | 'found' } | null;
  /** loading progress 0..1 while status === 'loading' */
  readonly progress: number;

  /* ---------------------------------------------------------- pass & play (2 players) */
  readonly mode: GameMode;
  readonly turn: Turn;
  /** id of the disguise in play */
  readonly disguise: string;
  /** the area the hider asked for; 'any' means anywhere in town */
  readonly hideArea: HideArea;
  readonly hideStyle: HideStyle;
  /** how many verified standing spots the current area offers */
  readonly spots: number;
  /** true once the hider has actually been placed this round */
  readonly hidden: boolean;
  /** how many extra objects the finder wants to hunt as well as Ziggy */
  readonly bonusGoal: number;
  /** the district Ziggy ended up in, revealed only after the find (null until then) */
  readonly reveal: string | null;
}

export interface GameApi {
  getState(): GameState;
  /** Subscribe to state changes; returns an unsubscribe function. Called at most once per frame. */
  subscribe(listener: (state: GameState) => void): () => void;
  setPaused(paused: boolean): void;
  /**
   * Hold the game before play begins (the how-to-play card is up): while waiting, the clock does
   * not run and the town cannot be moved or clicked. The scene itself keeps animating.
   */
  setWaiting(waiting: boolean): void;
  setReducedMotion(on: boolean): void;
  setQuality(q: QualitySetting): void;
  /** Advance to the next hint level (1 → 2 → 3). Level 3 (reveal) must be confirmed by the HUD first. */
  requestHint(): void;
  resetView(): void;
  zoomBy(factor: number): void;
  rotateBy(radians: number): void;
  /** Same town layout, same hero position, cleared progress. */
  restart(): void;
  /** New hero position from a seed string (random when omitted). */
  newPuzzle(seed?: string): void;
  /** Draw the code-built 3D reference portrait of the hero into a canvas owned by the HUD. */
  renderPortrait(canvas: HTMLCanvasElement): void;

  /* ---------------------------------------------------------- pass & play (2 players) */
  /** Every disguise the hider can pick. */
  readonly disguiseOptions: readonly DisguiseChoice[];
  /** Every hiding area the hider can pick (all districts plus "anywhere"). */
  readonly hideAreaOptions: readonly HideAreaChoice[];
  /** solo or two-player pass & play; switching to duo restarts the round at the hiding step */
  setMode(mode: GameMode): void;
  /** hider: pick the outfit the finder will be told to look for */
  chooseDisguise(id: string): void;
  /** hider: pick the area to hide in */
  chooseHideArea(area: HideArea): void;
  /** hider: pick how daring the spot should be */
  chooseHideStyle(style: HideStyle): void;
  /** hider: place Ziggy in the chosen area (verified visible from every angle the player can pan to) */
  hideNow(): void;
  /** hider: same choices, a different spot */
  rerollHidingSpot(): void;
  /** hider: hide the card and put the hand-over screen up */
  passToFinder(): void;
  /** finder: drop the curtain and start the clock */
  beginFinding(): void;
  /** finder: how many extra objects to hunt for besides Ziggy (0 = just Ziggy) */
  setBonusGoal(n: number): void;
}
