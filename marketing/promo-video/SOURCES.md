# Audio Asset Sources & Licenses

## Background Music (BGM)

- **Track**: `Silicon Horizon` (Original Instrumental generated via Google Flow Music, `https://www.flowmusic.app/song/bc3cf6da-1a2f-4b35-8ac8-8ee14b9c31a1`)
- **Style / Tempo / Key**: Minimalist editorial tech downtempo (warm Rhodes electric piano, subtle analog pad, crisp light percussion), `120 BPM`, `C minor / Eb major`
- **Alignment**: `bgm_start = 28.0s` (`[28.0s – 58.0s]` window). The track's exact `32.000s` main groove drop (`+8.0 dB` jump) aligns to video `4.000s` (frame `120`, Act 2 Drop).
- **Vocal Verification**: Full `[27.5s – 58.5s]` window auditioned end-to-end — confirmed 100% pure instrumental with zero vocals or vocal chops.
- **Format**: Cleaned to 48 kHz stereo 16-bit PCM WAV (44-byte RIFF header) via `audio_craft.py clean-bgm`.

## SFX Asset Sources & Licenses

All sound effects are sourced from **Earshot** (`leonxlnx.github.io/earshot-site`), normalized to 48 kHz stereo 16-bit PCM WAV (`-3.0 dBFS` peak, 44-byte RIFF header). Pitched chimes were harmonically tuned to the `C minor / Eb major` BGM key before final `-3.0 dBFS` normalization.

| File | Source | License | Usage (Cue) |
| :--- | :--- | :--- | :--- |
| `click_thock.wav` | Earshot `click/thock` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act2PhotoClick`, `Act2Mp4Lock`, `Act2GifClick`, `Act3ClickSaveAll`, `Act4AToggleHighlight` |
| `cut_hit_air.wav` | Earshot `cut_hit/air` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act2DropHit` |
| `notify_mid_tine.wav` | Earshot `notify/mid_tine` (`leonxlnx.github.io/earshot-site`, pitch-shifted `-1 st` to `G`) | MIT / Public Domain | `Act2PhotoSaved`, `Act2Mp4Saved`, `Act2GifSaved`, `Act5HistoryGlow` |
| `pro_click_tink.wav` | Earshot `pro_click/tink` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act5Chip1`, `Act5Chip3`, `Act5Chip5` |
| `pro_hover_tick_glass.wav` | Earshot `pro_hover_tick/glass` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act4ASliderTick1`, `Act4ASliderTick2`, `Act4ASliderTick3` |
| `pro_pop_in_airy.wav` | Earshot `pro_pop_in/airy` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act1BtnPop`, `Act4ASwitchCorner`, `Act6Bento1`, `Act6Bento2`, `Act6Bento3` |
| `pro_typing_key_blip.wav` | Earshot `pro_typing_key/blip` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act5Chip2`, `Act5Chip4` |
| `shine_air.wav` | Earshot `shine/air` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act0CoverSheen`, `Act6LogoSheen` |
| `slide_panel.wav` | Earshot `slide/panel` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act1NativeReveal`, `Act3SaveAllEnter`, `Act4ACornersEnter`, `Act4BWipeDim`, `Act4BTriSplit` |
| `success_done.wav` | Earshot `success/done` (`leonxlnx.github.io/earshot-site`, pitch-shifted `+3 st` to `C`) | MIT / Public Domain | `Act6LogoResolveChime` |
| `success_triad.wav` | Earshot `success/triad` (`leonxlnx.github.io/earshot-site`, pitch-shifted `+3 st` to `Eb-G-Bb`) | MIT / Public Domain | `Act3AllSaved` |
| `thump_soft.wav` | Earshot `thump/soft` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act6LogoSettle` |
| `tock_glass.wav` | Earshot `tock/glass` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act1StrikePhoto`, `Act1StrikeVideo`, `Act3Wave1`, `Act3Wave2`, `Act3Wave3`, `Act3Wave4` |
| `toggle_shutter_open.wav` | Earshot `toggle/shutter_open` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act0ShutterOut`, `Act5TranscodePulse` |
| `whoosh_fast_reverse.wav` | Earshot `whoosh_fast/reverse` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act1PreDropReverse` |
| `whoosh_soft.wav` | Earshot `whoosh/soft` (`leonxlnx.github.io/earshot-site`) | MIT / Public Domain | `Act1PainEnter`, `Act2Mp4Pan`, `Act2GifPan`, `Act4BWipeLight`, `Act5StudioEnter`, `Act6ResolveStart` |
