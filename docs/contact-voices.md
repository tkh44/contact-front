# Contact calls

A shout gives the direction of incoming fire relative to the receiving squad's facing. It never gives the shooter's position. The radio log identifies the caller and centers on the friendly squad. A new warning can interrupt routine traffic. Shouts are limited to one per eight simulation seconds across the player's force, with an additional seven-second audio limit at fast game speeds.

With a living friendly command team, a non-officer team in roster slots 1–16 can follow up with a numbered Kestrel or Rook report to Actual. HQ acknowledges. This happens at most once per 45 simulation seconds. Other teams still get the directional warning. An urgent call can interrupt the exchange. Pausing cancels scheduled replies.

## Sound design and sources

The order of addresses and the distinction between handing over the channel and acknowledging reception come from [Army radio procedure, ATP 6-02.53](https://rdl.train.army.mil/catalog-ws/view/100.ATSC/0C45D378-25E0-438E-8881-749EF51DE080-1452191121290/atp6_02x53.pdf#page=186). For tone, [Andy Kennedy's interview about his sound design work including Generation Kill](https://matthewtoffolo.com/2016/04/18/interview-with-emmy-winning-sound-designer-andy-kennedy-band-of-brothers-generation-kill/) informed the separation of nearby voices from radio traffic.

All 42 lines are original synthetic speech generated locally with Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign. No show recordings, cloned actors or network speech service are involved. The 24 kHz mono sources use a wide band for the shout (95–7300 Hz) and a narrower band for the radio (290–2570 Hz) with synthesized key clicks. Each faction has an Opus/Ogg bank and an AAC/M4A alternative. Keep both encodings and the start/duration pairs in `src/game/contactCalls.js` synchronized when replacing clips.

## Review

[Orelia voice bank](../assets/audio/contact/orelia.m4a) · [Severia voice bank](../assets/audio/contact/severia.m4a)

Each bank starts with left, front, right and rear warnings, then the HQ reply and numbered reports in order.

Run `node --test src/game/{contactCalls,radioVoice,atmosphere,combatAudio}.test.cjs`. In a battle with sound enabled, listen for the first warning with a living command team, then test again without HQ. Check intelligibility under overlapping gunfire, whether the local voice stands apart from the reply, and whether the frequency becomes distracting over a full match.
