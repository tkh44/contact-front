# Contact calls

A shout gives the direction of incoming fire relative to the receiving squad's facing. It never gives the shooter's position. The radio log identifies the caller and centers on the friendly squad. A new warning can interrupt routine traffic. Shouts are limited to one per eight simulation seconds across the player's force, with an additional seven-second audio limit at fast game speeds.

With a living friendly command team, a non-officer team in roster slots 1–16 can follow up with a numbered Kestrel or Rook report to Actual. HQ replies “This is Actual, acknowledged.” This happens at most once per 45 simulation seconds. Other teams still get the directional warning. An urgent call can interrupt the exchange. Pausing cancels scheduled replies.

## Sound design and sources

The order of addresses and the distinction between handing over the channel and acknowledging reception come from [Army radio procedure, ATP 6-02.53](https://rdl.train.army.mil/catalog-ws/view/100.ATSC/0C45D378-25E0-438E-8881-749EF51DE080-1452191121290/atp6_02x53.pdf#page=186). For tone, [Andy Kennedy's interview about his sound design work including Generation Kill](https://matthewtoffolo.com/2016/04/18/interview-with-emmy-winning-sound-designer-andy-kennedy-band-of-brothers-generation-kill/) informed the separation of nearby voices from radio traffic.

All 42 lines are original synthetic speech generated locally with Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign. No show recordings, cloned actors or network speech service are involved. The 24 kHz mono sources use a wide band for the shout (95–7300 Hz) and a narrower band for the radio (290–2570 Hz) with synthesized key clicks. Each faction has an Opus/Ogg bank and an AAC/M4A alternative. Keep both encodings and the start/duration pairs in `src/game/contactCalls.js` synchronized when replacing clips.

## Regenerating a line

The 24 kHz mono sources come from `Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign` (snapshot `5ecdb67327fd37bb2e042aab12ff7391903235d3`) running locally on ROCm in `~/Tools/tts/.venv` (bfloat16, SDPA attention):

```python
from qwen_tts import Qwen3TTSModel
model = Qwen3TTSModel.from_pretrained(snapshot, device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa")
wavs, sr = model.generate_voice_design(text=text, language="English", instruct=prompt, max_new_tokens=120)
```

Orelia uses an American accent; Severia uses English with a light Eastern European accent. The generator prompts that produced this bank:
- Left/front/right/rear: `Contact <BEARING>!` — young male infantryman yelling a short, explosive warning across an open field, tense and breathless.
- HQ acknowledgement uses `This is Actual, acknowledged.` with `torch.manual_seed(624)` for Orelia and `torch.manual_seed(690)` for Severia. The prompt is “Experienced male officer in his forties answering a radio. Speaks {accent}. Firm mid-low voice. Fast, clear and confident delivery of a short, clipped radio reply in one continuous breath, without pauses.” Set `{accent}` to `standard American English` or `English with a light Eastern European accent` respectively. Before packing, apply FFmpeg `atempo=1.14` for Orelia or `atempo=1.08` for Severia to keep the reply around two seconds without raising the pitch.
- Numbered reports: `Kestrel Actual, this is Kestrel <number>. Taking fire, over!` (or `Rook`) — tense male squad leader in his early thirties, rapid clipped handheld-radio report.

Packing applies the wide shout band (95–7300 Hz) or the narrow radio band (290–2570 Hz) to the acknowledgement/reports, normalises RMS, soft-clips, inserts the leading/trailing key clicks, resamples the radio cuts by 22/23 for the 24 kHz sprite, and writes `assets/audio/contact/<side>.ogg` (Opus 24 kbps) and `.m4a` (AAC 48 kbps) from the same 24 kHz mono sprite. After any replacement, rewrite the offset/duration pairs in `src/game/contactCalls.js` from the same sprite so both encodings and the offsets stay in sync.

## Review

[Orelia voice bank](../assets/audio/contact/orelia.m4a) · [Severia voice bank](../assets/audio/contact/severia.m4a)

Each bank starts with left, front, right and rear warnings, then the HQ reply and numbered reports in order.

Run `node --test src/game/{contactCalls,radioVoice,atmosphere,combatAudio}.test.cjs`. In a battle with sound enabled, listen for the first warning with a living command team, then test again without HQ. Check intelligibility under overlapping gunfire, whether the local voice stands apart from the reply, and whether the frequency becomes distracting over a full match.
