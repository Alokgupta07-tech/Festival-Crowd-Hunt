/**
 * The whole wardrobe a player can change, as plain data.
 *
 * It is deliberately a subset of the crowd's `Look` (src/crowd/look.ts): only the fields that make
 * sense as a player choice, and none of the body-proportion dials that keep the crowd varied. The
 * server validates every field against the same option registry the renderer uses, so a crafted
 * request cannot produce a person the renderer has no mesh for.
 */
import { z } from 'zod';

export const SKINS = [0, 1, 2, 3, 4, 5] as const;
export const HAIR_TONES = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

/** Every colour token of the palette (src/core/palette.ts). */
export const COLORS = [
  'coral', 'ivory', 'blue', 'butter', 'sage', 'clay',
  'coralLight', 'coralDeep', 'ivoryShade', 'ivoryDeep',
  'blueLight', 'blueDeep', 'butterLight', 'butterDeep',
  'sageLight', 'sageDeep', 'clayLight', 'clayDeep',
  'timber', 'timberDeep', 'cocoa', 'ink', 'slate', 'stone', 'sand', 'white',
] as const;

export const HAIR_STYLES = ['hair.short', 'hair.long', 'hair.bob', 'hair.bun', 'hair.ponytail', 'hair.curly', 'none'] as const;
export const HATS = [
  'hat.sun', 'hat.cap', 'hat.beret', 'hat.boater', 'hat.beanie', 'hat.top',
  'hat.sailor', 'hat.bobble', 'hat.hard', 'hat.party', 'hat.toque', 'none',
] as const;
export const GLASSES = ['face.glasses.round', 'face.sunglasses', 'none'] as const;
/** Shirt patterns; the numbers are the crowd's own `Pattern` ids. */
export const PATTERNS = [0, 1, 2, 3, 4, 5, 6] as const;
export const PATTERN_NAMES: Readonly<Record<number, string>> = {
  0: 'plain',
  1: 'hoops',
  2: 'pinstripes',
  3: 'polka dots',
  4: 'checks',
  5: 'colour blocks',
  6: 'wide stripes',
};

const color = z.enum(COLORS);
const option = <T extends readonly [string, ...string[]]>(list: T) => z.enum(list);

export const royaleFeatures = z.object({
  build: z.number().int().min(0).max(3).optional(),
  face: z.number().int().min(0).max(3),
  hair: z.number().int().min(0).max(3),
  cut: z.number().int().min(0).max(2),
  tone: z.number().int().min(0).max(3),
}).strict();

export const avatarConfig = z.object({
  royale: royaleFeatures.optional(),
  skin: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  hairTone: z.number().int().min(0).max(8),
  hairStyle: option(HAIR_STYLES),
  hat: option(HATS),
  hatTint: color,
  glasses: option(GLASSES),
  shirt: color,
  shirt2: color,
  pattern: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]),
  patternScale: z.number().min(0.5).max(2.5),
  pants: color,
  shoes: color,
  longSleeves: z.boolean(),
  longLegs: z.boolean(),
});

export type AvatarConfig = z.infer<typeof avatarConfig>;

/** A brand-new player's character: the festival's classic stripes, without the stick. */
export const DEFAULT_AVATAR: AvatarConfig = {
  skin: 1,
  hairTone: 2,
  hairStyle: 'hair.short',
  hat: 'hat.bobble',
  hatTint: 'coral',
  glasses: 'face.glasses.round',
  shirt: 'coral',
  shirt2: 'ivory',
  pattern: 1,
  patternScale: 1.55,
  pants: 'blue',
  shoes: 'cocoa',
  longSleeves: true,
  longLegs: true,
};

/** Presets shown as one-click starting points in the studio. */
export const AVATAR_PRESETS: readonly { readonly id: string; readonly name: string; readonly avatar: AvatarConfig }[] = [
  { id: 'classic', name: 'Classic', avatar: DEFAULT_AVATAR },
  {
    id: 'marigold',
    name: 'Marigold',
    avatar: { ...DEFAULT_AVATAR, shirt: 'butter', shirt2: 'clay', pattern: 3, hat: 'hat.sun', hatTint: 'clay', glasses: 'none', pants: 'timber', skin: 3 },
  },
  {
    id: 'harbour',
    name: 'Harbour',
    avatar: { ...DEFAULT_AVATAR, shirt: 'blue', shirt2: 'white', pattern: 2, hat: 'hat.sailor', hatTint: 'blueDeep', glasses: 'none', pants: 'ivoryShade', hairStyle: 'hair.ponytail', skin: 2 },
  },
  {
    id: 'lantern',
    name: 'Lantern',
    avatar: { ...DEFAULT_AVATAR, shirt: 'sage', shirt2: 'ivory', pattern: 4, hat: 'hat.beret', hatTint: 'sageDeep', glasses: 'face.sunglasses', pants: 'slate', hairStyle: 'hair.curly', skin: 4 },
  },
];

/** Human-readable summary, used by nameplates and the pre-match screen. */
export function avatarSummary(a: AvatarConfig): string {
  const hat = a.hat === 'none' ? 'no hat' : a.hat.replace('hat.', '');
  return `${PATTERN_NAMES[a.pattern] ?? 'plain'} ${a.shirt} shirt, ${hat}`;
}
