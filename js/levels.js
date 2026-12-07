// Hand-made rooms. steps = moves per round; goal = most steps in the winning round for the second star\n// (the fewest that still win with the gem); par = echoes the reference solution uses (daily 'tight' rule).
// sol = one string per round (the last one is the winning round); tests/levels.test.mjs replays it,
// and the in-game hint shows the next echo's route from it.

export const CHAPTERS = [
  { id: 1, key: 'ch1', levels: ['1-1', '1-2', '1-3', '1-4'] },
  { id: 2, key: 'ch2', levels: ['2-1', '2-2', '2-3'] },
  { id: 3, key: 'ch3', levels: ['3-1', '3-2', '3-3'] },
  { id: 4, key: 'ch4', levels: ['4-1', '4-2'] },
  { id: 5, key: 'ch5', levels: ['5-1', '5-2', '5-3'] },
  { id: 6, key: 'ch6', levels: ['6-1', '6-2', '6-3'] },
  { id: 7, key: 'ch7', levels: ['7-1'] },
  { id: 8, key: 'ch8', levels: ['8-1', '8-2', '8-3'] },
  { id: 9, key: 'ch9', levels: ['9-1', '9-2', '9-3'] },
  { id: 10, key: 'ch10', levels: ['10-1'] },
];
// Chapter 5+ fields
//   tapes: locked echo tapes the room starts with ("yesterday's tapes"); they can't be dropped or re-recorded
//   cuts:  how many splices (cut a cell / insert a wait) the player may make on any echo tape
//   edits: the reference solution's splices, [echo index, 'x' cut | 'w' wait, cell], applied before its rounds
//   max:   most echoes in the room, the locked tapes included (default 4)
//   observe: see js/sim.js; par counts only the echoes you record yourself

