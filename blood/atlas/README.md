# Terrain sight

Open /guide/terrain/ or select Terrain sight in the mission guide. The map query selects the initial battlefield. The blood-web island changes objectives locally, loading only the selected image. No game session or account is required.

The [pinned framework](https://github.com/anomalyco/blood-web/tree/c5a040364734a80a847bca44cd63f6c66fcfdd15) is experimental. The normal site build ships the generated assets in guide/terrain, including the framework license. No compiler or npm changes are needed for deployment.

After a map, objective or sight rule changes, rebuild with Blood 0.0.25, Clang, wasm-ld, Git, Node 22.2+ and the game's npm dependencies. Set BLOOD_WEB_DIR to a local blood-web checkout at the revision in build.sh. The default is ~/github/blood-web.

    bash blood/atlas/build.sh
    node --test src/game/terrainAtlas.test.cjs src/game/guide.test.cjs
    npm run check:solo

The build tests each 4 m sample against the JS terrain obstruction function before writing images. Both paths use points 2.1 m above the ground and the current game grids. The chart ignores buildings, smoke and unit-specific spotting limits. Review new plots and remove obsolete images when deleting objectives. The compiler uses a temporary workspace. The UI template uses the pinned counter example's host bindings.
