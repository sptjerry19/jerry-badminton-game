# Game Brief: Cầu lông chibi 3D

<!-- Written by /adopt on 2026-12-19 from the adopted game's design spec, which stays the
     detailed source: docs/superpowers/specs/2026-12-19-badminton-design.md. Where the two
     differ, the spec wins. *(guessed)* = not stated in the spec, or marked there as Claude's choice.
     Updated 2026-12-22 to match the built game; docs/jerry-roadmap.md sets the current scope. -->

## In your words

**Pitch:** Play a chibi badminton singles match to 21 in your browser, where your timing and where you stand decide every shot.

**Genre:** 3D arcade sports (badminton)

**Controls:** WASD move, mouse aims (ring on the court), left click hard shot (hold to charge), right click soft shot, hold S for a high deep shot, Shift sprint, Space jump, E smash (Space + E jump smash), Q dive, Esc pause.

**Question:** Does hitting the shuttle with good timing feel satisfying, rally after rally? *(guessed)*

**Hooks:** The shot type comes from the button and the height of the shuttle at contact, with a real timing window and no auto-correction.

**Intent:**

## Look and references
- Look: chibi toon characters with black outlines, three courts (outdoor park, training hall, professional arena) with white lines and low-poly spectators; yellow shuttle trail, red-orange on a smash.
- References: just volleyball (low third-person camera, ground aim marker, feel). Its names, characters, court, colours and UI are not copied.
- View: 3D · Camera: two views, switched during play. High and still behind the own baseline with the whole court in the picture (default), or low third person behind the player, turning slightly with the aim. The mouse, or a drag on a stroke button, moves the aim point.

## First minute
Click to start, move behind the baseline, aim the ring into the other court, serve, and return Mai's replies until the first point is called. A timing grade appears after every hit. *(guessed)*

## Challenge
Easy, Medium and Hard bots differ in reaction time, speed and timing error. Losing a match means starting a new one.

## Core loop
- Read the shuttle, get into position, aim the ring.
- Swing at the right moment: a perfect hit goes where you aimed, an early or late one drifts and weakens.
- Win the rally, score, serve again; first to 21 (or 11).

## Goal & fail state
- Win the game to 21 (win by two, cap 30) or 11 (cap 15); lose if Mai gets there first.

## Features
- [x] Court, net, hall and shuttle flight with air drag and collisions
- [x] Chibi players, movement, jump, lunge and dive, stamina, camera and aim ring
- [x] Movement and reaction poses, swings with a timing window, and the shot table
- [x] Serving, singles scoring, rally calls and the full match flow
- [x] Bot opponent with three difficulty levels
- [x] Vietnamese menus, HUD, result screen and shuttle indicator, plus synthesized sound and hit effects
- [x] Training mode with a shuttle feeder
- [x] Four characters, three courts, guest profiles and a cosmetic-only wardrobe (added by the roadmap)
- [ ] Academy: beginner tutorial and all 12 graded lessons built, not yet tried by players
- [ ] Doubles with a bot partner: built, not yet tried by players
- [ ] Touch controls: built, not yet tried on real phones

## Keep
-

## Avoid
- Every press producing a good shot (auto-aim, auto-hit)
- A shuttle that flies like a ball
- A camera that takes control, or delayed or smoothed mouse aim
- A bot that cheats
- Looking like a copy of just volleyball

## Out of scope
Not in the current build. Items marked *(roadmap)* are planned in docs/jerry-roadmap.md.
- Online play *(roadmap; a local two-window prototype is in prototypes/match-server)*
- Online doubles, ranking and replays *(roadmap)*
- Two players on one machine, gamepads
- Real-money purchases, or gear that changes how a player hits
- Background music

## Build order
1. A playable match: poses, swings and shots, serve, rules, bot, match flow (plan tasks 7-13)
2. Training mode (task 14)
3. Menus, HUD, sound and effects (tasks 15-16)
4. Debug tools, tuning and end-to-end checks (task 17)

---
**Kill condition:** hitting still does not feel satisfying after two tuning rounds. *(guessed)*

**Who it's for / what they feel:** badminton players and Jerry Badminton followers who want a quick match that rewards timing. *(guessed)*

**Games you love / don't:** just volleyball (camera, aiming, feel).
