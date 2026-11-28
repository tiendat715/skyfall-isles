# Skyfall Isles

[![Make Minecraft entry](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![Rank](https://make.fun/badge/make-minecraft-01/tiendat715/skyfall-isles/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![Reward](https://make.fun/badge/make-minecraft-01/tiendat715/skyfall-isles/reward.svg)](https://make.fun/bounty/make-minecraft-01)

A voxel sandbox played in the browser, built for make.fun's **Make Minecraft (with a twist!)** bounty.

Two floating islands hang over an empty void: one right-side up, and one mirrored above it, growing
downward with its trees and glowshard ore hanging upside down. Every 45 seconds gravity flips. You fall
"up" onto the other island, the camera rolls 180° with you, and your controls stay the same from where
you are standing. Mine the six Sky Shards — three per island — to win. The void costs a heart, and three
hearts is all you get.

## Controls

- **WASD** — move (what forward means follows gravity)
- **Space** — jump
- **Mouse** — look; **left click** mines, **right click** builds
- **1–9** or **mouse wheel** — pick a block
- **R** — restart
- Click the page to lock the pointer and start playing

## Run it

```sh
node serve.ts
```

Then open <http://localhost:8080>. It is a static game: no build step, no library, no network requests.

`?shot=start|play|flip|end&seed=N` stages one of the screenshot scenes; `?debug` exposes
`window.__skyfall` for poking at the simulation.
