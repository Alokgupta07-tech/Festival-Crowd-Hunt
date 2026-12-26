/**
 * Two-player "pass & play" cards.
 *
 * `createHiderCard` is player 1's turn: pick an outfit, a part of the town and how daring the spot
 * should be, then press Hide me. It never shows the spot, so handing the device over leaks nothing.
 * `createPassCard` is the hand-over screen: it names the disguise the finder must look for, lets the
 * finder choose how many extra objects to hunt, and starts the clock.
 */
import type { GameState, HideStyle } from '../game/api';
import { button, el, setAttr, setHidden, setText } from './dom';
import type { HudContext, HudPart } from './types';

const STYLES: readonly { readonly value: HideStyle; readonly label: string; readonly note: string }[] = [
  { value: 'crowd', label: 'Crowded', note: 'as many people pressed around him as possible' },
  { value: 'sneaky', label: 'Half hidden', note: 'somebody or something standing in front of him' },
  { value: 'bold', label: 'Open', note: 'a clear view of him, with no cover at all' },
];

const BONUS_CHOICES: readonly number[] = [0, 3, 5, 8, 12];

/** Hider card: disguise, area and style pickers, then Hide me / Try another spot / Pass the device. */
export function createHiderCard(ctx: HudContext): HudPart {
  const { api } = ctx;

  /* --- outfit chips */
  const outfitGroup = el('div', { className: 'fch-choice-grid', attrs: { role: 'radiogroup', 'aria-label': 'Disguise for player 1' } });
  const outfitChips = api.disguiseOptions.map((opt) => {
    const chip = button({
      className: 'fch-choice',
      label: `Disguise: ${opt.label}. ${opt.blurb}`,
      onClick: () => api.chooseDisguise(opt.id),
    });
    chip.dataset['id'] = opt.id;
    chip.append(el('span', { className: 'fch-choice-title', text: opt.label }), el('span', { className: 'fch-choice-note', text: opt.blurb }));
    setAttr(chip, 'role', 'radio');
    outfitGroup.append(chip);
    return chip;
  });

  /* --- area picker */
  const area = el('select', {
    className: 'fch-select',
    attrs: { 'aria-label': 'Where to hide, for player 1' },
  });
  const fillAreas = (): void => {
    const chosen = api.getState().hideArea;
    area.replaceChildren();
    api.hideAreaOptions.forEach((opt) => {
      area.append(el('option', { text: `${opt.name} · ${opt.spots.toLocaleString()} spots`, attrs: { value: opt.id } }));
    });
    area.value = chosen;
  };
  fillAreas();
  area.addEventListener('change', () => api.chooseHideArea(area.value));

  /* --- style picker */
  const styleGroup = el('div', { className: 'fch-segmented', attrs: { role: 'group', 'aria-label': 'How daring the hiding spot should be' } });
  const styleChips = STYLES.map((s) => {
    const b = button({
      className: 'fch-seg',
      label: `Hiding style: ${s.label}. ${s.note}`,
      text: s.label,
      onClick: () => api.chooseHideStyle(s.value),
    });
    b.dataset['value'] = s.value;
    setAttr(b, 'aria-pressed', 'false');
    styleGroup.append(b);
    return b;
  });

  const styleNote = el('p', { className: 'fch-howto-clock' });
  const spotsOut = el('p', { className: 'fch-howto-clock' });

  const hideBtn = button({
    className: 'fch-btn fch-btn-primary fch-btn-wide',
    label: 'Hide Ziggy in the chosen area',
    text: 'Hide me',
    onClick: () => api.hideNow(),
  });
  const againBtn = button({
    className: 'fch-btn fch-btn-wide',
    label: 'Try another hiding spot',
    text: 'Try another spot',
    onClick: () => api.rerollHidingSpot(),
  });
  const passBtn = button({
    className: 'fch-btn fch-btn-primary fch-btn-wide',
    label: 'Pass the device to the finder',
    text: 'Pass the device →',
    onClick: () => api.passToFinder(),
  });

  const setup = el('div', { className: 'fch-stack' }, [
    el('h3', { className: 'fch-card-sub', text: '1 · Pick an outfit' }),
    outfitGroup,
    el('h3', { className: 'fch-card-sub', text: '2 · Pick a part of town' }),
    area,
    spotsOut,
    el('h3', { className: 'fch-card-sub', text: '3 · How daring?' }),
    styleGroup,
    styleNote,
    hideBtn,
  ]);
  const done = el('div', { className: 'fch-stack' }, [
    el('p', { className: 'fch-hide-done', text: 'Hidden! Ziggy is in the crowd somewhere in the area you chose.' }),
    againBtn,
    passBtn,
  ]);
  done.hidden = true;

  const card = el('div', { className: 'fch-howto-card fch-duo-card', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fch-hide-title' } }, [
    el('h2', { className: 'fch-howto-title', text: 'Player 1: hide Ziggy', attrs: { id: 'fch-hide-title' } }),
    el('p', { className: 'fch-howto-clock', text: 'Player 2 will be told the outfit, never the place. Hand the device over when you are hidden.' }),
    setup,
    done,
  ]);
  const root = el('div', { className: 'fch-howto-root' }, [card]);
  root.hidden = true;
  /* the spot counts are only known once the town is built, so the list is rebuilt on first show */
  let areasFilled = false;

  return {
    el: root,
    update(prev: GameState | null, next: GameState): void {
      const on = next.mode === 'duo' && next.status === 'hiding';
      setHidden(root, !on);
      if (!on) return;
      if (!areasFilled) {
        areasFilled = true;
        fillAreas();
        setText(styleNote, STYLES.find((x) => x.value === next.hideStyle)?.note ?? '');
      }
      if (prev === null || prev.disguise !== next.disguise) {
        outfitChips.forEach((c) => setAttr(c, 'aria-checked', String(c.dataset['id'] === next.disguise)));
      }
      if (area.value !== next.hideArea) area.value = next.hideArea;
      if (prev === null || prev.hideStyle !== next.hideStyle) {
        styleChips.forEach((c) => setAttr(c, 'aria-pressed', String(c.dataset['value'] === next.hideStyle)));
        setText(styleNote, STYLES.find((x) => x.value === next.hideStyle)?.note ?? '');
      }
      if (prev === null || prev.spots !== next.spots) {
        setText(spotsOut, `${next.spots.toLocaleString()} verified hiding spots in this choice.`);
      }
      if (prev === null || prev.hidden !== next.hidden) {
        setHidden(setup, next.hidden);
        setHidden(done, !next.hidden);
        if (next.hidden) passBtn.focus({ preventScroll: true });
        else hideBtn.focus({ preventScroll: true });
        ctx.announce(next.hidden ? 'Ziggy is hidden. Pass the device to the finder.' : 'Pick an outfit, an area and a style, then hide.');
      }
    },
  };
}

