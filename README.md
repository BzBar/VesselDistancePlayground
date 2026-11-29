# Vessel Distance Playground

Local-first app for analysing vessel GPS/AIS tracks: import telemetry, manage location polygons, calculate actual and segmental distances, and replay voyages. Work is tracked in `PROGRESS.md` and `tickets/`.

## Quick start
Install first:
- Git (or use GitHub "Code" > "Download ZIP")
- Python 3.10 or newer
- Node.js 20.19+ or 22.12+

```
git clone https://github.com/BzBar/VesselDistancePlayground.git
cd VesselDistancePlayground
python run.py          # macOS: python3 run.py
```
The first run creates `.venv`, installs packages (needs internet), builds the frontend, starts a local server and opens the browser at http://127.0.0.1:8765. Press Ctrl+C to stop.

Options: `--no-browser`, `--port 9000` (default 8765; another free port is used if it is taken).

To try it with the sample data:
1. Open **Admin** (passphrase `changeme`) and import the four `data_mockup/locations.*` files together.
2. Go back to **Map**, import a `data_mockup/*.csv` file, then press **Calculate Distances**.

Tested on macOS only. If it fails on Windows, please report the error message.

## Test
```
python run.py test
```

## Sample data
`data_mockup/` holds the location shapefile and vessel CSV files: `MV_NauticalStar` (with deliberate bad rows), `MV_SeaSwift` (several Port-Port trips), `MV_CrewRunner` (several LQ-LQ trips) and `MV_GulfTrader` (two months, one trip across the month end). Expected results are in `tickets/00-mockup-expected.md`.

## Frontend development
Run `python run.py --no-browser` in one terminal and `npm run dev` inside `frontend/` in another.

## Build the Windows executable
On a Windows machine with Python and Node.js:
```
python build.py
```
The result is `dist\VesselDistancePlayground.exe`. The script runs the new file with `--self-test` and fails if anything is missing from it. PyInstaller cannot cross-compile, so building on macOS gives a macOS binary only.

The window needs the Microsoft Edge WebView2 Runtime (part of current Windows 10/11). Without it the app opens in the default browser and shows a message box; press OK to stop it. Errors are written to `%APPDATA%\VesselDistancePlayground\app.log`.

### Windows test checklist
- [ ] `python build.py` finishes with "Built ..."
- [ ] Double-clicking the `.exe` opens one app window and no console
- [ ] Import `data_mockup` shapefile (Admin, passphrase `changeme`) and CSV by drag and drop
- [ ] Month = 286.835 / 286.818 Nm, Port-Port the same, LQ-LQ = 40.897 / 40.897 Nm
- [ ] Routes CSV, Legs CSV, locations CSV and GeoJSON download; CSV opens in Excel with Thai text intact
- [ ] Overwrite and delete confirmation dialogs appear
- [ ] Draw, move, edit (add and remove a vertex) and save a polygon
- [ ] Playback: play, play backward, 60x, Auto-Follow; every point in the interval shows `hh:mm 3.5 knt`
- [ ] With internet: the Light and Dark vector basemap renders in the app window
- [ ] Without internet: background is blank, everything else works
- [ ] Close the window: the process leaves Task Manager
- [ ] Reopen, and replace the `.exe` with a rebuilt one: data and basemap choice are kept
- [ ] Start a second copy while one is open: it uses another port

## Data and settings
| OS | Folder |
|---|---|
| Windows | `%APPDATA%\VesselDistancePlayground` |
| macOS | `~/Library/Application Support/VesselDistancePlayground` |

`app.db` is the database. `config.json` is created on first run:

| Key | Default | Meaning |
|---|---|---|
| `admin_passphrase` | `changeme` | Guard against accidental edits, not real security |
| `deviation_warn_pct` | `10` | Amber threshold |
| `deviation_alert_pct` | `25` | Red threshold |

Set `VDP_DATA_DIR` to use another folder. Never commit real vessel data.

## Basemaps
Maps are loaded online. Without internet the background is blank and the app keeps working. The credits shown on the map are required; do not remove them.

| Basemap | Source | Licence / credit |
|---|---|---|
| Light, Dark | [OpenFreeMap](https://openfreemap.org) vector styles `positron`, `dark` (needs WebGL 2) | OpenFreeMap, © OpenMapTiles, data from OpenStreetMap |
| Satellite / Nautical | [EOxCloudless](https://cloudless.eox.at) 2016 raster | CC BY 4.0. Use the 2016 layer only: later years are non-commercial |
| Seamark overlay | [OpenSeaMap](https://www.openseamap.org) | CC BY-SA 2.0 |
