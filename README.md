# Spelunker

A top-down 3D roguelike dungeon crawler that runs in the browser, on phones and computers. You are lowered on a rope through the Greek Labyrinth, Maya Xibalba, and the Egyptian Duat, and the cave turns psychedelic wherever your lamp shines.

## Run it

The game uses JavaScript modules, so open it through a local web server instead of double-clicking the file:

```
python3 -m http.server 8000
```

Then go to http://localhost:8000. There is no build step. You need an internet connection, because Three.js (0.180.0) loads from jsDelivr and the fonts load from Google Fonts.

## Controls

| Action | Touch | Keyboard and mouse | Gamepad |
|---|---|---|---|
| Move | Drag on the left | WASD or arrow keys | Left stick |
| Strike | Hold the pick | Click or J | X |
| Dash | Tap the arrows | Space, Shift, or K | A or right bumper |
| Flare | Tap the sun | Right click, E, or L | Y or right trigger |
| Pause | Pause button | Esc or P | Start |

## Bosses

Each world ends with one of three bosses. The original three come first. After your first win, any you have not met yet come next, and then it is random. Everyone playing the same Daily Run gets the same three.

| World | Bosses |
|---|---|
| The Labyrinth | Asterion, Talos, Ariadne |
| Xibalba | Camazotz, One Death and Seven Death, Vucub Caquix |
| The Duat | Apep, Ammit, the Ferryman |

In every fight, red means danger and blue light means safe.

## The Ascent

An epilogue. Each time you say your name at the bottom of a regular run, you earn one climb back up, carrying up to seven gifts from that run. You leave a gift at each gate, learn a new move, and carve the inscriptions. Your climb is saved at the start of every floor. The gifts you leave wait on the first altars of your next descent, at the level you left them. Daily Runs end at the bottom.

## Modes

Use the arrows on either side of the main button on the title screen. Each mode appears once it is open.

| Mode | Opens | What it is |
|---|---|---|
| Descent | Always | The regular run |
| Daily Run | After finding all twelve inscriptions | One shared descent with a new twist each day, and one scored attempt |
| The Hoard | After a full Ascent | Fifty waves in one shifting room, with gold to spend, a boss every fifth wave, and the option to keep going |
| Practice | After you meet a boss | Fight any boss you have met, with a fresh set of gifts. It never changes your scores |

## Files

| File | What it holds |
|---|---|
| `index.html` | Page, menus, HUD, and styles |
| `js/content.js` | Worlds, foes, gifts, Memories, lanterns, Trance levels, and story text. Start here to tune balance |
| `js/dungeon.js` | Seeded floor generation, for the descent and the climb |
| `js/daily.js` | The Daily Run: twists, schedule, and shareable results |
| `js/game.js` | Combat, enemy and boss behavior, the Ascent, input, menus, and saving |
| `js/gfx.js` | Models, shaders, effects, and post-processing |
| `js/audio.js` | Synthesized music and sound effects |

Progress is saved in the browser's local storage, so it is not part of this repository.
