# Game Brief: Cầu lông chibi 3D

<!-- Written by /adopt on 2026-12-19 from the adopted game's design spec, which stays the
     detailed source: docs/superpowers/specs/2026-12-19-badminton-design.md. Where the two
     differ, the spec wins. *(guessed)* = not stated in the spec, or marked there as Claude's choice. -->

## In your words

**Pitch:** Play a chibi badminton singles match to 21 in your browser, where your timing and where you stand decide every shot.

**Genre:** 3D arcade sports (badminton)

**Controls:** WASD move, mouse aims (ring on the court), left click hard shot (hold to charge), right click soft shot, hold S for a high deep shot, Shift sprint, Space jump, Q lunge or dive, Esc pause.

**Question:** Does hitting the shuttle with good timing feel satisfying, rally after rally? *(guessed)*

**Hooks:** The shot type comes from the button and the height of the shuttle at contact, with a real timing window and no auto-correction.

**Intent:**

## Look and references
- Look: chibi toon characters with black outlines, a bright indoor hall with a green court, white lines and low-poly spectators; yellow shuttle trail, red-orange on a smash.
- References: just volleyball (low third-person camera, ground aim marker, feel). Its names, characters, court, colours and UI are not copied.
- View: 3D · Camera: low third person behind the player, free mouse rotation.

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
- [ ] Movement and reaction poses, swings with a timing window, and the shot table
- [ ] Serving, singles scoring, rally calls and the full match flow
- [ ] Bot opponent with three difficulty levels
- [ ] Vietnamese menus, HUD, result screen and shuttle indicator, plus synthesized sound and hit effects
- [ ] Training mode with a shuttle feeder

## Keep
-

## Avoid
- Every press producing a good shot (auto-aim, auto-hit)
- A shuttle that flies like a ball
- A camera that takes control, or delayed or smoothed mouse aim
- A bot that cheats
- Looking like a copy of just volleyball

## Out of scope
- Online play, two players on one machine, doubles
- Character customisation, currency, unlocks, ranking, replays
- Phones, touch and gamepads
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
