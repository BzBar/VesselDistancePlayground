#!/usr/bin/env python3
"""Regenerate assets/icon.ico and assets/icon.icns from frontend/public/favicon.svg. macOS only (qlmanage, sips, iconutil)."""

import struct
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SVG = ROOT / "frontend" / "public" / "favicon.svg"
OUT = ROOT / "assets"
ICO_SIZES = (16, 32, 48, 64, 128, 256)
ICNS_BASES = (16, 32, 128, 256, 512)  # each also as @2x


def sh(*args) -> None:
    subprocess.run([str(a) for a in args], check=True, capture_output=True)


def main() -> None:
    OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        sh("qlmanage", "-t", "-s", 1024, "-o", tmp, SVG)
        master = tmp / "master.png"
        (tmp / (SVG.name + ".png")).rename(master)

        def resized(size: int) -> Path:
            target = tmp / f"{size}.png"
            if not target.exists():
                sh("sips", "-z", size, size, master, "--out", target)
            return target

        pngs = [resized(s).read_bytes() for s in ICO_SIZES]
        header = struct.pack("<HHH", 0, 1, len(pngs))
        offset = 6 + 16 * len(pngs)
        entries = b""
        for size, data in zip(ICO_SIZES, pngs):
            entries += struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(data), offset)
            offset += len(data)
        (OUT / "icon.ico").write_bytes(header + entries + b"".join(pngs))

        iconset = tmp / "icon.iconset"
        iconset.mkdir()
        for base in ICNS_BASES:
            (iconset / f"icon_{base}x{base}.png").write_bytes(resized(base).read_bytes())
            (iconset / f"icon_{base}x{base}@2x.png").write_bytes(resized(base * 2).read_bytes())
        sh("iconutil", "-c", "icns", iconset, "-o", OUT / "icon.icns")


if __name__ == "__main__":
    main()
