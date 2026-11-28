# Vessel Distance Playground

Local-first app for analysing vessel GPS/AIS tracks. Work is tracked in `PROGRESS.md` and `tickets/`.

## Requirements
- Python 3.10 or newer
- Node.js 20.19+ or 22.12+

## Run
```
python run.py          # macOS: python3 run.py
```
The first run creates `.venv`, installs packages (needs internet), builds the frontend, starts a local server and opens the browser. Press Ctrl+C to stop.

Options: `--no-browser`, `--port 9000` (default 8765; another free port is used if it is taken).

## Test
```
python run.py test
```

## Frontend development
Run `python run.py --no-browser` in one terminal and `npm run dev` inside `frontend/` in another.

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
Tiles are loaded online from Esri ArcGIS Online and OpenSeaMap. Without internet the background is blank and the app keeps working. Check the providers' terms of use before distributing the app.
