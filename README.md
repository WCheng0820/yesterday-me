# 昨日的我 · Yesterday Me

**▶ [Play it in your browser](https://wcheng0820.github.io/yesterday-me/)**

A time-loop co-op puzzle game that runs in the browser. Every round is recorded, and next round your past self (an "echo") replays exactly what you did. To clear a room, you need to work alongside up to 4 of your past selves. Get the timing wrong and an echo walks into a laser: that's a paradox, and the round resets.

- 3D rooms with a fixed camera, controlled with up/down/left/right moves
- 46 rooms over 10 chapters (5 per chapter, 3 in the two combination chapters 7 and 10), each worth 3 stars: clear the room, finish the winning round within the room's step goal, and collect the gem. The step goal is the fewest steps the winning round can take when your echoes do as much of the work as possible (found by searching every way of recording them), and only you can pick up the gem, not an echo
- Mechanics built around meeting your past self:
  - **Toggle switches** (from chapter 2): a square switch flips its door every time someone or a box steps on it, and the door stays that way. Two arrivals at the same moment cancel out, so you count the flips: odd means open.
  - **Crumbling floor** (from chapter 2): cracked tiles hold once. After someone has stood on one and left, it falls into a pit, unless the next person steps on in the same moment (walking right on an echo's heels). A box fills the hole.
  - **Room rules**, shown after the room's name: *gem first* (the exit only counts once you hold the gem) and *everyone out* (every echo has to stand on the exit with you). Some rooms also cap the number of echoes.
  - **Tape splicing** (chapter 5): some rooms start with "yesterday's tape", a locked echo you can't erase. You can splice its track instead, cutting a cell or inserting a wait, with a limited number of splices.
  - **Watched echoes** (chapter 6): in some rooms an echo you can see (same row or column, nothing in between) pauses its tape for that step.
  - Chapter 7 combines both.
  - **Don't let yesterday see you** (chapter 8): each echo looks straight ahead, the way it last tried to move. If today's you steps into that line it's a paradox. An echo that bumps into a wall turns without moving, a box blocks its view, and standing on its cell keeps you hidden.
  - **Rewind tiles** (chapter 9): an echo that steps on ⏪ plays its tape backwards and walks back the way it came. A step that bumped a wall becomes a real step on the way back, so you can write a route in reverse.
  - Chapter 10 combines both.
- A step-by-step tutorial on rooms 1-1, 1-2, 2-4, 2-5, 5-1, 6-1, 8-1 and 9-1 (plus a note on the first room with a rule, 1-5) that shows where to go and what to press: a bouncing arrow over the goal, glowing footprints along the route, the next key lit (keyboard keys on desktop, the D-pad on touch screens) and a tapping hand on buttons. Its bubble sits above the deck and the room is fitted above it, so nothing is covered. You can skip it, and replay it from the settings.
- A VCR owner's manual (book button). Each page plays a short demo room in live 3D, in the current art style, with VCR-style playback controls. Pages for room rules, toggle switches, crumbling floor, splicing, watched echoes, wary echoes and rewind tiles unlock when you reach the first room that uses them.
- A daily challenge with a modifier and a daily leaderboard, plus 3 daily tasks with a reward chest and a 7-day check-in, all behind the Today button (top right; a red badge counts what is waiting)
- A wardrobe behind the shirt button (top right): faces, hats, face extras, outfits and body colours, shown on a turntable that changes outfits in front of you. Mix pieces from every tab: owned ones are worn at once, unowned ones wait in the outfit until you buy them together after a check that lists each piece as owned, its price, or still locked. Items cost time sand, and a few (star eyes, crown, halo, top hat, space suit…) are earned with stars, paradoxes, check-in streaks or a cleared chapter. Your echoes wear the same outfit, see-through, in their own colours
- Characters are alive: they breathe and blink, make faces on their own (surprised at a paradox, dizzy when you die, dancing with your echoes when you win, thinking over a hint, yawning when left alone), and tapping one (you or an echo, in a room or in the wardrobe) gets a different reaction and voice each time (tap too fast and it gets dizzy, ignoring taps until it comes round); that tap is not a step
- Settings behind the ⚙ button (top right, or the O key), drawn as the machine's rear panel: art style, language, account, sound, music, tutorial and controls. The Eject key opens the tape shelf, which is only for picking a room
- Background music synthesised live (no audio files). Every echo in the room adds a layer (bass, drums, arpeggio, counter-melody), so your past selves play along. Undo winds the tape back, a paradox jams it, and an echo on a rewind tile plays its layer backwards. Each art style has its own instruments, and music has its own switch and volume in the settings.
- 3 selectable art styles. **Toy** is open from the start. **Paper** unlocks when you clear chapter 1, and **Neon** unlocks with a 7-day check-in streak
- 6 languages: 简体中文, 繁體中文, English, 日本語, 한국어, Bahasa Melayu
- Optional sign-in with Google or a username, which turns on cloud saves and the leaderboard

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move | Arrow keys / WASD (hold to repeat) | D-pad or swipe |
| Wait one step | Space | Centre of the D-pad |
| Undo | Z / Backspace | Undo button |
| Record and start the next round | Enter | Record button |
| Reset the round | R | Reset button |

## Run locally

This is a plain static site with no build step and no dependencies (Node 20 or newer). ES modules need to be served over http:

```bash
npm run dev        # serves the game, opens it in your browser and keeps it in step with your edits
npm test           # replays every room's solution (normal and mirrored) through the real simulation
```

`npm run dev` (also `npm start`) uses `http://localhost:5173/`, or the next free port. Saving a `.css` file swaps the styles in place without reloading, so the room you are playing stays as it is; saving anything else reloads the page (progress is kept, it lives in localStorage). Add `-- --no-open` to skip opening the browser.

## Deploy (GitHub Pages)

Go to Settings → Pages → Source: *Deploy from a branch* → `main` / root. The site will be at `https://<user>.github.io/yesterday-me/`.

## Cloud sign-in (optional, Firebase)

Without this setup the game still works fully, but progress is saved on the current device only.

1. At [console.firebase.google.com](https://console.firebase.google.com), create a project and add a **Web app**. Copy its config into `js/firebase-config.js`.
2. Go to **Authentication → Sign-in method** and enable **Google** and **Email/Password**. Usernames are stored as hidden emails of the form `name@players.yesterday-me.game`.
3. Go to **Authentication → Settings → Authorized domains** and add `<user>.github.io`.
4. Go to **Firestore Database**, create a database, and paste the contents of `firestore.rules` into the Rules tab.

Data layout:
- `saves/{uid}` stores `{ state, name, updatedAt }`. When both a local and a cloud save exist, the one with more stars wins.
- `daily/{YYYY-MM-DD}/scores/{uid}` stores `{ name, score, ech, steps, at }`, where `score = echoes × 100 + steps` and a lower score is better.

## Files

```
index.html            page and HUD
css/style.css         layout; colours come from the current art style
js/sim.js             deterministic grid simulation (no DOM)
js/levels.js          rooms, par values and reference solutions
js/render.js          Three.js room renderer
js/themes.js          toy / paper / neon art styles
js/game.js            rounds, echoes, stars, daily systems, UI
js/guide.js           tutorial coach and owner's manual
js/music.js           synthesised background music
js/demos.js           scripted demo rooms the manual plays back
js/i18n.js            translations
js/main.js            boot, saves, Firebase
tests/levels.test.mjs solvability test
tests/demos.test.mjs  checks every manual demo ends as its page says
```
