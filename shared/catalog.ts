/**
 * Cosmetic catalogue and emote list.
 *
 * Every item maps onto something the crowd renderer can already draw: a hat, a hairstyle, a shirt
 * colour, a shirt pattern, a nameplate style, or one of the 291 baked animation clips. Nothing here
 * invents new meshes, and nothing here changes reach, speed or visibility — cosmetics are looks
 * only, so the shop can never sell an advantage.
 */
import type { AvatarConfig } from './avatar.ts';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type Slot = 'hat' | 'hair' | 'glasses' | 'shirt' | 'pattern' | 'pants' | 'shoes' | 'emote' | 'nameplate';

export interface Emote {
  readonly id: string;
  /** the authored clip this emote plays (see src/crowd/clips) */
  readonly clip: string;
  readonly name: string;
}

/** Emotes available to everyone from the first login. */
export const FREE_EMOTES: readonly Emote[] = [
  { id: 'wave', clip: 'sway.wave', name: 'Wave' },
  { id: 'hello', clip: 'greet.bigwave', name: 'Hello' },
  { id: 'clap', clip: 'cheer.clap', name: 'Clap' },
  { id: 'laugh', clip: 'talk.laugh', name: 'Laugh' },
];

/** Emotes that have to be bought, with the clip each one plays. */
export const SHOP_EMOTES: readonly Emote[] = [
  { id: 'dance', clip: 'groove.shimmy', name: 'Dance' },
  { id: 'jig', clip: 'jig.kick', name: 'Jig' },
  { id: 'celebrate', clip: 'cheer.fistpump', name: 'Celebrate' },
  { id: 'victory', clip: 'starjump.jump', name: 'Victory jump' },
  { id: 'bow', clip: 'greet.bow', name: 'Bow' },
  { id: 'handshake', clip: 'greet.handshake', name: 'Handshake' },
  { id: 'surprise', clip: 'comedy.startle', name: 'Surprise' },
  { id: 'ohno', clip: 'comedy.facepalm', name: 'Oh no' },
  { id: 'point', clip: 'point.across', name: 'Point' },
  { id: 'guitar', clip: 'guitar.strum', name: 'Air guitar' },
];

export const ALL_EMOTES: readonly Emote[] = [...FREE_EMOTES, ...SHOP_EMOTES];

export function emoteById(id: string): Emote | undefined {
  return ALL_EMOTES.find((e) => e.id === id);
}

/** Nameplate styles: pure CSS classes on the client. */
export interface NameplateStyle {
  readonly id: string;
  readonly name: string;
  readonly className: string;
}

export const NAMEPLATES: readonly NameplateStyle[] = [
  { id: 'plain', name: 'Paper', className: 'fch-plate-plain' },
  { id: 'coral', name: 'Coral', className: 'fch-plate-coral' },
  { id: 'gold', name: 'Golden hour', className: 'fch-plate-gold' },
  { id: 'night', name: 'Night market', className: 'fch-plate-night' },
];

export interface ShopItem {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly slot: Slot;
  readonly rarity: Rarity;
  readonly price: number;
  /** the change applied to the avatar, or the emote / nameplate id */
  readonly value: Partial<AvatarConfig> | string;
  /** colour used for the little preview chip */
  readonly swatch: string;
}

