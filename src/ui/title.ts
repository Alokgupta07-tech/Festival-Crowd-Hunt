/** Top-left compact title lockup with the coral/ivory stripe motif. */
import { el } from './dom';
import { stripeMotif } from './icons';

export function createTitle(): HTMLElement {
  return el('div', { className: 'fch-title' }, [
    stripeMotif(),
    el('h1', { className: 'fch-title-text' }, [
      el('span', { className: 'fch-title-main', text: 'Festival Crowd' }),
      el('span', { className: 'fch-title-soft', text: ' Hunt' }),
    ]),
  ]);
}
