# Review the bridge and cabin with Baku

Use this local check after changing either Laurel Gate landmark. It inspects copies of the two shipped GLBs. Keep authoring and export in the bundled Blender 4.5.18 LTS. The website, player and Cloudflare Worker have no Baku dependency.

## Run on the studio workstation

The check uses the [official Baku 0.7.5 Linux x64 release](https://github.com/anomalyco/baku/releases/tag/v0.7.5) and its [matching script API](https://github.com/anomalyco/baku/blob/v0.7.5/.opencode/skills/baku/SKILL.md). It expects the studio Linux layout with Node at `/usr/bin/node`, GNU tar, Zstandard, bubblewrap with user namespaces enabled, and access to the render device at `/dev/dri/renderD128`. Allow about 2 GB of temporary space.

From the repository root, supply a local archive and a new directory outside the game. This command never downloads anything.

```sh
node scripts/art/baku/inspect.cjs \
  "$HOME/Downloads/baku-0.7.5-linux-x64.tar.zst" \
  "$HOME/Pictures/landmarks-$(date +%Y%m%d-%H%M%S)"
```

The runner verifies the SHA-256 of the private archive copy before extraction. The pinned digest is `6fb277ebde27c2454645a63e68ce93a7a7e7de82766e4c98cf35bc5a19a32ac5`. It starts two named Baku sessions in a disposable, network-isolated sandbox and mounts copies of the inputs read-only. Each session imports one model, activates its base color images and requests four textured Workbench views. If isolation, digest verification or rendering fails, the runner exits with an error. Fix the prerequisite and rerun. The runner cleans its temporary files on normal completion or handled errors. You own the original download.

## Judge the results

- Open **bridge.png**. Follow the road stripe from above and look for detached stonework in the arch detail.
- Open **cabin.png**. Inspect the porch supports, log ends, roof seams and windows. Flat grey panels can indicate a missing active texture.
- Read **inspection.json** for input hashes, triangle totals, grounding and the closest points between the bridge deck and dressed granite. The reference run found 16,388 bridge triangles, 17,844 cabin triangles and a minimum deck gap of 0.00048 mm. One contact point cannot establish continuous support along the span.
- Check both models again in the actual game. Workbench previews cannot verify the game's lighting, shaders, terrain placement, traversal or line of sight.

The checks compare named meshes, per-mesh triangle counts, material and color image assignments, image names, bounds within a millimeter and a grounded base. The importer can append `_Data` to texture names. Missing or blank views fail the run. The bridge must report contact within one millimeter. These two camera sets assume static, untransformed mesh nodes. To review another landmark, author its own views and contact pair in `views.cjs`. Animated rigs need pose-aware measurements.

Run the offline validator tests without Baku or a GPU with `node --test src/game/bakuInspection.test.cjs`. They exercise synthetic import reports based on the real GLBs. Run the full command above for actual rendering.
