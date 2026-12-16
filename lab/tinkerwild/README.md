# Tinkerwild

A build-anything physics sandbox. Bolt together a machine from 49 parts in any size from 1 by 1 to 5 by 5, then drive, sail, fly, hop, drill or rocket it across one continuous, fully diggable world 13 km wide, from the sea floor to the Moon 5 km up.

- **Adventure:** start with a buggy and 40 scrap. Feats unlock parts, ore and wrecks pay for them, and five bosses guard crates on the way to the Moon.
- **Heat:** once every crate is yours, raise the heat from the journal. Every crate is sealed again behind tougher, harder-hitting bosses, and prizes and enemy loot grow with each level. Heat 1 and 2 unlock new parts.
- **Creative:** every part, free. Summon any enemy or boss, or fight a copy of your own machine.

Open `index.html` in a browser. There is nothing to install or build.

## Controls

| | |
|---|---|
| A D / W S | drive / climb and sink (engines fire toward the key you press) |
| Q E | turn |
| Click or F | fire |
| Space | drill |
| G | grapple on and off (or hold the right button) |
| 1 to 5 | anything wired to that key |
| B | build, anywhere |
| M, R, T | journal and travel, flip upright, self-levelling on or off |
| Wheel | zoom (out far enough to see kilometres) |
| [ ] | in the build screen: make what you place smaller or bigger |

Touch controls appear after the first touch.

## Ideas worth knowing

- **Wire** (in the build screen) sets what makes a part run: a key, an enemy nearby, falling, tilting, having come loose, and so on. A rocket set to "After separating" under a decoupler, with TNT on its nose, is a homemade missile.
- **Mods** (Long barrel, Autoloader, Accelerator, Heavy rounds, Explosive rounds, Blast charge, Piercing rounds) boost every weapon they touch. Several on one weapon stack, each doing half as much as the last.
- **Any part can be bigger**: press [ and ] in the build screen to place it 2 by 2 up to 5 by 5. A big gun hits much harder per shot (a 5 by 5 missile rack fires a missile that does about 48 times the damage), engines, balloons, batteries and armour scale with their area. A big mod counts as that many small ones. Feats and heat levels unlock each size.
- Engines fire by the way they point **on screen**, so W climbs and D goes right even upside down.
- **Shields** soak up 300 damage each, then drop for 5 s.
- From heat 1, a copy of your own machine joins every boss fight.
- A piece with an **anchor** that you decouple stays for good. Add a gun and it is a turret; add blocks and it is a base.
- Closed and open-topped hulls float better than solid blocks.
- **Copy mine** turns a machine into a code anyone can load.

## Layout

- `src/data.js`: all the tables (parts, triggers, starter machines, enemies, terrain, places, feats). Machines are drawn as text, so adding one is a few lines. Append new parts and triggers at the end of their table, because blueprint codes store positions in it.
- `src/world.js`: terrain as a signed density field, with generation, digging and filling.
- `src/sim.js`: rigid-body machines, part behaviour, contacts, damage and splitting, shots.
- `src/game.js`: the save, feats, enemies, bosses, blueprint codes.
- `src/draw.js`, `src/build.js`, `src/main.js`: rendering, the build screen, and input, sound, menus and the loop.

## Check

```bash
node test.js
```

It loads the first four files without a page and checks that cars drive, boats float, planes fly, the rocket gets up to the Moon, every enemy turns up and fights, and blueprint codes round-trip.
