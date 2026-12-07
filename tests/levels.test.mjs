// Replays every level's solution through the real simulation: node tests/levels.test.mjs
import { parse, runRound, mirror, MAX_ECHOES } from '../js/sim.js';
import { LEVELS } from '../js/levels.js';

let bad = 0;
function check(id, lv) {
  const L = parse(lv), echoes = [], errs = [];
  lv.sol.forEach((round, r) => {
    if (round.length > lv.steps) errs.push(`round ${r + 1} uses ${round.length} steps, limit ${lv.steps}`);
    const states = runRound(L, echoes, round), end = states[states.length - 1], last = r === lv.sol.length - 1;
    if (end.dead) errs.push(`round ${r + 1}: actor ${end.dead.who} died (${end.dead.why}) at tick ${end.tick}`);
    if (last && !end.win) errs.push(`final round does not reach the exit (ends at ${end.actors.at(-1).x},${end.actors.at(-1).y})`);
    if (last && !end.gem) errs.push('final round misses the gem');
    if (last && round.length > lv.goal) errs.push(`final round takes ${round.length} steps, goal is ${lv.goal}`);
    if (!last && end.win) errs.push(`round ${r + 1} already wins`);
    echoes.push(round);
  });
  if (lv.sol.length - 1 !== lv.par) errs.push(`solution uses ${lv.sol.length - 1} echoes but par is ${lv.par}`);
  if (lv.par > MAX_ECHOES) errs.push('par above echo limit');
  if (!(lv.goal > 0 && lv.goal <= lv.steps)) errs.push(`goal ${lv.goal} must be between 1 and the step limit ${lv.steps}`);
  console.log((errs.length ? 'FAIL ' : 'ok   ') + id + (errs.length ? '\n     ' + errs.join('\n     ') : ''));
  bad += errs.length ? 1 : 0;
}
for (const [id, lv] of Object.entries(LEVELS)) { check(id, lv); check(id + ' (mirrored)', mirror(lv)); }
if (bad) { console.log(`\n${bad} failing`); process.exit(1); } else console.log('\nall levels solvable');
