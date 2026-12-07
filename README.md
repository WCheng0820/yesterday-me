# 昨日的我 · Yesterday Me

A time-loop co-op puzzle game that runs in the browser. Every round is recorded, and next round your past self (an "echo") replays exactly what you did. To clear a room, you need to work alongside up to 4 of your past selves. Get the timing wrong and an echo walks into a laser: that's a paradox, and the round resets.

- 3D rooms with a fixed camera, controlled with up/down/left/right moves
- 19 rooms over 7 chapters, each worth 3 stars: clear the room, finish the winning round within the room's step goal, and collect the gem
- Two mechanics we haven't seen elsewhere:
  - **Tape splicing** (chapter 5): some rooms start with "yesterday's tape", a locked echo you can't erase. You can splice its track instead, cutting a cell or inserting a wait, with a limited number of splices.
  - **Watched echoes** (chapter 6): in some rooms an echo you can see (same row or column, nothing in between) pauses its tape for that step.
  - Chapter 7 combines both.
- A step-by-step tutorial on rooms 1-1, 1-2, 5-1 and 6-1 that highlights the button to press next. You can skip it, and replay it from the rear-panel settings.
- A VCR owner's manual (book button). Each page plays a short demo room in live 3D, in the current art style, with VCR-style playback controls. Pages for splicing and watched echoes unlock when you reach those chapters.
- A daily challenge with a modifier and a daily leaderboard, plus 3 daily tasks with a reward chest and a 7-day check-in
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

This is a plain static site with no build step. ES modules need to be served over http:

```bash
npx serve .        # or: python -m http.server
npm test           # replays every room's solution (normal and mirrored) through the real simulation
```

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
js/demos.js           scripted demo rooms the manual plays back
js/i18n.js            translations
js/main.js            boot, saves, Firebase
tests/levels.test.mjs solvability test
tests/demos.test.mjs  checks every manual demo ends as its page says
```
