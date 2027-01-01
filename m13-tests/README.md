# M13 candidate verification

`node --test m13-tests/*.test.mjs` runs the pure and integrated actual-WAV tests, including both 1s and macro+fringe layers. The browser smoke script is optional and requires an installed Playwright Chromium. In cloud managed preview the actual app was tested via the cloud browser instead because the shell's Chromium binary is unavailable. Details in research/M13-terrain-handoff-20270101.md. No real mic input, private recordings, or external API used.
