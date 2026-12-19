"""Church Hub's mixing from Python, the agent's playground: every tool of Church Hub's MCP server as a method, its data
through those tools (church_hub.data: the change log, memory, pages, workspaces) and common measurements
(church_hub.audio: levels, LUFS, spectra, delay and polarity).

    import church_hub
    mx = church_hub.connect()                 # Church Hub's MCP server, started over stdio
    meters = mx.osc_get_meters()               # JSON results come back parsed
    mx.help("osc_get_meters")                  # a tool's description and arguments
    church_hub.show("Loudness", jsx=..., data={...})   # a page in Church Hub (page_show)
    church_hub.data.changes(limit=50)          # the change log, through osc_list_changes

The tool list comes from the server, so every tool it has is here. Standard library only: works with any
Python 3.9+; the one python_env reports has numpy, scipy, librosa and the rest installed with it.
"""
from __future__ import annotations

import base64
import collections
import io
import json
import os
import subprocess
import threading
from pathlib import Path
from typing import Any

from ._env import data_dir

__all__ = ["LivePage", "Mixing", "ToolError", "ToolResult", "audio", "connect", "data", "data_dir", "live", "serve",
           "show", "show_figure"]

PROTOCOL_VERSION = "2024-11-05"
DEFAULT_TIMEOUT = 15 * 60


class ToolError(RuntimeError):
    """A tool refused or failed: its message says why."""


class ToolResult(dict):
    """A result with images: `value` (the text, parsed when JSON) and `images` (PNG/JPEG bytes)."""

    @property
    def value(self) -> Any:
        return self.get("value")

    @property
    def images(self) -> list[bytes]:
        return self.get("images", [])


def _server_command() -> tuple[list[str], dict[str, str]]:
    """$CHURCH_HUB_MCP_COMMAND (a JSON list), else what the Church Hub server wrote at its last start to
    <data>/mixing/python/server.json (while its program still exists): the stdio bridge and the
    environment that points it at the running app with its agent token."""
    given = os.environ.get("CHURCH_HUB_MCP_COMMAND")
    if given:
        return list(json.loads(given)), {}
    file = data_dir() / "mixing" / "python" / "server.json"
    try:
        saved = json.loads(file.read_text(encoding="utf-8"))
        command = list(saved["command"])
        env = {str(k): str(v) for k, v in saved.get("env", {}).items()}
    except (FileNotFoundError, ValueError, KeyError) as error:
        raise ToolError(f"No Church Hub server found ({file}: {error}): start Church Hub once.") from None
    # A moved checkout or an uninstalled app: not a server any more.
    missing = [part for part in command if os.path.isabs(part) and not Path(part).exists()]
    if missing:
        raise ToolError(f"Church Hub's server is not at {missing[0]} any more: start Church Hub once.")
    return command, env


def _session_token() -> dict[str, str]:
    """A Church Hub session's own token (chs_), when the script runs in one: its calls stay that session's, so a Mix
    review's script is refused mixer writes as its agent is. Elsewhere, server.json's agent token."""
    token = os.environ.get("CHURCH_HUB_AGENT_TOKEN", "")
    return {"CHURCH_HUB_AGENT_TOKEN": token} if token.startswith("chs_") else {}


