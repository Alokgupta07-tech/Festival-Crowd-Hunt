/**
 * Disguises for the two-player "pass & play" mode.
 *
 * In solo mode the hero always wears his classic outfit. In a pass-and-play round the hider picks
 * one of these looks first, so the finder is told exactly what to search for on the hand-over card.
 * Every disguise is a complete `Look`, so the crowd, the picking buffer and the visibility probe
 * all treat him as an ordinary person.
 */
import { Cat, Pattern } from '../crowd/skeleton';
import { HERO_LOOK, type Look } from '../crowd/look';

export interface Disguise {
  readonly id: string;
  /** short name shown on buttons */
  readonly label: string;
  /** what the finder is told to look for (never where he is) */
  readonly blurb: string;
  readonly look: Look;
}

/** Shared body settings: the hero is a normal adult, just slightly easier to pick out. */
const BODY = {
  build: 0.96,
  scale: 1.05,
  headScale: 1.1,
  longSleeves: true,
  longLegs: true,
  lower: null,
  face: 0,
} as const;

export const DISGUISES: readonly Disguise[] = [
  {
    id: 'classic',
    label: 'Classic stripes',
    blurb: 'red-and-white hooped shirt, red bobble hat, round glasses, walking stick',
    look: HERO_LOOK,
  },
  {
    id: 'polka',
    label: 'Polka dots',
    blurb: 'blue shirt with white polka dots, straw boater hat, sunglasses, umbrella',
    look: {
      ...BODY,
      skin: 1,
      hairTone: 1,
      hairStyle: 'hair.bob',
      hat: 'hat.boater',
      hatTint: 'butter',
      glasses: 'face.sunglasses',
      shirt: 'blue',
      shirt2: 'ivory',
      pattern: Pattern.Dots,
      patternScale: 1.25,
      pants: 'ivoryShade',
      shoes: 'timberDeep',
      extras: [{ key: 'hold.umbrella', cat: Cat.HandR }],
    },
  },
  {
    id: 'check',
    label: 'Green checks',
    blurb: 'green-and-white checked shirt, wide green sun hat, orange balloon',
    look: {
      ...BODY,
      skin: 2,
      hairTone: 6,
      hairStyle: 'hair.curly',
      hat: 'hat.sun',
      hatTint: 'sageDeep',
      glasses: null,
      shirt: 'sage',
      shirt2: 'ivory',
      pattern: Pattern.Check,
      patternScale: 1.1,
      pants: 'blueDeep',
      shoes: 'cocoa',
      extras: [{ key: 'hold.balloon', cat: Cat.HandR, tint: 'clay' }],
    },
  },
  {
    id: 'wide',
    label: 'Wide stripes',
    blurb: 'brown-and-yellow wide stripes, white cap, round glasses, green backpack',
    look: {
      ...BODY,
      skin: 3,
      hairTone: 0,
      hairStyle: 'hair.short',
      hat: 'hat.cap',
      hatTint: 'white',
      glasses: 'face.glasses.round',
      shirt: 'clayDeep',
      shirt2: 'butter',
      pattern: Pattern.WideStripe,
      patternScale: 1.6,
      pants: 'slate',
      shoes: 'ink',
      extras: [{ key: 'back.pack', cat: Cat.Back, tint: 'sageDeep' }],
    },
  },
  {
    id: 'sailor',
    label: 'Sailor',
    blurb: 'light-blue striped shirt, dark sailor hat, white trousers, canvas bag',
    look: {
      ...BODY,
      skin: 4,
      hairTone: 3,
      hairStyle: 'hair.ponytail',
      hat: 'hat.sailor',
      hatTint: 'blueDeep',
      glasses: null,
      shirt: 'blueLight',
      shirt2: 'white',
      pattern: Pattern.VStripe,
      patternScale: 1.35,
      pants: 'ivoryDeep',
      shoes: 'blueDeep',
      extras: [{ key: 'hold.bag', cat: Cat.HandR, tint: 'timber' }],
    },
  },
  {
    id: 'bobble-blue',
    label: 'Blue bobble',
    blurb: 'solid butter-yellow shirt, blue bobble hat, blue trousers, no glasses',
    look: {
      ...BODY,
      skin: 5,
      hairTone: 8,
      hairStyle: null,
      hat: 'hat.bobble',
      hatTint: 'blueDeep',
      glasses: null,
      shirt: 'butter',
      shirt2: 'butter',
      pattern: Pattern.Solid,
      patternScale: 1,
      pants: 'blue',
      shoes: 'coralDeep',
      extras: [{ key: 'hold.stick', cat: Cat.HandR }],
    },
  },
];

export const DEFAULT_DISGUISE = 'classic';

/** The disguise with this id, falling back to the classic one. */
export function disguiseById(id: string): Disguise {
  return DISGUISES.find((d) => d.id === id) ?? (DISGUISES[0] as Disguise);
}
