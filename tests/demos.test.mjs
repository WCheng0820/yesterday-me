// Every manual demo take must end the way its page explains it.
import { DEMOS, playTake } from '../js/demos.js';

let bad = 0;
for (const [k, takes] of Object.entries(DEMOS)) {
  takes.forEach((tk, i) => {
    const { states, how } = playTake(tk);
    if (how !== tk.expect) { bad++; console.error(`page ${k} take ${i + 1}: expected ${tk.expect}, got ${how}`); }
    if (tk.label === 'v.rw' && !states.some(s => s.rev.some(Boolean))) { bad++; console.error(`page ${k}: nobody rewound`); }
    if (tk.observe && !states.some(s => s.frozen.some(Boolean))) { bad++; console.error(`page ${k} take ${i + 1}: nobody was paused`); }
  });
}
if (bad) process.exit(1);
console.log('all manual demos play as described');
