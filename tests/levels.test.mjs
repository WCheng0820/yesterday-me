// Replays every level's solution through the real simulation: node tests/levels.test.mjs
import { parse, runRound, mirror, levelTapes, MAX_ECHOES } from '../js/sim.js';
import { LEVELS } from '../js/levels.js';

let bad = 0;
function check(id, lv) {
  const L = parse(lv), errs = [];
  // yesterday's locked tapes (with the solution's splices) play first, then the echoes the solution records
  const echoes = levelTapes(lv, true), locked = echoes.length;
  lv.sol.forEach((round, r) => {
    if (round.length > lv.steps) errs.push(`round ${r + 1} uses ${round.length} steps, limit ${lv.steps}`);
    const states = runRound(L, echoes, round), end = states[states.length - 1], last = r === lv.sol.length - 1;
    if (end.dead) errs.push(`round ${r + 1}: actor ${end.dead.who} died (${end.dead.why}) at tick ${end.tick}`);
    if (last && !end.win) errs.push(`final round does not reach the exit (ends at ${end.actors.at(-1).x},${end.actors.at(-1).y})`);
    if (last && !end.gem) errs.push('final round misses the gem');
    if (last && round.length > lv.goal) errs.push(`final round takes ${round.length} steps, goal is ${lv.goal}`);
    if (!last && end.win) errs.push(`round ${r + 1} already wins`);
    if (!last) echoes.push(round.padEnd(lv.steps, 'W'));
  });
  if (lv.tut) { const e = levelTapes(lv, true); lv.tut.forEach((round, r) => { const end = runRound(L, e, round).at(-1); if (r === lv.tut.length - 1 ? !end.win : end.dead || end.win) errs.push(`tutorial round ${r + 1} fails`); e.push(round.padEnd(lv.steps, 'W')); }); }
  const own = lv.sol.length - 1, max = lv.max ?? MAX_ECHOES;
  if (own !== lv.par) errs.push(`solution records ${own} echoes but par is ${lv.par}`);
  if (locked + own > max) errs.push(`${locked + own} echoes in the room, max is ${max}`);
  if (max > MAX_ECHOES) errs.push('max above echo limit');
  if ((lv.edits || []).length > (lv.cuts || 0)) errs.push(`solution splices ${lv.edits.length} times, only ${lv.cuts || 0} allowed`);
  if (!(lv.goal > 0 && lv.goal <= lv.steps)) errs.push(`goal ${lv.goal} must be between 1 and the step limit ${lv.steps}`);
  console.log((errs.length ? 'FAIL ' : 'ok   ') + id + (errs.length ? '\n     ' + errs.join('\n     ') : ''));
  bad += errs.length ? 1 : 0;
}
for (const [id, lv] of Object.entries(LEVELS)) { check(id, lv); check(id + ' (mirrored)', mirror(lv)); }
if (bad) { console.log(`\n${bad} failing`); process.exit(1); } else console.log('\nall levels solvable');
