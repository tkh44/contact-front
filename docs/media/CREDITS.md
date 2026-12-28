# Contact Front footage and sound

[Watch the 65-second trailer](contact-front-trailer.mp4) · [Browse the media library](../media-index.md) · [Play First Light](https://contact-front-solo.tkh.workers.dev/?map=orchard)

## Inside the trailer

These six silent takes come from the trailer shoot. They preserve the interface and art as they appeared during production. The [project overview](../../README.md) has fresh captures of the current build. Each clip below is a 720p, 30 fps MP4.

| Take | Duration | What to look for |
| --- | ---: | --- |
| [Siversk flyover](clips/01_map_siversk_flyover.mp4) | 8 s | Follow the road from the river into town. |
| [Tactical Deployment](clips/02_cc_deploy_los.mp4) | 9 s | Watch the sight lines change during placement. |
| [Mechanized advance](clips/03_boarding_mechanized.mp4) | 10 s | Follow a squad into its carrier. |
| [Fire and movement](clips/04_sculpted_squad_cover.mp4) | 10 s | Compare the positions individual soldiers take in cover. |
| [Battle in progress](clips/05_living_battle_combat.mp4) | 17 s | Watch several units exchange fire in one wide shot. |
| [Map and model showcase](clips/06_studio_showcase.mp4) | 6 s | Inspect the terrain and equipment up close. |

The [Laurel Gate reference collection](../park-gate-research/RESEARCH.md#6-verified-reference-image-catalog-refs) lists all eleven landscape photographs and map sheets with their individual credits.

## Listen to the game

[Ordinary battle](battle-normal.wav) · [Heavy fire](battle-stress.wav) · [Earlier First Light mix](../field-review/first-light-mix.mp3)

The two WAVs exercise the same sound engine with ordinary and deliberately crowded event schedules. Both are 16 seconds of stereo audio at 32 kHz, rendered before browser compression. Start at a comfortable volume. In the ordinary pass, listen for rifles at four seconds, the autocannon near six and a half, then the tank around eight. Check whether you can still pick out radio cues under heavy fire. Both passes should go quiet at fifteen seconds.

The [sound renderer](../../scripts/render_audio.cjs) measured peaks of −6.99 dBFS and −7.01 dBFS respectively. Those measurements check headroom. Judging the mix on speakers or headphones still takes a listener.

## Music and effects

The trailer uses [“Hitman” by Kevin MacLeod](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1300013) (incompetech.com), licensed under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). The production edit trimmed and crossfaded the track, added fades, adjusted loudness, and mixed it with [procedural combat effects](../../src/game/combatAudio.js). The standalone clips are silent. The WAV samples contain game effects only.

## Reproducing the samples

From the repository root, run the following commands with Node 24 or later. The film tools use Linux Chrome Stable, FFmpeg and FFprobe. The contact sheet reads the six included clips. For a new take, run the source game on port 4173 and pass its local URL to the capture script. The capture script stages scenes for filming and depends on the game's development controls.

```sh
mkdir -p playtest
node scripts/render_audio.cjs playtest/normal.wav
node scripts/render_audio.cjs playtest/stress.wav --stress
node scripts/trailer/make_contact_sheet.mjs
node scripts/trailer/capture_clips.mjs --clips=1 --url=http://127.0.0.1:4173
```

The contact sheet and newly captured takes go into `playtest/`. To inspect a new set of six takes, pass `--clipsDir=playtest/clips` to the contact sheet script.
