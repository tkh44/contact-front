# Beyond the bridge

[Open the interactive map room](https://contact-front-solo.tkh.workers.dev/map-room/first-look.html). Choose a map, pick either opening and select **Show countermove** to see one possible response. These are concept diagrams with scripted examples. Distances, sightlines, timing and balance still need gameplay tests.

[![Four concept maps with opening routes](images/map-room.jpg)](https://contact-front-solo.tkh.workers.dev/map-room/first-look.html)

## Original prototype priorities

**White Scar first.** In the [earlier map study](MAP_STUDY.md), an Orelian rifle squad took 69.4 seconds to reach the Siversk center versus 54.3 at Orchard Vale. A failed push can cost a long walk back. Build two short, protected links between the quarry routes. Use both factions to test whether infantry can switch flanks after contact, whether the pumps can see both kilns, and whether a player who loses the first fight still has a credible second move.

**Last Train for a new mode.** Try departure windows on a rough rail yard before investing in scenery. A 45-second lead-in gives slower units time to move. The first departure at 2:45 leaves a team until 1:45 to begin an uninterrupted minute of control. Check actual arrival and capture times with infantry-only forces. Players should understand when a departure is secured without reading a tutorial.

**Bell Lap** tests advance warning and rotation. A slower force should be able to intercept the faster one by taking the infield. **Broken Axle** tests route choice and escort orders. The critical test is whether losing the first truck still leaves time to win with the other two.

## Board assets

The [interactive board](map-room/first-look.html) uses [hand-authored SVG terrain](map-room/terrain.js) and [route and mission data](map-room/board.js). The [four landscape studies](map-room/landscapes.webp) are mood paintings made with the built-in ImageGen tool and encoded as one WebP. The source image is shown below. To preview locally, serve the repository root and open `/docs/map-room/first-look.html`.

![Quarry, railway yard, speedway and convoy landscape studies](map-room/landscapes.webp)

<details>
<summary>Final image generation prompt</summary>

```text
Create a single atmospheric environment concept art mood board for CONTACT FRONT, an original fictional contemporary combined arms strategy game. WIDE landscape 3:2 sheet divided PRECISELY at 50% in both directions, exactly four equally sized rectilinear landscape paintings in 2 columns × 2 rows. Full bleed, absolutely no gutters, seams, frames, margins, typography, lettering, numbers, graphics, maps, captions, watermark or logos. These are cinematic, ground-filled, slightly elevated establishing vistas, like finely observed painted photoreal AAA game environment key art. The four locales must look radically different in palette, light, atmosphere and shape, all Eastern European. Excellent fine detail with weathered surfaces, dramatic light, a sense of human scale. Anchor each main subject across the horizontal middle of its quadrant, suitable for wide cropping.
TOP LEFT: White Scar. A spectacular horseshoe open-pit chalk quarry, ivory limestone switchback terraces curling around a brilliant turquoise pool, a rust-red steel industrial conveyor runs diagonally along the benches, angular industrial buildings, dark green pine rim. Warm late afternoon sun, violet shadows. A tiny olive wheeled scout vehicle on the quarry road.
TOP RIGHT: Last Train. Cool moody blue-hour at a wet rail yard. Multiple shiny tracks fan out from a round rail turntable to a brick engine house, vermilion parked freight wagons, canopy, yellow station lights, signal lamps and a spectacular plume of steam glowing orange in blue mist. Vintage war movie ambience with modern diesel rolling stock.
BOTTOM LEFT: Bell Lap. High oblique panorama of an abandoned oval dirt motor speedway, sweeping burnt-red oval banked track clearly visible curving around an overgrown green grass infield with little groves of trees. Derelict skeletal concrete grandstands with empty seats, towering floodlights. Overcast pale mint sky, faded bleached pink advertisements without letters. A tiny olive light scout buggy kicks up dust racing across this forgotten arena.
BOTTOM RIGHT: Broken Axle. A small convoy of olive drab modern military fuel trucks with cylindrical tanks, no insignia, seen from behind where a country road forks into two routes around a large wooded hill. Striking bright gold sunflowers in foreground. White electricity wind turbines crown the dark ridge in the distance. Amber sun breaking through storm clouds, dust, a thin plume of distant black smoke. Make the four landscapes feel lived in, grounded, coherent as a set yet individually iconic.
```

</details>
