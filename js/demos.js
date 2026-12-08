// Little scripted rooms that the owner's manual plays back in 3D, like a demo tape.
// Pure data + the real simulation (no DOM), so tests can check every take ends the way the page says.
//
// A page has one or more takes, played in a loop. A take is a room plus the tapes in it:
//   map, observe, wary, rule   as in levels.js
//   echoes         tapes of the echoes (oldest first), me   your own key presses this round
//   label          i18n key for the caption in the corner (e.g. "round 1")
//   cut            [echo, cell]: draw this take's echo tape as spliced at that cell (page 8)
//   expect         how the take must end: 'win' | 'dead' | 'paradox' | 'end' (tests check it)
//   strip          show the tape tracks under the picture
import { parse, runRound } from './sim.js';

const R2 = ['#######', '#@...a#', '#.#####', '#...A%#', '#######'];
const SPL = ['#######', '#@...a#', '#.#####', '#...A%#', '#######'];

export const DEMOS = {
  1: [{ map: ['########', '#@....%#', '########'], me: 'RRWRRR', expect: 'win' }],
  2: [
    { map: R2, me: 'RRRR', label: 'v.r1', expect: 'end' },
    { map: R2, echoes: ['RRRR'], me: 'DDRRRR', label: 'v.r2', expect: 'win' },
  ],
  3: [{ map: R2, echoes: ['RRRRRW'], me: 'DDRRRR', strip: true, expect: 'win' }],
  4: [{ map: ['#######', '#@.o.a#', '#.#####', '#...A%#', '#######'], me: 'RRRLLLDDRRRR', expect: 'win' }],
  5: [
    { map: ['#######', '#@o_.%#', '#######'], me: 'RRRR', expect: 'win' },
    { map: ['#######', '#@...%#', '###^###'], me: 'RRRR', expect: 'dead' },
  ],
  6: [
    { map: ['##.####', '#@o_.%#', '#..####', '#######'], me: 'WWWRRRR', label: 'v.r1', expect: 'win' },
    { map: ['##.####', '#@o_.%#', '#..####', '#######'], echoes: ['WWWRRRR'], me: 'DRUWWWW', label: 'v.r2', expect: 'paradox' },
  ],
  7: [{ map: ['#######', '#@.*.%#', '#######'], me: 'RRRR', stars: 4, expect: 'win' }],
  8: [
    { map: SPL, echoes: ['RRRWRW'], me: 'DDRRRR', label: 'v.before', strip: true, expect: 'end' },
    { map: SPL, echoes: ['RRRRWW'], me: 'DDRRRR', label: 'v.after', cut: [0, 3], strip: true, expect: 'win' },
  ],
  9: [{ map: ['#########', '#@.....a#', '#.#######', '#.....A%#', '#########'], observe: true, echoes: ['RRRRRR'], me: 'WWWDDRRRRRR', strip: true, expect: 'win' }],
  11: [
    { map: ['#########', '#@......%#', '#########'], wary: true, echoes: ['RRR'], me: 'RRRRRRR', label: 'v.seen1', expect: 'paradox' },
    { map: ['#########', '#@......%#', '#########'], wary: true, echoes: ['RRRU'], me: 'RRRRRRR', label: 'v.seen2', expect: 'win' },
  ],
  12: [{ map: ['#########', '#@...~.%#', '#########'], echoes: ['RRRRRRR'], me: 'WWWWWWWWWW', label: 'v.rw', strip: true, expect: 'end' }],
  13: [
    { map: ['#########', '#@.1.A.%#', '#########'], me: 'RRRRRR', label: 'v.tog1', expect: 'win' },
    { map: ['#########', '#@.1.A.%#', '#########'], me: 'RRRLRRRR', label: 'v.tog2', expect: 'end' },
  ],
  14: [
    { map: ['#########', '#@.===.%#', '#########'], me: 'RRRRRLL', label: 'v.cr1', expect: 'dead' },
    { map: ['#########', '#@.===a##', '######A%#', '#########'], echoes: ['RRRRR'], me: 'WRRRRRDR', label: 'v.cr2', expect: 'win' },
  ],
  15: [
    { map: ['########', '#@..%.*#', '########'], rule: 'gem', me: 'RRRRRLL', label: 'v.gem', expect: 'win' },
    { map: ['########', '#@....%#', '########'], rule: 'all', echoes: ['WWWRRRRR'], me: 'RRRRRWWW', label: 'v.all', strip: true, expect: 'win' },
  ],
  10: [{ map: ['#######', '#a.@.a#', '###.###', '###A###', '###%###', '#######'], echoes: ['LL', 'RR'], me: 'WWDDD', label: 'v.daily', expect: 'win' }],
};

// play a take through the simulation: every state, plus how it ended
export function playTake(tk) {
  const L = parse({ map: tk.map, steps: tk.me.length, observe: tk.observe, wary: tk.wary, rule: tk.rule });
  const echoes = (tk.echoes || []).map(s => s.padEnd(tk.me.length, 'W'));
  const states = runRound(L, echoes, tk.me);
  const end = states[states.length - 1];
  const how = end.win ? 'win' : end.dead ? (end.dead.who < echoes.length ? 'paradox' : 'dead') : 'end';
  return { L, echoes, states, how };
}
