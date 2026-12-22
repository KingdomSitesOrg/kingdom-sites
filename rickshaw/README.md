# Sonapur Rickshaw

A 3D open-world driving game made from three phone videos of a rickshaw ride in
rural Bangladesh. You drive the green electric rickshaw, fast as a race car,
through villages, a packed bazar, river bridges and a small city.

Everything is code: every texture, model, sign and sound is computed when the
page loads. There are no image, model or audio files. The one library is
three.js, kept in `vendor/three`.

## Play

It needs a web server (browsers do not load modules from a double-clicked file):

    node dev/serve.mjs 8080

then open http://localhost:8080.

To put it on the live site, move this folder into `public/`; it will be at
`/rickshaw/index.html`. It is kept outside `public/` so that it is not live by
accident.

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Drive, brake, steer | WASD or arrows | triggers, left stick |
| Handbrake (drift) | Space | A |
| Boost | Shift or N | B or RB |
| Horn | H or Q | X |
| Camera: chase, far, driver HUD, your seat, bumper | C | Y |
| Look back | B | LB |
| Back on the road | R | Back |
| Map | M | |
| Lights | L | pad down |
| Time of day | T | |
| Radio | J | pad left |
| Garage | G | |
| Photo mode | F | |
| Pause | Esc or P | Start |

On a phone the controls appear on the screen.

## Working on it

`ARCHITECTURE.md` explains how the parts fit together and how to take
screenshots and run tests without a graphics card (`dev/shot.mjs`).
Quality can be forced with `?q=low`, `medium`, `high` or `ultra`.
