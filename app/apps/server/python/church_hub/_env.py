"""Where Church Hub's data is: the same rules as the server (apps/server/src/utils/paths.ts)."""
from __future__ import annotations

import os
import sys
from pathlib import Path


def data_dir() -> Path:
    """Church Hub's data folder: $CHURCH_HUB_DATA_DIR, else the one this env was installed in (python_env makes it in
    <data>/mixing/python/venv), else the desktop app's default."""
    given = os.environ.get("CHURCH_HUB_DATA_DIR")
    if given:
        return Path(given)
    venv = Path(sys.prefix)
    if venv.name == "venv" and venv.parent.name == "python" and venv.parent.parent.name == "mixing":
        return venv.parents[2]
    home = Path.home()
    if sys.platform == "win32":
        return Path(os.environ.get("APPDATA") or home / "AppData" / "Roaming") / "church-hub"
    if sys.platform == "darwin":
        return home / "Library" / "Application Support" / "church-hub"
    return home / ".config" / "church-hub"