class Mixing:
    """A connection to Church Hub's MCP server of its own (started over stdio, as a coding agent starts it)."""

    def __init__(self, command: list[str] | None = None, env: dict[str, str] | None = None, timeout: float = DEFAULT_TIMEOUT):
        self.timeout = timeout
        saved_command, saved_env = _server_command() if command is None else (command, {})
        child_env = {**os.environ, **saved_env, **_session_token(), **(env or {})}
        self._process = subprocess.Popen(
            saved_command,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            env=child_env,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        self._next_id = 1
        self._lock = threading.Lock()
        self._write_lock = threading.Lock()
        self._waiting: dict[int, tuple[threading.Event, list]] = {}
        self._stderr: collections.deque[str] = collections.deque(maxlen=40)
        threading.Thread(target=self._read_stdout, daemon=True).start()
        threading.Thread(target=self._read_stderr, daemon=True).start()
        info = self._request("initialize", {
            "protocolVersion": PROTOCOL_VERSION,
            "capabilities": {},
            "clientInfo": {"name": "Python script", "version": "1"},
        }, timeout=120)
        self.server_info = info.get("serverInfo", {})
        self.instructions = info.get("instructions", "")
        self._notify("notifications/initialized")
        self._tools = {tool["name"]: tool for tool in self._list_tools()}

    # ---------- the tools ----------

    def tools(self) -> list[str]:
        """Every tool's name."""
        return sorted(self._tools)

    def help(self, name: str) -> None:
        """Prints a tool's description and arguments."""
        print(self._describe(self._tool(name)))

    def schema(self, name: str) -> dict:
        """A tool's JSON schema for its arguments."""
        return self._tool(name).get("inputSchema", {})

    def call(self, name: str, arguments: dict | None = None, /, timeout: float | None = None, **kwargs: Any) -> Any:
        """Calls a tool. Text that is JSON comes back parsed; with images, a ToolResult. Raises ToolError."""
        self._tool(name)
        args = {**(arguments or {}), **kwargs}
        result = self._request("tools/call", {"name": name, "arguments": args}, timeout=timeout or self.timeout)
        return _parse_result(name, result)

    def __getattr__(self, name: str):
        if name.startswith("_") or name not in self.__dict__.get("_tools", {}):
            raise AttributeError(f"{type(self).__name__} has no tool or attribute {name!r}: see .tools()")
        tool = self._tools[name]

        def call_tool(arguments: dict | None = None, /, timeout: float | None = None, **kwargs: Any) -> Any:
            return self.call(name, arguments, timeout=timeout, **kwargs)

        call_tool.__name__ = name
        call_tool.__doc__ = self._describe(tool)
        return call_tool

    def __dir__(self):
        return [*super().__dir__(), *self._tools]

    def close(self) -> None:
        """Stops the server: closing its stdin is how it stops cleanly."""
        if self._process.poll() is None:
            try:
                self._process.stdin.close()
                self._process.wait(timeout=20)
            except (OSError, subprocess.TimeoutExpired):
                self._process.kill()

    def __enter__(self) -> "Mixing":
        return self

    def __exit__(self, *exc) -> None:
        self.close()

    def __del__(self):
        try:
            self.close()
        except Exception:
            pass

    # ---------- JSON-RPC over stdio ----------

    def _tool(self, name: str) -> dict:
        tool = self._tools.get(name)
        if tool is None:
            close = [t for t in self._tools if name.split("_")[0] in t][:8]
            raise ToolError(f"No tool {name!r}" + (f"; similar: {', '.join(close)}" if close else ""))
        return tool

    @staticmethod
    def _describe(tool: dict) -> str:
        schema = tool.get("inputSchema", {})
        required = set(schema.get("required", []))
        lines = [tool["name"], "", tool.get("description", "")]
        props = schema.get("properties", {})
        if props:
            lines += ["", "Arguments:"]
            for key, prop in props.items():
                kind = prop.get("type") or ("enum" if "enum" in prop else "any")
                if "enum" in prop:
                    kind += " " + "|".join(map(str, prop["enum"]))
                lines.append(f"  {key}{'' if key in required else '?'} ({kind}): {prop.get('description', '')}")
        return "\n".join(lines)

    def _list_tools(self) -> list[dict]:
        tools, cursor = [], None
        while True:
            page = self._request("tools/list", {"cursor": cursor} if cursor else {}, timeout=60)
            tools += page.get("tools", [])
            cursor = page.get("nextCursor")
            if not cursor:
                return tools

    def _send(self, message: dict) -> None:
        data = (json.dumps(message) + "\n").encode("utf-8")
        try:
            with self._write_lock:
                self._process.stdin.write(data)
                self._process.stdin.flush()
        except OSError:
            raise ToolError(self._exited()) from None

    def _notify(self, method: str, params: dict | None = None) -> None:
        self._send({"jsonrpc": "2.0", "method": method, **({"params": params} if params else {})})

    def _request(self, method: str, params: dict, timeout: float) -> dict:
        with self._lock:
            request_id = self._next_id
            self._next_id += 1
            done = threading.Event()
            self._waiting[request_id] = (done, [])
        self._send({"jsonrpc": "2.0", "id": request_id, "method": method, "params": params})
        if not done.wait(timeout):
            self._waiting.pop(request_id, None)
            raise ToolError(f"{method} took more than {timeout:.0f} s")
        _, box = self._waiting.pop(request_id)
        if not box:
            raise ToolError(self._exited())
        message = box[0]
        if "error" in message:
            raise ToolError(message["error"].get("message", str(message["error"])))
        return message.get("result", {})

    def _read_stdout(self) -> None:
        for line in self._process.stdout:
            try:
                message = json.loads(line)
            except ValueError:
                continue
            if "method" in message:
                # The server asking us something (ping, roots): answer, so it doesn't wait.
                if "id" in message:
                    reply = {"result": {}} if message["method"] == "ping" else {"error": {"code": -32601, "message": "Not supported"}}
                    self._send({"jsonrpc": "2.0", "id": message["id"], **reply})
                continue
            waiting = self._waiting.get(message.get("id"))
            if waiting:
                waiting[1].append(message)
                waiting[0].set()
        # The server exited: wake everyone still waiting.
        for done, _ in list(self._waiting.values()):
            done.set()

    def _read_stderr(self) -> None:
        for line in self._process.stderr:
            self._stderr.append(line.decode("utf-8", "replace").rstrip())

    def _exited(self) -> str:
        code = self._process.poll()
        tail = "\n".join(self._stderr)
        return f"Church Hub's MCP server stopped (exit {code})" + (f":\n{tail}" if tail else "")


def _parse_result(name: str, result: dict) -> Any:
    texts = [c.get("text", "") for c in result.get("content", []) if c.get("type") == "text"]
    images = [base64.b64decode(c["data"]) for c in result.get("content", []) if c.get("type") == "image"]
    if result.get("isError"):
        raise ToolError(f"{name}: " + "\n".join(texts))
    values = []
    for text in texts:
        try:
            values.append(json.loads(text))
        except ValueError:
            values.append(text)
    value = values[0] if len(values) == 1 else (values or None)
    if images:
        return ToolResult(value=value, images=images)
    return value


_shared: Mixing | None = None


def connect(**kwargs: Any) -> Mixing:
    """The connection this script shares (started on first use); with arguments, a new one."""
    global _shared
    if kwargs:
        return Mixing(**kwargs)
    if _shared is None or _shared._process.poll() is not None:
        _shared = Mixing()
    return _shared


def show(title: str, html: str | None = None, *, jsx: str | None = None, data: Any = None, id: str | None = None,
         open: str | None = None, kit: bool | None = None, keep: str | None = None, mixing: Mixing | None = None) -> dict:
    """A page in Church Hub (page_show): jsx (a React component) or html, with data as JSON; id updates that page.
    keep="mixer"/"room" also files a copy in that workspace's history."""
    args: dict[str, Any] = {"title": title}
    for key, value in (("jsx", jsx), ("html", html), ("id", id), ("open", open), ("kit", kit), ("keep", keep)):
        if value is not None:
            args[key] = value
    if data is not None:
        args["data"] = json.loads(json.dumps(data, default=_jsonable))
    return (mixing or connect()).call("page_show", args)


def show_figure(figure: Any, title: str, *, id: str | None = None, open: str | None = None, keep: str | None = None,
                mixing: Mixing | None = None) -> dict:
    """A plotly figure (interactive, plotly inlined: pages have no network) or a matplotlib figure (as a PNG) as a page."""
    if hasattr(figure, "to_html"):
        html = figure.to_html(full_html=True, include_plotlyjs=True)
        html = html.replace("<head>", f"<head><meta charset=\"utf-8\"><title>{_escape(title)}</title>", 1)
        return show(title, html, id=id, open=open, kit=False, keep=keep, mixing=mixing)
    if hasattr(figure, "savefig"):
        buffer = io.BytesIO()
        figure.savefig(buffer, format="png", dpi=144, bbox_inches="tight")
        png = base64.b64encode(buffer.getvalue()).decode("ascii")
        html = (f'<main class="p-4"><h1 class="mb-3 text-lg font-semibold">{_escape(title)}</h1>'
                f'<img class="max-w-full rounded-lg bg-white" alt="{_escape(title)}" src="data:image/png;base64,{png}"></main>')
        return show(title, html, id=id, open=open, keep=keep, mixing=mixing)
    raise TypeError("show_figure takes a plotly or matplotlib figure")


def _escape(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def _jsonable(value: Any) -> Any:
    """numpy arrays and scalars, pandas frames: what scripts usually pass as data."""
    if hasattr(value, "tolist"):
        return value.tolist()
    if hasattr(value, "to_dict"):
        return value.to_dict(orient="records") if hasattr(value, "columns") else value.to_dict()
    if isinstance(value, (set, tuple)):
        return list(value)
    if isinstance(value, Path):
        return str(value)
    raise TypeError(f"{type(value).__name__} is not JSON")


from . import audio, data, live  # noqa: E402  (imported last: live uses connect and _jsonable from here)
from .live import LivePage, serve  # noqa: E402
