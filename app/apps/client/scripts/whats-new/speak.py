# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = ["kokoro-onnx==0.4.9", "piper-tts==1.3.0", "soundfile==0.13.1"]
# ///
"""Says the lines of a "What's new" video: uv run speak.py <lines.json> <voices dir>

lines.json is a list of {language, text, file}. English is Kokoro-82M's
af_heart (Apache-2.0), Romanian Piper's ro_RO-mihai-medium (CC0).
"""

import json
import sys
import urllib.request
import wave
from pathlib import Path

KOKORO = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0"
PIPER = "https://huggingface.co/rhasspy/piper-voices/resolve/main/ro/ro_RO/mihai/medium"

# Names and English words the Romanian voice reads as if they were Romanian: spelled as they sound.
ROMANIAN_SPELLING = {"Church Hub": "Cerci Hab", "slide": "slaid"}

lines = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
voices = Path(sys.argv[2])
voices.mkdir(parents=True, exist_ok=True)


def voice_file(base: str, name: str) -> str:
    file = voices / name
    if not file.exists():
        part = file.with_suffix(".part")
        urllib.request.urlretrieve(f"{base}/{name}", part)
        part.rename(file)
    return str(file)


def say_english(english: list) -> None:
    import soundfile
    from kokoro_onnx import Kokoro

    kokoro = Kokoro(
        voice_file(KOKORO, "kokoro-v1.0.onnx"), voice_file(KOKORO, "voices-v1.0.bin")
    )
    for line in english:
        samples, rate = kokoro.create(line["text"], voice="af_heart", lang="en-us")
        soundfile.write(line["file"], samples, rate, subtype="PCM_16")


def say_romanian(romanian: list) -> None:
    from piper import PiperVoice

    voice_file(PIPER, "ro_RO-mihai-medium.onnx.json")
    piper = PiperVoice.load(voice_file(PIPER, "ro_RO-mihai-medium.onnx"))
    for line in romanian:
        text = line["text"]
        for name, spelling in ROMANIAN_SPELLING.items():
            text = text.replace(name, spelling)
        with wave.open(line["file"], "wb") as wav:
            piper.synthesize_wav(text, wav)


for language, say in {"en": say_english, "ro": say_romanian}.items():
    spoken = [line for line in lines if line["language"] == language]
    if spoken:
        say(spoken)
