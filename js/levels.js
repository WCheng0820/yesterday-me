// Hand-made rooms. steps = moves per round; goal = most steps in the winning round for the second star\n// (the fewest that still win with the gem); par = echoes the reference solution uses (daily 'tight' rule).
// sol = one string per round (the last one is the winning round); tests/levels.test.mjs replays it,
// and the in-game hint shows the next echo's route from it.

export const CHAPTERS = [
  { id: 1, key: 'ch1', levels: ['1-1', '1-2', '1-3', '1-4'] },
  { id: 2, key: 'ch2', levels: ['2-1', '2-2', '2-3'] },
  { id: 3, key: 'ch3', levels: ['3-1', '3-2', '3-3'] },
  { id: 4, key: 'ch4', levels: ['4-1', '4-2'] },
];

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
};

export const ORDER = CHAPTERS.flatMap(c => c.levels);
export const chapterOf = id => CHAPTERS.find(c => c.levels.includes(id));
