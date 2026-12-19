"""Church Hub's mixing data, read through its tools (the change log, memory and pages live in the app's database):
the consoles, the change log, memory, pages, the console's and room's workspaces, and the multitrack recordings.
Where everything is on disk: the data_paths tool.

    from church_hub import data
    data.changes(limit=200, frame=True)          # the change log as a pandas DataFrame
    data.memory("device")                        # the chosen console's memory
    folder = data.new_history("vocal eq")        # a dated folder in the console's workspace for this analysis
    rec = data.recording()                       # the newest multitrack recording
    samples, rate = rec.track("Pastor").read((60, 90))

Reading never changes anything; to change the console or the data, call the tools (church_hub.connect()).
"""
from __future__ import annotations

import datetime
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from ._env import data_dir

__all__ = ["Recording", "Track", "path", "recordings", "recording", "from_source_file", "rooms", "room", "measurements", "devices",
           "device", "changes", "backups", "pages", "memory", "workspace", "new_history", "history", "data_dir"]


def path(*parts: str) -> Path:
    """A path in Church Hub's data folder: path("mixing", "workspaces")."""
    return data_dir().joinpath(*parts)


def _call(tool: str, what: str, mixing: Any = None, **args: Any) -> Any:
    """Calls a tool, or says plainly that Church Hub has no such data yet."""
    from . import ToolError, connect

    mx = mixing or connect()
    if tool not in mx.tools():
        raise ToolError(f"Church Hub has no {what} yet (no {tool} tool).")
    return mx.call(tool, {k: v for k, v in args.items() if v is not None})


# ---------- multitrack recordings ----------

@dataclass
class Track:
    index: int
    """The USB channel it came in on (1-based)."""
    channel: int
    """The console channel it plays back to / was recorded from."""
    name: str
    input: str
    file: Path
    link: dict | None = None
    recording: "Recording | None" = field(default=None, repr=False)
    tap: str | None = None
    """X Air: the tap its USB send took it at (AIN, IN, PREEQ, POSTEQ, PRE, POST); None on an X32 (the card carries
    the inputs) or an import."""

    def read(self, seconds: tuple[float, float] | None = None, dtype: str = "float32", mono: bool = True):
        """(samples, sample_rate) as numpy, optionally a (start, end) window in seconds. Needs soundfile."""
        import soundfile as sf

        info = sf.info(str(self.file))
        start, stop = (0, None) if seconds is None else (int(seconds[0] * info.samplerate), int(seconds[1] * info.samplerate))
        samples, rate = sf.read(str(self.file), start=start, stop=stop, dtype=dtype, always_2d=False)
        if mono and getattr(samples, "ndim", 1) > 1:
            samples = samples.mean(axis=1)
        return samples, rate

    def info(self):
        import soundfile as sf

        return sf.info(str(self.file))