export const LEVELS = {
  '1-1': { steps: 20, par: 0, goal: 10, map: [
    '########',
    '#@..*..#',
    '#####..#',
    '#%.....#',
    '########'], sol: ['RRRRDDLLLL'] },

  '1-2': { steps: 14, par: 1, goal: 11, map: [
    '#########',
    '#@....a.#',
    '#.#######',
    '#.A..*.%#',
    '#########'], sol: ['RRRRR', 'DDWWWRRRRRR'] },

  '1-3': { steps: 22, par: 2, goal: 19, map: [
    '###########',
    '#a.......b#',
    '#.#######.#',
    '#....@....#',
    '#####A#####',
    '#*..B...%.#',
    '###########'], sol: ['LLLLUU', 'RRRRUU', 'WWWWWWDDLLLLRRRRRRR'] },

  '1-4': { steps: 22, par: 2, goal: 19, map: [
    '###########',
    '#a..@.A..b#',
    '####.######',
    '#*..B....%#',
    '###########'], sol: ['LLL', 'RWWRRRR', 'DWWWWWWDLLLRRRRRRRR'] },

  '2-1': { steps: 20, par: 0, goal: 16, map: [
    '#########',
    '#@.o..a.#',
    '#.#######',
    '#..A..*%#',
    '#########'], sol: ['RRRRLLLLDDRRRRRR'] },

  '2-2': { steps: 20, par: 1, goal: 17, map: [
    '##########',
    '#a.o.@..a#',
    '####.#####',
    '#*..A...%#',
    '##########'], sol: ['RRR', 'LLLRRDDLLLRRRRRRR'] },

  '2-3': { steps: 14, par: 1, goal: 11, map: [
    '###########',
    '#@..o_..a.#',
    '#.#########',
    '#.....A.*%#',
    '###########'], sol: ['RRRRRRR', 'DDRRRRWRRRR'] },

  '3-1': { steps: 14, par: 0, goal: 11, map: [
    '##########',
    '#@......*#',
    '###o###..#',
    '#>......%#',
    '##########'], sol: ['RRDURRRRRDD'] },

  '3-2': { steps: 16, par: 1, goal: 16, map: [
    '###########',
    '#@........#',
    '###.#####.#',
    '###o#####.#',
    '###.#####.#',
    '#>...%...*#',
    '###########'], sol: ['RRDDD', 'RRRRRRRRDDDDLLLL'] },

  '3-3': { steps: 16, par: 2, goal: 16, map: [
    '###########',
    '#@........#',
    '#a#.#####.#',
    '###o#####.#',
    '###.#####.#',
    '#>...%.A.*#',
    '###########'], sol: ['D', 'RRDDD', 'RRRRRRRRDDDDLLLL'] },

  // the past changes: once you hold plate a, your old echo walks further than it did when it was recorded
  '4-1': { steps: 18, par: 1, goal: 12, map: [
    '############',
    '#@...A...b##',
    '#.##########',
    '#a...*...B%#',
    '############'], sol: ['RRRRRRRR', 'UDDRRRRRRRRR'] },

  '4-2': { steps: 20, par: 2, goal: 17, map: [
    '############',
    '#@........a#',
    '#.#######o##',
    '#.#######.##',
    '#....A.*%.<#',
    '############'], sol: ['RRRRRRRRDD', 'RRRRRRRRR', 'UUUUUUUDDDRRRRRRR'] },

  // ---- chapter 5: splicing yesterday's tape ----
  // the tape holds the plate, then its last step walks into the pit: cut that step
  '5-1': { steps: 14, par: 0, goal: 9, max: 1, cuts: 1, map: [
    '#########',
    '#@..a_###',
    '#.#######',
    '#.A...*%#',
    '#########'], tapes: ['RRRWR'], edits: [[0, 'x', 4]], sol: ['DDRRRRRRR'] },

  // the tape leaves the plate too soon: insert waits while it stands there
  '5-2': { steps: 16, par: 0, goal: 14, max: 1, cuts: 2, map: [
    '##########',
    '#@...a...#',
    '#.########',
    '#.......##',
    '######A###',
    '#%..*....#',
    '##########'], tapes: ['RRRRWRRR'], edits: [[0, 'w', 4], [0, 'w', 4]], sol: ['DDRRRRRDDLLLLL'] },

  // door B opens a tick later than it did yesterday (you hold its plate on your way): delay the tape, then cut its fall
  '5-3': { steps: 14, par: 0, goal: 11, cuts: 2, map: [
    '###########',
    '#@..B..a###',
    '#.#####_###',
    '#.b..*...A%',
    '###########'], tapes: ['RRRRRRWWD'], edits: [[0, 'w', 2], [0, 'x', 9]], sol: ['DDRRRRRRRRR'] },

  // ---- chapter 6: echoes pause while you look at them ----
  // walk to the plate with the tape, then keep it in sight down the column so it stays put while you pass the door
  '6-1': { steps: 14, par: 0, goal: 12, max: 1, observe: true, map: [
    '#######',
    '#@...a#',
    '#####.#',
    '#####.#',
    '#####A#',
    '#%..*.#',
    '#######'], tapes: ['RRRRWL'], sol: ['RRRRDDDDLLLL'] },

  // the tape's plate also opens the laser gate: watch it along row 3 until you are across the lane
  '6-2': { steps: 20, par: 0, goal: 18, max: 1, observe: true, map: [
    '###########',
    '#####@#####',
    '#####.#####',
    '#..*....a##',
    '#.......A<#',
    '#.#########',
    '#........A%',
    '###########'], tapes: ['DDRRR'], sol: ['DDLLLLDDDRRRRRRRRR'] },

  // two tapes: hold the right one with your eyes, but walk in step with the left one so it never stops
  '6-3': { steps: 20, par: 0, goal: 18, max: 2, observe: true, map: [
    '###########',
    '#####@#####',
    '#####.#####',
    '#.*.....a##',
    '#.......A<#',
    '#.#########',
    '#..c..C..A%',
    '###########'], tapes: ['DDRRR', 'DDLLLLDDDRR'], sol: ['DDLLLLDDDRRRRRRRRR'] },

  // ---- chapter 7: everything at once ----
  // both of yesterday's tapes end with one step too many; splice them, then watch and walk as in 6-3
  '7-1': { steps: 20, par: 0, goal: 18, max: 2, observe: true, cuts: 2, map: [
    '###########',
    '#####@#####',
    '#####.#####',
    '#.......a##',
    '#.......A<#',
    '#.#########',
    '#.*c..C..A%',
    '###########'], tapes: ['DDRRRWWD', 'DDLLLLDDDRRR'], edits: [[0, 'x', 7], [1, 'x', 11]], sol: ['DDLLLLDDDRRRRRRRRR'] },

  // ---- chapter 8: don't let yesterday see you (wary) ----
  // the echo reaches the plate facing down the door column; record it bumping sideways so it looks away
  '8-1': { steps: 18, par: 1, goal: 16, max: 1, wary: true, map: [
    '#########',
    '#@.....*#',
    '####a####',
    '####.####',
    '####A####',
    '#%......#',
    '#########'], sol: ['RRRDL', 'RRRRRRLLLDDDDLLL'] },

  // pits on both sides of the plate, so the echo can't turn: push the box into its line of sight
  '8-2': { steps: 16, par: 1, goal: 13, max: 1, wary: true, map: [
    '##########',
    '##*_######',
    '#@.a_..A%#',
    '#.._#o.###',
    '#.....####',
    '##########'], sol: ['RR', 'RUDDDRRRURURR'] },

  // yesterday patrols the corridor; walk in step with it (same cell = unseen) and get ahead when it turns
  '8-3': { steps: 20, par: 1, goal: 13, max: 2, wary: true, map: [
    '###########',
    '#@.......A%',
    '###.###.###',
    '###a###*###',
    '###########'], tapes: ['RRRRRRRLLLLLLLRRRRRR'], sol: ['RRDD', 'RRRRRRDDUURRR'] },

  // ---- chapter 9: rewind tiles ----
  // an echo that steps on the rewind tile walks back the way it came: send it round the long way
  '9-1': { steps: 16, par: 1, goal: 11, max: 1, map: [
    '########',
    '#@.~*.a#',
    '#.####.#',
    '#......#',
    '####A###',
    '####%###'], sol: ['DDRRRRRUU', 'RRRRRDDLLDD'] },

  // in the recording you can only reach two cells; bumps on the way out become real steps on the way back
  '9-2': { steps: 14, par: 1, goal: 10, max: 1, map: [
    '##########',
    '###*~.bC%#',
    '#cB.@#####',
    '##########'], sol: ['RRRU', 'UULRRRUURR'] },

  // the echo first holds the plate that lets you out, then rewinds through your door to the far plate
  '9-3': { steps: 16, par: 1, goal: 12, max: 1, map: [
    '#########',
    '#####~###',
    '#c.B@d###',
    '####D####',
    '#%C...b*#',
    '#########'], sol: ['RRRRU', 'UDDRRRLLLLLL'] },

  // ---- chapter 10: finale ----
  // yesterday walks to the rewind tile and back onto the plate; stay out of its sight both ways
  '10-1': { steps: 22, par: 0, goal: 18, max: 1, wary: true, map: [
    '###########',
    '#@......~A%',
    '#a##*######',
    '###########'], tapes: ['URRRRRRR'], sol: ['UUUUURRRDDDURRRRRR'] },
};

export const ORDER = CHAPTERS.flatMap(c => c.levels);
export const chapterOf = id => CHAPTERS.find(c => c.levels.includes(id));
