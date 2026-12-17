"""Live pages: a page this script keeps up to date while it runs. Church Hub pages have no network (their CSP allows
none), so the script feeds the page: each push sends the page its data again (page_show with the same id), and the
app can stream the console's own live data into it (page_live_start with sources, e.g. meters).

    import church_hub, time
    mx = church_hub.connect()
    page = church_hub.serve("Live levels", jsx_file="levels.jsx", data={"threshold": -20})
    while True:
        page.push("levels", mx.osc_get_levels())    # in the page: data.levels (and data.threshold)
        time.sleep(0.5)

Pushes are sent at most every `interval` seconds (the latest value of each name wins). The page's data is the data
given to serve, a dict, with each pushed name set in it.

Hot reload: an edit to jsx_file, html_file or anything in `watch` shows the page again; an edit to this script restarts
it, keeping the same page. The script reruns from the top then: keep moves on the console out of the top level.
"""
from __future__ import annotations

import atexit
import json
import os
import sys
import threading
import time
from pathlib import Path
from typing import Any, Callable

__all__ = ["LivePage", "serve"]

# Restarts (hot reload of the script) keep each page's id: {title: id}.
_RESTART_ENV = "CHURCH_HUB_LIVE_PAGES"

_NO_NETWORK = ("Church Hub pages have no network, so a page can't call back into this script ({}); "
               "push data to it instead, and let the person act in Church Hub.")


def _restart_state() -> dict:
    try:
        return json.loads(os.environ.get(_RESTART_ENV, "{}"))
    except ValueError:
        return {}


