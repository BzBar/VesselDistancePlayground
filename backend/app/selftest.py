"""Check that a packaged build carries everything it needs: python -m app --self-test."""

import tempfile
import urllib.request
from pathlib import Path

import shapely
from pyproj import CRS, Transformer

from .desktop import serving
from .geo import distance_nm
from .main import create_app


def run(host: str, port: int) -> None:
    """Raise if anything is missing."""
    with tempfile.TemporaryDirectory() as folder:
        with serving(create_app(Path(folder)), host, port) as url:
            page = urllib.request.urlopen(url + "/", timeout=10).read().decode()
            assert "Vessel Distance Playground" in page, "frontend files are missing"
            asset = page.split('src="', 1)[1].split('"', 1)[0]
            assert urllib.request.urlopen(url + asset, timeout=10).status == 200, "frontend script is missing"
            assert b'"ok"' in urllib.request.urlopen(url + "/api/health", timeout=10).read()
    # Reading a CRS by code needs the PROJ database.
    x, _ = Transformer.from_crs(CRS.from_epsg(32647), 4326, always_xy=True).transform(500000, 800000)
    assert 98.9 < x < 99.1, "reprojection is wrong"
    assert 59 < distance_nm(7, 100, 8, 100) < 61, "geodesic distance is wrong"
    assert shapely.box(0, 0, 1, 1).intersects(shapely.Point(1, 1))
