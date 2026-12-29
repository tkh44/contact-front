# Adaptive scenery in battle

Add `&quality=full` to a map URL when comparing live captures, for example
`/?map=laurelgate&quality=full`. This keeps the normal distance thresholds.
Explore, deployment, menus, replays and pause already use those thresholds.
Zooming in always brings back full detail.

During a live battle the renderer measures one scene and effects pass about
every 200 ms using a WebGL2 asynchronous GPU timer. Browsers without the
extension use visible frame intervals, which can also reflect CPU contention.
Ten samples make one window. Two consecutive windows with a median above
36 ms move scenery one step toward lighter detail. Five consecutive medians
below 21 ms restore a step. If restoring detail leads to another reduction,
subsequent attempts wait longer. Hidden tabs and long gaps discard the window.

The three steps use 1×, 1.25× and 1.6× camera height only for the existing
tree atlas, supply stacks and small prop shadows. This keeps the camera,
unit models, simulation, sight, picking and HUD unchanged. At 106 m the
lightest step uses the tree atlas and distant supply stacks. On pause the
same view should show three-dimensional trees and detailed supply stacks.

## Check a local build

Run `node --test src/game/modelQuality.test.cjs`. In the local source server,
start a battle, hold the camera near 106 m and inspect
`window.__ironCrossingGame.getRenderer()._modelQuality` in the console.
The timer should be present on supporting GPUs. The full-quality override
omits the monitor entirely. To exercise transitions on fast hardware,
feed synthetic samples in a throwaway session.

```js
const view = window.__ironCrossingGame.getRenderer();
const feed = (ms, count) => {
  for (let i = 0; i < count; i++) view._modelQuality.sample(ms);
};
feed(56, 50);
```

Wait a frame, check tier 2 and pause to compare detail. Resume and run
`feed(13, 110)` to check recovery to tier 0. Synthetic samples verify
switching and recovery only. A measured speedup requires a real workload
on the target hardware.