class LivePage:
    """A page this script keeps up to date (see serve): `id` names it in page_list and page_show."""

    def __init__(self, title: str, *, jsx: str | None, html: str | None, jsx_file: str | Path | None,
                 html_file: str | Path | None, data: Any, sources: list[str] | None, watch: list, restart: bool,
                 interval: float, id: str | None, open: str | None, kit: bool | None, mixing: Any):
        from . import connect

        if sum(x is not None for x in (jsx, html, jsx_file, html_file)) != 1:
            raise ValueError("serve takes one of jsx, html, jsx_file or html_file")
        if data is not None and not isinstance(data, dict):
            raise ValueError("A live page's data is a dict: pushed names are set in it")
        self.title = title
        self._jsx, self._html = jsx, html
        self._jsx_file = Path(jsx_file) if jsx_file else None
        self._html_file = Path(html_file) if html_file else None
        self._data: dict = dict(data or {})
        self._watch = [Path(w) for w in watch]
        self._restart = restart
        self._interval = interval
        self._kit = kit
        self._mixing = mixing or connect()
        self._lock = threading.Lock()
        self._dirty = threading.Event()
        self._stopping = False
        self._restarting = False

        again = _restart_state().get(title)
        meta = self._show(id=id or again, open=None if again else open)
        self.id: str = meta["id"]
        self.meta: dict = meta
        self.sources = list(sources or [])
        if self.sources:
            self._mixing.call("page_live_start", {"id": self.id, "sources": self.sources})
        atexit.register(self._at_exit)
        threading.Thread(target=self._send_loop, name="church-hub-live-send", daemon=True).start()
        threading.Thread(target=self._watch_loop, name="church-hub-live-watch", daemon=True).start()

    # ---------- what the script calls ----------

    def push(self, name: str, value: Any) -> None:
        """Sets data[name] = value (JSON) in the page; sent within `interval` seconds."""
        from . import _jsonable

        with self._lock:
            self._data[name] = json.loads(json.dumps(value, default=_jsonable))
        self._dirty.set()

    def reload(self) -> None:
        """Shows the page again now, its source read again."""
        self._show(id=self.id)

    def wait(self) -> None:
        """Keeps the page live until the script is stopped (Ctrl+C)."""
        try:
            while not self._stopping:
                time.sleep(0.5)
        except KeyboardInterrupt:
            self.stop()

    def stop(self) -> None:
        """Stops feeding the page; it keeps its last data."""
        if self._stopping:
            return
        self._stopping = True
        self._dirty.set()
        if self.sources and "page_live_stop" in self._mixing.tools():
            self._mixing.call("page_live_stop", {"id": self.id}, timeout=10)

    def __repr__(self) -> str:
        return f"<LivePage {self.title!r} {self.id}>"

    # ---------- sending ----------

    def _show(self, id: str | None, open: str | None = None) -> dict:
        args: dict[str, Any] = {"title": self.title}
        if self._jsx is not None or self._jsx_file:
            args["jsx"] = self._jsx if self._jsx is not None else self._jsx_file.read_text(encoding="utf-8")
        else:
            args["html"] = self._html if self._html is not None else self._html_file.read_text(encoding="utf-8")
        with self._lock:
            args["data"] = dict(self._data)
        for key, value in (("id", id), ("open", open), ("kit", self._kit)):
            if value is not None:
                args[key] = value
        return self._mixing.call("page_show", args)

    def _send_loop(self) -> None:
        while not self._stopping:
            self._dirty.wait()
            if self._stopping:
                return
            self._dirty.clear()
            try:
                self._show(id=self.id)
            except Exception as error:  # the script goes on; the next push tries again
                print(f"[{self.title}] page update failed: {error}", file=sys.stderr, flush=True)
            time.sleep(self._interval)

    # ---------- hot reload ----------

    def _watched(self) -> tuple[list[Path], list[Path]]:
        """(page files: shown again on change, scripts: restart on change)."""
        pages = [p for p in (self._jsx_file, self._html_file) if p] + [w for w in self._watch if w.suffix != ".py"]
        scripts = [w for w in self._watch if w.suffix == ".py"]
        main = Path(sys.argv[0]) if sys.argv and sys.argv[0] else None
        if self._restart and main and main.is_file():
            scripts.append(main)
        return pages, scripts

    @staticmethod
    def _stamp(paths: list[Path]) -> dict[Path, float]:
        stamps = {}
        for p in paths:
            for f in (p.rglob("*") if p.is_dir() else [p]):
                try:
                    stamps[f] = f.stat().st_mtime
                except OSError:
                    stamps[f] = 0.0
        return stamps

    def _watch_loop(self) -> None:
        pages, scripts = self._watched()
        seen_pages, seen_scripts = self._stamp(pages), self._stamp(scripts)
        while not self._stopping:
            time.sleep(0.5)
            now_pages, now_scripts = self._stamp(pages), self._stamp(scripts)
            if now_scripts != seen_scripts:
                return self._restart_script()
            if now_pages != seen_pages:
                seen_pages = now_pages
                self._dirty.set()

    def _restart_script(self) -> None:
        """Runs this script again in place, keeping the page."""
        self._restarting = self._stopping = True
        state = _restart_state()
        state[self.title] = self.id
        os.environ[_RESTART_ENV] = json.dumps(state)
        self._mixing.close()
        sys.stdout.flush()
        sys.stderr.flush()
        if sys.platform == "win32":
            # Windows has no exec: os.execv starts a new process anyway, and doesn't quote arguments with spaces.
            import subprocess

            subprocess.Popen([sys.executable, *sys.argv], env=os.environ)
            os._exit(0)
        os.execv(sys.executable, [sys.executable, *sys.argv])

    def _at_exit(self) -> None:
        if not self._restarting:
            self.stop()


def serve(title: str, *, jsx: str | None = None, html: str | None = None, jsx_file: str | Path | None = None,
          html_file: str | Path | None = None, data: Any = None, sources: list[str] | None = None,
          api: dict[str, Callable] | None = None, app: Callable | None = None, files: str | Path | None = None,
          watch: list | tuple = (), restart: bool = True, interval: float = 0.25, id: str | None = None,
          open: str | None = None, kit: bool | None = None, mixing: Any = None) -> LivePage:
    """Shows a page and keeps it live while this script runs, with hot reload.

    One of: jsx / html (a string), jsx_file / html_file (a file: edits show it again). data: a dict, the page's data
    prop; push(name, value) sets data[name]. sources: the console's live data the app streams into the page
    (page_live_start). watch: more files or folders to reload on (.py ones restart the script); restart: restart when
    this script is edited (default True); interval: the least time between two updates (default 0.25 s).
    api, app and files are not available: Church Hub pages have no network. Returns the LivePage: push(name, value),
    reload(), wait(), stop().
    """
    for name, given in (("api", api), ("app", app), ("files", files)):
        if given is not None:
            raise ValueError(_NO_NETWORK.format(name))
    return LivePage(title, jsx=jsx, html=html, jsx_file=jsx_file, html_file=html_file, data=data, sources=sources,
                    watch=list(watch), restart=restart, interval=interval, id=id, open=open, kit=kit, mixing=mixing)
