"""User data folder and config.json."""

import json
import os
import sys
from dataclasses import asdict, dataclass, fields
from pathlib import Path

APP_DIR_NAME = "VesselDistancePlayground"


def user_data_dir() -> Path:
    """Folder for the database and config. VDP_DATA_DIR overrides it."""
    override = os.environ.get("VDP_DATA_DIR")
    if override:
        return Path(override)
    if sys.platform == "win32":
        base = Path(os.environ.get("APPDATA") or Path.home() / "AppData" / "Roaming")
    elif sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    else:
        base = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share")
    return base / APP_DIR_NAME


@dataclass(frozen=True)
class Config:
    # A guard against accidental edits, not a security boundary.
    admin_passphrase: str = "changeme"
    deviation_warn_pct: float = 10.0
    deviation_alert_pct: float = 25.0


def load_config(data_dir: Path) -> Config:
    """Read config.json, writing the defaults on first run. Never overwrites a file."""
    data_dir.mkdir(parents=True, exist_ok=True)
    path = data_dir / "config.json"
    if not path.exists():
        path.write_text(json.dumps(asdict(Config()), indent=2) + "\n", encoding="utf-8")
        return Config()
    try:
        # utf-8-sig: Windows Notepad may save a BOM.
        raw = json.loads(path.read_text(encoding="utf-8-sig"))
    except ValueError as error:
        raise ValueError(f"Cannot read config file {path}: {error}") from error
    if not isinstance(raw, dict):
        raise ValueError(f"Cannot read config file {path}: expected a JSON object")
    known = {field.name for field in fields(Config)}
    return Config(**{key: value for key, value in raw.items() if key in known})
