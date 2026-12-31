<img src="assets/icon.svg" width="64" height="64" alt="">

# Gloamvault

Carry a lantern through the ruined choir, face the ash revenant and rekindle the candle altar.

**The Broken Vigil** is the first playable native macOS encounter. The campaign remains in the original browser game. Its source, save format and development archive are preserved here for comparison. The native application has no campaign saves, no audio and no dependency on a browser or Diablo data.

## Play on macOS

Install Apple's Command Line Tools, CMake 3.25 or newer and Node.js 22 or newer. From the checkout run

```sh
bash native/build.sh
open .scratch/build/game/Gloamvault.app
```

The first build downloads SDL 2.32.10 and libpng 1.6.58, verifies their checksums and links both statically. The build checks the exported art, runs simulation tests, assembles the resources and signs the app locally. You can move the resulting app and run it offline. This is a development build for free, noncommercial use.

| Action | Control |
| --- | --- |
| Move | Click the ground, WASD or arrows |
| Approach and attack | Click the revenant once or hold to keep attacking |
| Swing in place | Shift-click toward a target or use Space |
| Cast Wick Ward | Right click or Q to absorb one hit |
| Dodge | Ctrl with a direction, or Ctrl alone to retreat |
| Veil or widen the lantern | L |
| Change armor before combat | Tab |
| Restore the vigil | After the revenant falls, click the altar or press E near it |
| Follow, Overview or Close | C |
| Pause or restart | Esc to pause, R to restart |

## Native development

The [native notes](native/README.md) describe replays, new art production and the boundary between the original game and the native build. The [baseline](native/BASELINE.md) records the pinned sources and early measurements.

Gloamvault contains **modified portions of DevilutionX** under its [Sustainable Use License](native/engine/LICENSE.md). See [notices](native/NOTICE.txt), the [SDL license](native/SDL-License.txt) and the [PNG license](native/PNG-License.txt). The original game and artwork are separate from those dependencies.