export const SHOP_ITEMS: readonly ShopItem[] = [
  /* ---------------------------------------------------------------- hats */
  { id: 'hat.sun', name: 'Straw sun hat', description: 'Wide brim, festival standard issue.', slot: 'hat', rarity: 'common', price: 120, value: { hat: 'hat.sun' }, swatch: '#E8CFA0' },
  { id: 'hat.cap', name: 'Deckhand cap', description: 'Keeps the spray out of your eyes.', slot: 'hat', rarity: 'common', price: 120, value: { hat: 'hat.cap' }, swatch: '#8EB8E0' },
  { id: 'hat.boater', name: 'Boater', description: 'Slightly too formal for a funfair.', slot: 'hat', rarity: 'rare', price: 240, value: { hat: 'hat.boater' }, swatch: '#F2D27A' },
  { id: 'hat.top', name: 'Top hat', description: 'For people who take games seriously.', slot: 'hat', rarity: 'epic', price: 480, value: { hat: 'hat.top' }, swatch: '#3E2C2A' },
  { id: 'hat.party', name: 'Party hat', description: 'Pointy, striped, undignified. Perfect.', slot: 'hat', rarity: 'rare', price: 260, value: { hat: 'hat.party' }, swatch: '#F28B82' },
  { id: 'hat.toque', name: 'Chef toque', description: 'Instantly trustworthy near food stalls.', slot: 'hat', rarity: 'epic', price: 460, value: { hat: 'hat.toque' }, swatch: '#FFFFFF' },
  { id: 'hat.none', name: 'No hat', description: 'Let the crowd see your hair.', slot: 'hat', rarity: 'common', price: 0, value: { hat: 'none' }, swatch: '#D9B8A8' },

  /* ---------------------------------------------------------------- hair */
  { id: 'hair.long', name: 'Long hair', description: 'Loose and wind-blown.', slot: 'hair', rarity: 'common', price: 90, value: { hairStyle: 'hair.long' }, swatch: '#7A5648' },
  { id: 'hair.bun', name: 'Hair bun', description: 'Tidy, practical, secretly the best hider hair.', slot: 'hair', rarity: 'common', price: 90, value: { hairStyle: 'hair.bun' }, swatch: '#5B4038' },
  { id: 'hair.curly', name: 'Curls', description: 'Volume that survives a sea breeze.', slot: 'hair', rarity: 'rare', price: 200, value: { hairStyle: 'hair.curly' }, swatch: '#3E2C2A' },
  { id: 'hair.ponytail', name: 'Ponytail', description: 'Ready to run for the good stalls.', slot: 'hair', rarity: 'rare', price: 180, value: { hairStyle: 'hair.ponytail' }, swatch: '#A9806A' },

  /* ---------------------------------------------------------------- glasses */
  { id: 'glasses.round', name: 'Round glasses', description: 'The classic look.', slot: 'glasses', rarity: 'common', price: 70, value: { glasses: 'face.glasses.round' }, swatch: '#8EB8E0' },
  { id: 'glasses.sun', name: 'Sunglasses', description: 'Hiding is easier when nobody can see your eyes.', slot: 'glasses', rarity: 'rare', price: 220, value: { glasses: 'face.sunglasses' }, swatch: '#3E2C2A' },

  /* ---------------------------------------------------------------- shirts */
  { id: 'shirt.butter', name: 'Butter yellow tee', description: 'Warm, sunny, slightly loud.', slot: 'shirt', rarity: 'common', price: 150, value: { shirt: 'butter' }, swatch: '#F2D27A' },
  { id: 'shirt.sage', name: 'Sage shirt', description: 'Blends into the gardens district.', slot: 'shirt', rarity: 'common', price: 150, value: { shirt: 'sage' }, swatch: '#9DC3A6' },
  { id: 'shirt.blue', name: 'Harbour blue', description: 'The colour of the boat parade.', slot: 'shirt', rarity: 'common', price: 150, value: { shirt: 'blue' }, swatch: '#8EB8E0' },
  { id: 'shirt.white', name: 'Fresh white', description: 'Brave choice at a food festival.', slot: 'shirt', rarity: 'rare', price: 280, value: { shirt: 'white' }, swatch: '#FFFFFF' },
  { id: 'shirt.clay', name: 'Terracotta', description: 'Kiln-fired festival energy.', slot: 'shirt', rarity: 'rare', price: 260, value: { shirt: 'clay' }, swatch: '#C98F6B' },
  { id: 'shirt.ink', name: 'Midnight shirt', description: 'For the evening lanterns.', slot: 'shirt', rarity: 'epic', price: 520, value: { shirt: 'ink' }, swatch: '#3E2C2A' },

  /* ---------------------------------------------------------------- patterns */
  { id: 'pattern.hoops', name: 'Hooped pattern', description: 'The town favourite.', slot: 'pattern', rarity: 'common', price: 100, value: { pattern: 1, patternScale: 1.55 }, swatch: '#F28B82' },
  { id: 'pattern.dots', name: 'Polka dots', description: 'Cheerful and terrible to describe to a seeker.', slot: 'pattern', rarity: 'rare', price: 240, value: { pattern: 3, patternScale: 1.25 }, swatch: '#8EB8E0' },
  { id: 'pattern.checks', name: 'Checks', description: 'Looks like a picnic blanket, in a good way.', slot: 'pattern', rarity: 'rare', price: 240, value: { pattern: 4, patternScale: 1.1 }, swatch: '#9DC3A6' },
  { id: 'pattern.pinstripe', name: 'Pinstripes', description: 'Almost smart.', slot: 'pattern', rarity: 'common', price: 120, value: { pattern: 2, patternScale: 1.35 }, swatch: '#D9B8A8' },
  { id: 'pattern.wide', name: 'Wide stripes', description: 'Maximum horizontal.', slot: 'pattern', rarity: 'epic', price: 400, value: { pattern: 6, patternScale: 1.6 }, swatch: '#C98F6B' },

  /* ---------------------------------------------------------------- trousers */
  { id: 'pants.ivory', name: 'Ivory trousers', description: 'Bright, bold, dust-magnet.', slot: 'pants', rarity: 'common', price: 140, value: { pants: 'ivoryShade' }, swatch: '#F7F3EE' },
  { id: 'pants.slate', name: 'Slate trousers', description: 'Quiet and reliable.', slot: 'pants', rarity: 'common', price: 140, value: { pants: 'slate' }, swatch: '#6F7B8C' },
  { id: 'pants.timber', name: 'Timber trousers', description: 'Workshop chic.', slot: 'pants', rarity: 'rare', price: 260, value: { pants: 'timber' }, swatch: '#A9806A' },

  /* ---------------------------------------------------------------- shoes */
  { id: 'shoes.white', name: 'White sneakers', description: 'Clean until lunchtime.', slot: 'shoes', rarity: 'common', price: 90, value: { shoes: 'white' }, swatch: '#FFFFFF' },
  { id: 'shoes.coral', name: 'Coral boots', description: 'Harbour-proof.', slot: 'shoes', rarity: 'rare', price: 220, value: { shoes: 'coralDeep' }, swatch: '#E9736A' },

  /* ---------------------------------------------------------------- nameplates */
  { id: 'plate.coral', name: 'Coral nameplate', description: 'Warm and easy to spot.', slot: 'nameplate', rarity: 'common', price: 180, value: 'coral', swatch: '#F28B82' },
  { id: 'plate.gold', name: 'Golden hour nameplate', description: 'Sunset gradient behind your name.', slot: 'nameplate', rarity: 'epic', price: 520, value: 'gold', swatch: '#F2D27A' },
  { id: 'plate.night', name: 'Night market nameplate', description: 'Lantern-lit lettering.', slot: 'nameplate', rarity: 'rare', price: 340, value: 'night', swatch: '#3E2C2A' },
];

/** Paid emotes become shop items too, so one purchase flow covers everything. */
export const EMOTE_ITEMS: readonly ShopItem[] = SHOP_EMOTES.map((e) => ({
  id: `emote.${e.id}`,
  name: e.name,
  description: `Play the ${e.name.toLowerCase()} animation in the hub and in matches.`,
  slot: 'emote' as const,
  rarity: 'rare' as const,
  price: 300,
  value: e.id,
  swatch: '#9DC3A6',
}));

export const CATALOG: readonly ShopItem[] = [...SHOP_ITEMS, ...EMOTE_ITEMS];

export function itemById(id: string): ShopItem | undefined {
  return CATALOG.find((i) => i.id === id);
}

export const RARITY_COLOR: Readonly<Record<Rarity, string>> = {
  common: '#8C8F96',
  rare: '#2C6EA8',
  epic: '#8B5FBF',
  legendary: '#C8941F',
};

/** Items everyone owns without buying anything: the free emotes and the plain nameplate. */
export const STARTER_ITEMS: readonly string[] = ['plate.plain', 'hat.none', ...FREE_EMOTES.map((e) => `emote.${e.id}`)];