@dataclass
class Recording:
    id: str
    name: str
    dir: Path
    manifest: dict = field(repr=False)
    """What recording_files returned: tracks with their files, sample rate, length."""

    @property
    def sample_rate(self) -> int:
        return self.manifest.get("sampleRate", 0)

    @property
    def duration_s(self) -> float:
        return self.manifest.get("durationMs", 0) / 1000

    @property
    def tracks(self) -> list[Track]:
        return [Track(t["index"], t.get("channel", 0), t.get("name", ""), t.get("input", ""), Path(t["file"]), t.get("link"), self,
                      t.get("tap"))
                for t in self.manifest.get("tracks", [])]

    @property
    def mixer_type(self) -> str | None:
        """x32 or xair: the console it was recorded on; None for an import."""
        return self.manifest.get("mixerType")

    def track(self, which: str | int) -> Track:
        """By name (case-insensitive), else channel number, else USB index."""
        tracks = self.tracks
        if isinstance(which, str):
            found = [t for t in tracks if t.name.lower() == which.lower()] or [t for t in tracks if which.lower() in t.name.lower()]
        else:
            found = [t for t in tracks if t.channel == which] or [t for t in tracks if t.index == which]
        if not found:
            raise KeyError(f"No track {which!r} in {self.name}: {', '.join(t.name for t in tracks)}")
        return found[0]

    @property
    def status(self) -> str:
        """recording, importing, done or interrupted."""
        return self.manifest.get("status", "done")

    @property
    def notes(self) -> list[dict]:
        """Its notes: text, track (None: all), atMs (None: the whole take), by (user, agent or auto: a pause)."""
        return self.manifest.get("notes", [])

    def files(self) -> list[Path]:
        return sorted(p for p in self.dir.rglob("*") if p.is_file())

    def mixer_start(self, mixing: Any = None) -> tuple[list[str], str] | None:
        """The console's scene when it started (its .scn lines) and its family ("x32" or "xair"), from the mixer
        timeline (recording_mixer_state); None when there is none (an import, a capture of the USB sends, or the
        console couldn't be read)."""
        if self.manifest.get("capture"):
            return None
        if not _call("recording_mixer_timeline", "mixer timelines", mixing, recordingId=self.id, format="data").get("captured"):
            return None
        state = _call("recording_mixer_state", "mixer timelines", mixing, recordingId=self.id, at="start", scene=True)
        return state["scene"], state["family"]

    def mixer_changes(self, mixing: Any = None) -> list[dict]:
        """Every console change while it ran (recording_mixer_timeline): t (ms into the audio), address, name, old,
        new, newDisplay, source (console = the desk or an editor app; operator, automation, undo or ai = Church Hub)."""
        return _call("recording_mixer_timeline", "mixer timelines", mixing, recordingId=self.id, format="data").get("changes", [])

    def analyze(self, mixing: Any = None, **args: Any) -> dict:
        """Church Hub's own analysis (recording_analyze): levels, clipping, tone and sections per track, and the
        console's changes over the range. Arguments as the tool's: fromMs, toMs, tracks, points."""
        return _call("recording_analyze", "recording analysis", mixing, recordingId=self.id, **args)


def recordings(mixing: Any = None) -> list[dict]:
    """Every multitrack recording, newest first (recording_list)."""
    listed = _call("recording_list", "multitrack recordings", mixing)
    return listed.get("recordings", []) if isinstance(listed, dict) else listed


def recording(recording_id: str = "latest", mixing: Any = None) -> Recording:
    """One recording by id (or "latest"), with its tracks' files (recording_files)."""
    if recording_id == "latest":
        found = recordings(mixing)
        if not found:
            raise KeyError("No recordings yet")
        recording_id = found[0]["id"]
    files = _call("recording_files", "multitrack recordings", mixing, recordingId=recording_id)
    return Recording(files["id"], files.get("name", files["id"]), Path(files["dir"]), files)


def from_source_file(file: str | Path) -> Recording:
    """A capture (audio_capture) as a recording, from the file the mix_check tool writes in its folder."""
    import json

    manifest = json.loads(Path(file).read_text())
    return Recording(manifest["id"], manifest.get("name", manifest["id"]), Path(manifest["dir"]), manifest)


# ---------- rooms and consoles ----------

def rooms(mixing: Any = None) -> list[dict]:
    """Every room (room_list)."""
    return _call("room_list", "rooms", mixing)


def room(room_id: str, mixing: Any = None) -> dict:
    """One room (room_get)."""
    return _call("room_get", "rooms", mixing, roomId=room_id)


def measurements(room_id: str | None = None, mixing: Any = None) -> list[dict]:
    """A room's measurement sessions."""
    from . import ToolError

    raise ToolError("Church Hub has no room measurements yet.")


def devices(mixing: Any = None) -> list[dict]:
    """The consoles this computer knows, the chosen one marked active (osc_list_devices)."""
    return _call("osc_list_devices", "consoles", mixing)["consoles"]