/** Hand-over screen: what to look for, how many extras to hunt, then start the clock. */
export function createPassCard(ctx: HudContext): HudPart {
  const { api } = ctx;
  const look = el('p', { className: 'fch-pass-look' });
  const bonusGroup = el('div', { className: 'fch-segmented', attrs: { role: 'group', 'aria-label': 'Extra objects to find' } });
  const bonusChips = BONUS_CHOICES.map((n) => {
    const b = button({
      className: 'fch-seg',
      label: n === 0 ? 'Just Ziggy, no extras' : `Find Ziggy and ${n} extras`,
      text: n === 0 ? 'None' : String(n),
      onClick: () => api.setBonusGoal(n),
    });
    b.dataset['value'] = String(n);
    setAttr(b, 'aria-pressed', 'false');
    bonusGroup.append(b);
    return b;
  });
  const start = button({
    className: 'fch-btn fch-btn-primary fch-btn-wide',
    label: 'Player 2: start searching',
    text: "I'm ready — start the clock",
    onClick: () => api.beginFinding(),
  });
  const card = el('div', { className: 'fch-howto-card fch-duo-card', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fch-pass-title' } }, [
    el('h2', { className: 'fch-howto-title', text: 'Player 2: search', attrs: { id: 'fch-pass-title' } }),
    el('p', { className: 'fch-howto-clock', text: 'Player 1: look away now.' }),
    look,
    el('h3', { className: 'fch-card-sub', text: 'Extras to find as well (your choice)' }),
    bonusGroup,
    start,
  ]);
  const root = el('div', { className: 'fch-howto-root fch-pass-root' }, [card]);
  root.hidden = true;
  let shownLook: string | null = null;

  return {
    el: root,
    update(prev: GameState | null, next: GameState): void {
      const on = next.mode === 'duo' && next.status === 'pass';
      setHidden(root, !on);
      if (!on) return;
      if (shownLook !== next.disguise) {
        shownLook = next.disguise;
        const d = api.disguiseOptions.find((o) => o.id === next.disguise);
        setText(look, `Ziggy is dressed as: ${d?.blurb ?? 'the person in stripes'}.`);
      }
      if (prev === null || prev.bonusGoal !== next.bonusGoal) {
        bonusChips.forEach((c) => setAttr(c, 'aria-pressed', String(c.dataset['value'] === String(next.bonusGoal))));
      }
      if (!prev || prev.status !== 'pass') {
        start.focus({ preventScroll: true });
        ctx.announce('Pass the device to the finder. When they are ready, start the clock.');
      }
    },
  };
}

/** Small always-on strip during a two-player round: whose turn it is and how the extras are going. */
export function createTurnBadge(_ctx: HudContext): HudPart {
  const turn = el('p', { className: 'fch-turn-line' });
  const extras = el('p', { className: 'fch-turn-extras' });
  const root = el('div', { className: 'fch-turn fch-surface' }, [turn, extras]);
  root.hidden = true;
  return {
    el: root,
    update(_prev: GameState | null, next: GameState): void {
      const on = next.mode === 'duo' && next.status === 'playing';
      setHidden(root, !on);
      if (!on) return;
      setText(turn, 'Player 2 · finder');
      const found = next.secondary.filter((t) => t.found).length;
      setText(extras, next.bonusGoal > 0 && next.secondary.length > 0 ? `Extras ${found}/${next.secondary.length}` : 'Just Ziggy');
    },
  };
}
