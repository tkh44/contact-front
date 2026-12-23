# Regional operations

[Open the new interactive map room](https://contact-front-solo.tkh.workers.dev/map-room/) or [revisit the first four concepts](MAP_ROOM_FIRST_LOOK.md). Select a region, choose a plan and step through **Opening**, **Contact** and **Regroup**. **Compare Siversk** frames the current bridge map’s 960 × 640 m footprint over one district. **Terrain only** hides the overlays.

[![Regional atlas with all eight routes](images/regional-atlas.jpg)](https://contact-front-solo.tkh.workers.dev/map-room/)

## What changed

Each region has several places where a fight could develop. Forward deployments give the player a decision before the main force arrives. The map sizes and mission rules are design targets. The illustrated responses are scripted examples. The [playable Broken Axle sector](https://contact-front-solo.tkh.workers.dev/?map=axle) covers the flatter 960 × 640 m around Saint Anne. The larger regions on this board remain proposals.

| Region | Proposed area | Decision to test |
| --- | --- | --- |
| Broken Axle | 3.0 × 2.0 km | Send the trucks together or keep a second route available after the first truck commits. |
| Chalk Valley | 2.4 × 1.6 km | Risk a short route across the market or control the longer northern road past the quarry. |
| Greyhaven | 3.3 × 2.2 km | Decide when to abandon the rail line before the ferry leaves. |
| Home Straight | 2.7 × 1.8 km | Choose two rescue sites. The speedway is one possible pickup. |

**Full-region prototype.** Test with a rough road network, a scout team already at the church and three trucks waiting at the farm. Each route is about 2.2 km. At an assumed 10 m/s that is roughly 3 minutes 40 seconds of travel. Allow overlapping departures. Verify that losing a truck on one road leaves time and information to save the next two. If every fight converges on the church, open a farm lane around the junction.

**Check the longer journeys early.** The west rescue route in Home Straight combines a 2.1 km approach with a possible 3.4 km diversion and return. At 10 m/s that consumes about nine of the proposed twelve minutes before stops. Greyhaven’s forest detour measures about 3.8 km, so the patrol starts mounted near the station and needs an early warning to withdraw. Lengths are estimates from the drawn paths. An actual playtest must account for surface speeds, turning, deployment and combat.

## Board assets

The [atlas interface](map-room/atlas.js) draws the [operation and route data](map-room/operations.js) over [four aerial studies](map-room/districts.webp) created with the built-in ImageGen tool. To preview, serve the repository root and open `/docs/map-room/index.html`.

![Four aerial studies without overlays](map-room/districts.webp)

<details>
<summary>Final image generation prompt</summary>

```text
Create one finished full-bleed landscape atlas plate, a 3:2 wide sheet split exactly at the horizontal and vertical midlines into FOUR equal rectilinear, spectacular miniature ORTHOGRAPHIC aerial paintings in a 2x2 arrangement. Panel edges meet seamlessly with ZERO border, ZERO gutters, no typography, text, cartography symbols or lettering anywhere. For a premium contemporary RTS game's art department. These are 4 DISTINCT large regional landscapes as seen from STRAIGHT OVERHEAD like beautiful high resolution satellite photographs with hand-painted realism, visually clear roads continuous from edge to edge, detailed terrain and crisp ambient occlusion. No sky, no horizon, no angled perspective. Each quadrant spans roughly 3 kilometers across of fictional Eastern European countryside, several separate clusters of MANY TINY buildings linked by natural, clearly visible warm pale roads and farm tracks. Emphasize strong asymmetrical geography, realistic scale, interlocking farmland, cast shadows, earth and water, natural forms. Each building tiny, one percent width. Each mentioned landmark a SMALL part of its wider district. Clean light, distinct rich color palettes, no fog, no troops or explosions, no overlays.
TOP LEFT panel: September. Brilliant golden sunflower and ochre fields, orchard rows. A pale main road from bottom center forks and branches into long roads skirting a large irregular dark forested ridge on either side, with side roads connecting via a small village at the saddle. Small scattered farms, one village in upper left and a grain elevator in upper right. A handful of white wind turbines on the ridge.
TOP RIGHT panel: Verdant rolling Appalachian green foothills and pasture. A small terraced cream chalk QUARRY with turquoise pool occupies just the upper-left fifth. In the middle a winding market town with red tiled roofs and a church square, a small meandering stream along its right outskirts crossed by many little roads, wooded ridges southeast, a group of grain silos on the east edge. A diagonal road from lower left to upper right and a northern bypass route via the quarry.
BOTTOM LEFT panel: A cold steel-blue tidal coastline. Deep navy sea along the right edge and upper-right corner with an industrial harbor of long angular piers and breakwaters midway down the right shoreline. A tight brick residential port town in the lower center. A narrow RAIL YARD with rusty wagons runs diagonally through the middle toward the port. A second rail village in the upper left, beyond sage green pine forests and fields. A coastal highway and a separate curving forest road. A few rust-red freighters, coastal surf.
BOTTOM RIGHT panel: Autumn rust and orange forests, pine-green tree belts, patchwork of open meadows. A wide curving divided motorway running diagonally from left edge to lower-right edge with an interchange and rural overpasses. One SMALL burnt-red dirt OVAL SPEEDWAY with grass infield and grandstand in the lower left occupying only one sixth of panel width. A big loose suburb of red roof cul-de-sacs in upper left, industrial warehouses in center, dark blue lake at upper right surrounded by holiday cabins and a winding lakeside road.
```

</details>
