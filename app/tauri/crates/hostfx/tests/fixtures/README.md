# Test audio

`speech-librispeech-2277.wav`: the first 4.5 s of LibriSpeech dev-clean utterance 2277-149896-0032 (Sister Carrie,
read by zinniz), resampled from 16 kHz to 48 kHz, peak-normalised to -6 dBFS, 16-bit mono. LibriSpeech (c) 2014
Vassil Panayotov, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The voice isolator's tests
(`src/fx/voice_isolator/tests.rs`) add noise to it and check what comes out.
