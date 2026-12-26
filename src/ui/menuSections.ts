/** Content blocks of the "more" menu: motion, quality, puzzle/seed, controls legend. */
import type { GameState, QualitySetting } from '../game/api';
import { button, el, setAttr, setText } from './dom';
import { changed } from './diff';
import { sanitizeSeed } from './format';
import { icon } from './icons';
import type { HudContext, HudPart } from './types';

const QUALITIES: readonly { readonly value: QualitySetting; readonly label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const LEGEND = 'Drag or use the arrow keys to look around · Click or tap the person you think is Ziggy · P pause · M menu';

function section(title: string, children: readonly Node[]): HTMLElement {
  const id = `fch-menu-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return el('section', { className: 'fch-menu-section', attrs: { 'aria-labelledby': id } }, [
    el('h2', { className: 'fch-menu-heading', text: title, attrs: { id } }),
    ...children,
  ]);
}

export function createMotionSection(ctx: HudContext): HudPart {
  const sw = button({
    className: 'fch-switch',
    label: 'Reduced motion',
    onClick: () => {
      const on = !ctx.api.getState().reducedMotion;
      ctx.rememberReducedMotion(on);
      ctx.api.setReducedMotion(on);
    },
  });
  setAttr(sw, 'role', 'switch');
  sw.append(el('span', { className: 'fch-switch-track' }, [el('span', { className: 'fch-switch-knob' })]));
  const row = el('div', { className: 'fch-menu-row' }, [
    el('span', { className: 'fch-menu-row-label', text: 'Reduced motion', attrs: { 'aria-hidden': 'true' } }),
    sw,
  ]);
  return {
    el: section('Comfort', [row]),
    update(prev, next) {
      if (changed(prev, next, 'reducedMotion')) setAttr(sw, 'aria-checked', String(next.reducedMotion));
    },
  };
}

export function createQualitySection(ctx: HudContext): HudPart {
  const buttons = QUALITIES.map((q) => {
    const b = button({
      className: 'fch-seg',
      label: `Quality ${q.label}`,
      text: q.label,
      onClick: () => ctx.api.setQuality(q.value),
    });
    b.dataset['value'] = q.value;
    return b;
  });
  const group = el('div', { className: 'fch-segmented', attrs: { role: 'group', 'aria-label': 'Quality' } }, buttons);
  return {
    el: section('Quality', [group]),
    update(prev, next) {
      if (!changed(prev, next, 'quality')) return;
      buttons.forEach((b) => setAttr(b, 'aria-pressed', String(b.dataset['value'] === next.quality)));
    },
  };
}

export function createPuzzleSection(ctx: HudContext, close: () => void): HudPart {
  const seedOut = el('output', { className: 'fch-seed-current', attrs: { 'aria-label': 'Current seed' } });
  const input = el('input', {
    className: 'fch-input',
    attrs: { type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: '40', placeholder: 'seed', 'aria-label': 'Seed for a new puzzle' },
  });
  const error = el('p', { className: 'fch-field-note', attrs: { role: 'status' } });
  const submit = (seed: string | undefined): void => {
    ctx.api.newPuzzle(seed);
    input.value = '';
    setText(error, '');
    close();
  };
  const go = button({
    className: 'fch-btn fch-btn-small',
    label: 'Start puzzle from seed',
    text: 'Go',
    onClick: () => {
      const seed = sanitizeSeed(input.value);
      if (seed === null) setText(error, 'Use letters, digits, - or _.');
      else submit(seed);
    },
  });
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') go.click();
  });
  const fresh = button({
    className: 'fch-btn fch-btn-wide fch-btn-coral',
    label: 'New puzzle',
    icon: icon('dice'),
    text: 'New puzzle',
    onClick: () => submit(undefined),
  });
  const restart = button({
    className: 'fch-btn fch-btn-wide',
    label: 'Restart this puzzle',
    text: 'Restart',
    onClick: () => {
      ctx.api.restart();
      close();
    },
  });
  const seedDisclosure = el('details', { className: 'fch-disclosure' }, [
    el('summary', { className: 'fch-disclosure-summary', text: 'Use a seed' }),
    el('div', { className: 'fch-menu-row' }, [el('span', { className: 'fch-menu-row-label', text: 'Current' }), seedOut]),
    el('div', { className: 'fch-seed-form' }, [input, go]),
    error,
  ]);
  return {
    el: section('Puzzle', [
      el('div', { className: 'fch-puzzle-actions' }, [fresh, restart]),
      el('p', { className: 'fch-field-note', text: 'Every refresh makes a new scene.' }),
      seedDisclosure,
    ]),
    update(prev, next) {
      if (changed(prev, next, 'seed')) setText(seedOut, next.seed);
    },
  };
}

export function createLegendSection(): HTMLElement {
  return section('How to play', [el('p', { className: 'fch-legend', text: LEGEND })]);
}
