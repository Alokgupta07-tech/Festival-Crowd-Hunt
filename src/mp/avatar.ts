/**
 * Turning a stored avatar into something the crowd renderer can draw, plus a tiny SVG portrait for
 * lists, nameplates and the shop (no second renderer, no extra WebGL context).
 */
import type { AvatarConfig } from '../../shared/avatar';
import { PATTERN_NAMES } from '../../shared/avatar';
import type { Look } from '../crowd/look';
import type { PatternId } from '../crowd/skeleton';

/** Palette tokens that the crowd shader understands, mapped to the CSS swatches the UI shows. */
export const SWATCH: Readonly<Record<string, string>> = {
  coral: '#F28B82',
  coralLight: '#F7B3AC',
  coralDeep: '#D9675F',
  ivory: '#FBF6EE',
  ivoryShade: '#EFE2D2',
  ivoryDeep: '#DCC9B4',
  blue: '#8EB8E0',
  blueLight: '#B4D2EC',
  blueDeep: '#5E86AF',
  butter: '#F2D27A',
  butterLight: '#F8E4AC',
  butterDeep: '#D9B44C',
  sage: '#9DC3A6',
  sageLight: '#C2DEC7',
  sageDeep: '#6F9C7B',
  clay: '#C98F6B',
  clayLight: '#E0B295',
  clayDeep: '#A56A4A',
  timber: '#A9806A',
  timberDeep: '#7F5B48',
  cocoa: '#5B4038',
  ink: '#3E2C2A',
  slate: '#6F7B8C',
  stone: '#B8B2A8',
  sand: '#E8CFA0',
  white: '#FFFFFF',
};

const HAIR_SWATCH = ['#2B1D18', '#3E2C2A', '#5B4038', '#7A5648', '#A9806A', '#C9A227', '#D9C2A7', '#B9B4AE', '#8C8F96'];

export function avatarToLook(a: AvatarConfig): Look {
  return {
    skin: a.skin,
    hairTone: a.hairTone,
    hairStyle: a.hairStyle === 'none' ? null : a.hairStyle,
    hat: a.hat === 'none' ? null : a.hat,
    hatTint: a.hatTint,
    glasses: a.glasses === 'none' ? null : a.glasses,
    shirt: a.shirt,
    shirt2: a.shirt2,
    pattern: a.pattern as PatternId,
    patternScale: a.patternScale,
    longSleeves: a.longSleeves,
    pants: a.pants,
    longLegs: a.longLegs,
    lower: null,
    shoes: a.shoes,
    face: 0,
    build: 0.98,
    scale: 1.04,
    headScale: 1.08,
    extras: [],
  };
}

export function lookSummary(a: AvatarConfig): string {
  const hat = a.hat === 'none' ? 'no hat' : a.hat.replace('hat.', '');
  return `${PATTERN_NAMES[a.pattern] ?? 'plain'} ${a.shirt} top, ${hat}`;
}

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/**
 * A flat portrait: enough of the avatar to recognise a player in a lobby list, drawn with the same
 * palette so it always matches the 3D version.
 */
export function avatarPortrait(a: AvatarConfig, size = 64, label = ''): string {
  const skin = ['#F3D3BC', '#E8B99A', '#D69C7A', '#B87A56', '#8D5636', '#5E3A24'][a.skin] ?? '#E8B99A';
  const hair = HAIR_SWATCH[a.hairTone] ?? '#3E2C2A';
  const shirt = SWATCH[a.shirt] ?? '#F28B82';
  const shirt2 = SWATCH[a.shirt2] ?? '#FBF6EE';
  const hat = SWATCH[a.hatTint] ?? '#F28B82';
  const pants = SWATCH[a.pants] ?? '#8EB8E0';
  const stripes =
    a.pattern === 1
      ? `<rect x="12" y="38" width="40" height="6" fill="${shirt2}"/><rect x="12" y="50" width="40" height="6" fill="${shirt2}"/>`
      : a.pattern === 3
        ? `<circle cx="24" cy="44" r="3.4" fill="${shirt2}"/><circle cx="40" cy="44" r="3.4" fill="${shirt2}"/><circle cx="32" cy="54" r="3.4" fill="${shirt2}"/>`
        : a.pattern === 2
          ? `<rect x="26" y="38" width="3" height="24" fill="${shirt2}"/><rect x="36" y="38" width="3" height="24" fill="${shirt2}"/>`
          : a.pattern === 4
            ? `<rect x="12" y="46" width="40" height="3" fill="${shirt2}"/><rect x="30" y="38" width="3" height="24" fill="${shirt2}"/>`
            : a.pattern === 6
              ? `<rect x="12" y="40" width="40" height="9" fill="${shirt2}"/><rect x="12" y="54" width="40" height="9" fill="${shirt2}"/>`
              : '';
  const hatBit =
    a.hat === 'none'
      ? ''
      : a.hat === 'hat.sun' || a.hat === 'hat.boater' || a.hat === 'hat.sailor'
        ? `<ellipse cx="32" cy="18" rx="22" ry="5" fill="${hat}"/><rect x="20" y="8" width="24" height="10" rx="3" fill="${hat}"/>`
        : a.hat === 'hat.top'
          ? `<rect x="21" y="2" width="22" height="16" rx="2" fill="${hat}"/><rect x="15" y="17" width="34" height="4" rx="2" fill="${hat}"/>`
          : a.hat === 'hat.bobble'
            ? `<rect x="18" y="8" width="28" height="11" rx="5" fill="${hat}"/><circle cx="32" cy="4" r="4.5" fill="${shirt2}"/>`
            : a.hat === 'hat.toque'
              ? `<rect x="19" y="2" width="26" height="17" rx="8" fill="#FFFFFF"/><rect x="17" y="17" width="30" height="4" rx="2" fill="#EFE2D2"/>`
              : `<path d="M16 18 Q32 -2 48 18 Z" fill="${hat}"/>`;
  const glasses = a.glasses === 'none' ? '' : `<circle cx="26" cy="30" r="4" fill="none" stroke="${a.glasses === 'face.sunglasses' ? '#3E2C2A' : '#8EB8E0'}" stroke-width="2"/><circle cx="38" cy="30" r="4" fill="none" stroke="${a.glasses === 'face.sunglasses' ? '#3E2C2A' : '#8EB8E0'}" stroke-width="2"/>`;
  return `<svg viewBox="0 0 64 84" width="${size}" height="${Math.round((size * 84) / 64)}" role="img" aria-label="${esc(label || lookSummary(a))}">
  <rect width="64" height="84" rx="12" fill="#F7F3EE"/>
  <rect x="12" y="66" width="40" height="14" rx="6" fill="${pants}"/>
  <circle cx="32" cy="34" r="13" fill="${hair}"/>
  <circle cx="32" cy="36" r="10.5" fill="${skin}"/>
  <rect x="14" y="38" width="36" height="26" rx="9" fill="${shirt}"/>
  ${stripes}
  ${hatBit}
  ${glasses}
</svg>`;
}
