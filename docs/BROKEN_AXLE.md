# Broken Axle · Saint Anne

[Play the mission](https://contact-front-solo.tkh.workers.dev/?map=axle). [Compare the regional study](MAP_ROOM.md).

The briefing shows a wider aerial impression of the two roads. The WebGL battlefield uses authored terrain, cover and road coordinates from [axleData.js](../src/game/axleData.js). The playable window centers on the shelled parish between the farm and the two depots. Both roads stay below a 2% grade in the lane tests. Alternate starting positions let the heavier ambush change sides while keeping replays reproducible.

- [Actual gameplay in Chrome](images/broken-axle.jpg)
- [Briefing plate](../assets/previews/broken-axle.webp), generated with the built-in ImageGen tool and encoded as WebP
- [Original vehicle and church meshes](../src/game/axleModels.js) and [battlefield details](../src/game/axleLandscape.js)

<details>
<summary>Final briefing image prompt</summary>

```text
A wide 16:9 overhead photorealistic battlefield reconnaissance photograph for a modern indie RTS video game, perfectly top-down aerial view of FLAT shell-torn Ukrainian-inspired eastern European farmland in late summer warm daylight. A single large battle map. No sky, no horizon, no mountains, no ridges, no perspective horizon, no typography, text, symbols, HUD, arrows, borders, or watermarks at all. Accurate legible rough geography essential. The entire battlefield roughly one kilometer wide shown in one frame. A pale asphalt road starts at the BOTTOM CENTER of the frame through a farm with 3 small olive tanker trucks and weathered sheds. It winds up vertically to a clearly visible enormous Y SHAPED fork in the EXACT HORIZONTAL CENTER and 59% from top, among a bombed village of red tiled cottages, a roofless stone chapel, and abandoned burned military trucks. Two main asphalt roads at the fork split apart and curve northwest toward a small industrial motor depot and damaged cluster of village houses located at 17 percent from LEFT and 14 percent from TOP, and northeast toward a bright steel grain silo complex at 83 percent from LEFT and 14 percent from TOP. Make this clear shape. Some thin farm tracks loop around outer edges between the fields. Plenty of open farmland. Golden sunflower and wheat fields between roads broken up by irregular angular brown ploughed dirt plots, scattered hedgerows, lines of dark green poplars, patches of dense woodland at sides. War torn but still colorful, unpaved zig-zag trenches, dark shell craters, scorched fields, broken houses, dead trees and light wisps of black smoke from two smouldering vehicle wrecks. Focused and detailed battle-scarred land and roads. Unmistakably FLAT open sunlit European farmland, detailed textured realism. Bright daylight, short cast shadows, restrained military color grading. A beautiful, highly readable authentic photorealistic map.
```

</details>
