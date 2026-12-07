// The three looks. Each one is only colours, materials, lighting, UI colours and sound:
// the rooms and rules are shared, so a fourth theme is one more entry here.
import * as THREE from 'three';

const std = (rough, metal) => (c, { glow, ei, ...o } = {}) => new THREE.MeshStandardMaterial({
  color: c, roughness: rough, metalness: metal, emissive: glow ? c : 0x000000, emissiveIntensity: glow ? (ei ?? 0.6) : 0, ...o });

export const THEMES = {
  toy: {
    bg: 0xcfe7f4, floorA: 0xf6f1e8, floorB: 0xebe3d5, wall: 0xff9a7a, wallTop: 0xffb59a, plate: 0xff5d73, door: 0x5fb36b,
    exit: 0xffc93c, crate: 0xd29a5a, pit: 0x3d4257, beam: 0xff3355, gem: 0x4fd1c5, me: 0xffc93c,
    echoes: [0x6fa8ff, 0xc58bff, 0x52d6a0, 0xff9f5a], ghostOp: 0.55, shadow: true, edges: null, wobble: false,
    hemi: [0xffffff, 0xb9a88a, 2.0], sun: 2.4, mat: std(0.55, 0),
    css: { '--bg': '#cfe7f4', '--panel': '#fffdf8', '--ink': '#2b2d42', '--soft': '#646a82', '--line': '#d6dde8', '--acc': '#ff6b5b', '--acc2': '#ffc93c', '--btn': '#ffffff', '--disp': '"ZCOOL KuaiLe","Baloo 2",sans-serif' },
    wave: 'triangle',
  },
  neon: {
    bg: 0x0b0d1a, floorA: 0x141833, floorB: 0x10132b, wall: 0x1b1f3d, wallTop: 0x2d3a8a, plate: 0xff3d9a, door: 0x00e5ff,
    exit: 0x7dff6a, crate: 0x2a2f5a, pit: 0x000000, beam: 0xff2a6d, gem: 0xfff35c, me: 0xffe14d,
    echoes: [0x38c8ff, 0xd56bff, 0x45ffb0, 0xff8a3d], ghostOp: 0.45, shadow: false, edges: 0x4fd8ff, wobble: false, fog: true,
    hemi: [0xffffff, 0x10122a, 0.9], sun: 0.9, mat: std(0.4, 0.2), glowAll: true,
    css: { '--bg': '#0b0d1a', '--panel': '#12152b', '--ink': '#e9ecff', '--soft': '#9aa3d6', '--line': '#2a3164', '--acc': '#ff3d9a', '--acc2': '#38c8ff', '--btn': '#161a36', '--disp': '"ZCOOL QingKe HuangYou","Orbitron",sans-serif' },
    wave: 'square',
  },
  paper: {
    bg: 0xe9dcc4, floorA: 0xe2c79a, floorB: 0xd8bb8c, wall: 0xc8664a, wallTop: 0xd9805f, plate: 0x3f7f9e, door: 0x6c9a5a,
    exit: 0xf0b432, crate: 0xa87b4f, pit: 0x4a3524, beam: 0xd8432f, gem: 0x3f7f9e, me: 0xf4d35e,
    echoes: [0xf7f3ea, 0xf3e1e8, 0xe6f0e0, 0xf6ead2], ghostOp: 0.7, shadow: true, edges: 0x4a3524, wobble: true, dashed: true,
    hemi: [0xffffff, 0xb9a88a, 2.1], sun: 2.2, mat: (c, { glow, ei, ...o } = {}) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...o }),
    css: { '--bg': '#e9dcc4', '--panel': '#f6eedd', '--ink': '#3b2a1c', '--soft': '#7a6450', '--line': '#cdb48f', '--acc': '#c8664a', '--acc2': '#3f7f9e', '--btn': '#fbf5e8', '--disp': '"Ma Shan Zheng","LXGW WenKai TC",serif' },
    wave: 'sine',
  },
};

export const THEME_ORDER = ['toy', 'paper', 'neon'];
// how each look is earned: toy is free, paper after chapter 1, neon after a 7-day check-in streak
export const UNLOCK = { toy: null, paper: { kind: 'chapter', n: 1 }, neon: { kind: 'streak', n: 7 } };