def device(device_id: str | None = None, mixing: Any = None) -> dict:
    """One console (default: the chosen one)."""
    for d in devices(mixing):
        if (d.get("id") == device_id) if device_id else d.get("active"):
            return d
    raise KeyError(f"No console {device_id!r}" if device_id else "No console chosen")


# ---------- workspaces: each console's and room's folder for what outlasts a session ----------

def workspace(kind: str = "mixer", id: str | None = None, mixing: Any = None) -> Path:
    """The workspace folder of the console (kind "mixer"; a console id, default the chosen one) or a room (kind
    "room", its id): keep results, plots, scripts and exports there, dated under history/ (workspace_get)."""
    if kind not in ("mixer", "room"):
        raise ValueError('kind is "mixer" or "room"')
    key = "deviceId" if kind == "mixer" else "roomId"
    found = _call("workspace_get", "workspaces", mixing, kind=kind, limit=1, **{key: id})
    return Path(found[kind]["dir"])


def new_history(topic: str, kind: str = "mixer", id: str | None = None, mixing: Any = None) -> Path:
    """A new dated folder for one analysis: history/2026-10-23 1530 vocal-eq/. Save its results, plots and script there."""
    slug = re.sub(r"[^a-z0-9]+", "-", topic.lower()).strip("-")[:48] or "notes"
    base = workspace(kind, id, mixing) / "history" / f"{datetime.datetime.now():%Y-%m-%d %H%M} {slug}"
    folder, n = base, 2
    while folder.exists():
        folder, n = base.with_name(f"{base.name}-{n}"), n + 1
    folder.mkdir(parents=True)
    return folder


def history(kind: str = "mixer", id: str | None = None, topic: str | None = None, mixing: Any = None) -> list[Path]:
    """The workspace's history folders, newest first; topic: only those whose name contains it."""
    root = workspace(kind, id, mixing) / "history"
    found = [p for p in root.iterdir() if p.is_dir() and (not topic or topic.lower() in p.name.lower())]
    return sorted(found, key=lambda p: p.name, reverse=True)


# ---------- the change log, backups, pages, memory ----------

def changes(device_id: str | None = None, since: str | None = None, until: str | None = None, limit: int | None = None,
            frame: bool = False, mixing: Any = None, **filters: Any):
    """Logged console changes, oldest first (osc_list_changes): since/until ISO times; other filters as the tool takes
    them (agent, source, strip). frame=True gives a pandas DataFrame."""
    listed = _call("osc_list_changes", "change log", mixing, deviceId=device_id, since=since, limit=limit, **filters)
    rows = listed.get("changes", []) if isinstance(listed, dict) else listed
    if until:
        rows = [c for c in rows if str(c.get("ts") or c.get("at") or "") <= until]
    rows = sorted(rows, key=lambda c: str(c.get("ts") or c.get("at") or ""))
    if frame:
        import pandas as pd

        return pd.DataFrame(rows)
    return rows


def backups(device_id: str | None = None, mixing: Any = None) -> list[dict]:
    """Console backups, newest first (osc_backup_list)."""
    return _call("osc_backup_list", "console backups", mixing, deviceId=device_id)


def pages(limit: int | None = None, mixing: Any = None) -> list[dict]:
    """Pages agents showed, newest first (page_list)."""
    return _call("page_list", "pages", mixing, limit=limit)


def memory(kind: str = "agent", target: str | None = None, mixing: Any = None) -> Any:
    """A memory: kind "agent", "device" (target: a console id, default the chosen one) or "room" (target: a room id)."""
    tools = {"agent": ("agent_memory_get", {}), "device": ("device_memory_get", {"deviceId": target}),
             "room": ("room_memory_get", {"roomId": target})}
    if kind not in tools:
        raise ValueError('kind is "agent", "device" or "room"')
    tool, args = tools[kind]
    return _call(tool, f"{kind} memory", mixing, **args)
