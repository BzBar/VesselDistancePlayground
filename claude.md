# Project Specification: Vessel Distance Playground

## 1. Project Overview & Build Goal
- **Objective:** A local-first, map-centric web/desktop application for analyzing vessel GPS/AIS tracking data, calculating actual vs. segmental distances, visualizing synchronized directional route playback, and tracking route deviation performance.
- **Distribution & Build:** Must include a single-command build script (e.g., `build.py` using PyInstaller) allowing any developer who clones the GitHub repository to compile a standalone `VesselDistancePlayground.exe` using standard Python dependencies.
- **Tech Stack & Packaging Strategy:**
  - **Backend:** Python + FastAPI (local server) + SQLite/DuckDB (local persistence).
  - **Spatial Engine:** Pure-Python / lightweight spatial libraries (`pyshp`, `shapely`, `pyproj`) to ensure reliable, lightweight `.exe` compilation via PyInstaller without heavy GDAL/GeoPandas DLL issues.
  - **Frontend & Desktop Wrapper:** Modern responsive HTML/JS/CSS (Tailwind CSS + Leaflet/MapLibre + Apache ECharts/Chart.js) wrapped in a native desktop window via `pywebview` (with automatic fallback to local browser).

---

## 2. Modern UI Design System & User-Friendly UX
- **Visual Aesthetic (Modern Maritime UI):**
  - Clean, high-contrast **Modern Slate Theme** (Deep Navy/Slate accents `#0F172A`, Crisp White/Light-Gray panels `#F8FAFC`, Primary Action Blue `#0284C7`, Semantic Status colors: Emerald `#10B981` for normal, Amber `#F59E0B` for warning, Rose `#EF4444` for anomaly/high deviation).
  - **Floating Glassmorphism Overlays:** Map controls, legend, and playback bar float cleanly over the canvas (`backdrop-blur-md`, subtle borders, rounded corners `rounded-xl`) to maximize map viewport.
  - **Typography:** Clean sans-serif UI font (`Inter` / system UI) paired with tabular monospace numbers (`JetBrains Mono` / `tabular-nums`) for coordinates, speeds, timestamps, and distance metrics so numbers never jitter during playback.
- **Guided 3-Step Workflow UX (Left Panel):**
  - **Collapsible Left Control Panel (`320px` width):** Structured as a linear top-to-bottom workflow with visual step indicators (`1` -> `2` -> `3`):
    - **Step 1: Import Telemetry** (Drag-and-drop zone for `.csv`/`.txt` + instant *Data Quality Badge*).
    - **Step 2: Calculation Mode & Filter** (Segmented control for `Month`, `Port-Port`, `LQ-LQ` + multi-select Vessel/Route/Date filters).
    - **Step 3: Action Bar** (Primary **"Calculate Distances"** CTA button + **"Playback Mode"** toggle button).
- **3 Core Navigation Views (Top Segmented Tab Bar):**
  1. **Map View:** Full-bleed interactive map with floating controls and bottom Playback dock.
  2. **Admin View:** Passphrase-protected spatial master data manager (Polygons & Coordinate Sheet).
  3. **Summary View:** Executive KPI cards, interactive comparison charts, and exportable calculation table.
- **Thoughtful Empty States & Feedback:**
  - Friendly onboarding card before data is loaded; non-blocking toast notifications for actions and confirmations.

---

## 3. Map & Synchronized Playback Capabilities
- **Base Map & Layers:**
  - Interactive WGS 84 (`EPSG:4326`) map with switchable basemaps (Clean Light Map, Dark Slate Map, Satellite/Nautical view).
  - Renders active Location Polygons (representing location buffer areas) with translucent fills and hover labels (`Name` & `LocType`).
  - Renders actual vessel routes as crisp polylines with distinct colors per vessel/route, plus clear Start (`A`) and End (`B`) markers.
- **Smart Route Filtering:**
  - Multi-select dropdown (with search & "Select All") to filter visible routes by `VesselName` / `unique_fk` and a Date Range picker.
- **Playback Mode (State-Driven & Synchronized):**
  - **Disabled State (Default):** The **"▶ Playback Mode"** button remains disabled (`opacity-50`, tooltip: *"Import telemetry data to enable playback"*) until valid telemetry data is loaded and at least one route is active.
  - **Active State & Shared Timeline Synchronization:** Clicking the enabled button slides up a **Floating Bottom Playback Dock** that synchronizes **all currently selected vessels/routes on a single shared global timeline** (from earliest timestamp to latest timestamp across active selections):
    - **Controls:** Play/Pause button, interactive Timeline Scrubber with timestamp ticks, Playback Speed selector (`1x`, `5x`, `10x`, `60x`), and an **"Auto-Follow Vessel"** camera lock toggle.
    - **Directional Vessel Markers:** For each active vessel at timestamp `t`, render a custom SVG ship/arrow marker dynamically rotated (`transform: rotate(heading deg)`) to match its exact `Heading` (`0° = North`, clockwise). Interpolate or hold last known position smoothly if timestamps between vessels differ slightly; hide marker when outside a vessel's active timeframe.
    - **Live Telemetry HUD:** Floating card/tooltip displaying live `VesselName`, `Timestamp (UTC+7)`, `Speed (knots)`, `Heading (°)`, `Lat/Lon`, and `Current Zone` (Polygon Name or `"At Sea"`).
    - **Progressive Trail:** Highlights each vessel's traversed path up to the current slider timestamp in bold color while keeping the remaining path dimmed.

---

## 4. Spatial & Admin Capabilities
- **Passphrase Protection:** Simple modal prompt to unlock the Admin tab (session-unlocked until app restart).
- **Dual Polygon Input Methods:**
  1. **Shapefile Batch Import:** Drag-and-drop `.shp` (with `.shx`, `.dbf`) containing required attributes: `Name`, `LocType`, `Name_Cal`. Auto-validates CRS (reprojects to WGS 84 if needed) and previews polygons immediately.
  2. **Interactive Map Drawing:** Integrated map drawing toolbar (`Rectangle`, `Circle`, `Polygon`) inside Admin mode. Completing a shape opens a clean side-form to input `Name`, `LocType`, and `Name_Cal`.
- **Coordinate Sheet (Editable Master Table):**
  - Searchable table displaying all active polygons with columns: `LocationName`, `LocationType`, `Name for calculating` (`Name_Cal`), `Centroid Latitude`, `Centroid Longitude`.
  - Supports inline attribute editing, row deletion (with confirmation), and CSV/GeoJSON export.
- **Persistence:** All polygons persist automatically in the local database across app restarts.

---

## 5. Data Model, Validation & Data Quality Gatekeeper
### Input Data (Vessel Telemetry)
- **Format:** `.csv` or `.txt` (1 file = 1 vessel for 1 month).
- **Required Columns:** `VesselName`, `Time`, `Latitude`, `Longitude`, `Speed`, `Heading` (flexible case-insensitive header matching).
- **Re-import Behavior:** If a file matching an existing `VesselName` and `YYYY_MM` is imported, display a confirmation modal (*"Data for [VesselName] [YYYY-MM] already exists. Overwrite existing records?"*) and overwrite upon confirmation.
- **Validation & Sanitization Rules:**
  - `Time`: Parse local time (Default `UTC+7` Asia/Bangkok) and sort strictly ascending. Deduplicate identical timestamps.
  - `Latitude` / `Longitude`: Validate decimal degrees (`ddd.dddddd`, `-90..90`, `-180..180`). Flag invalid `(0,0)` coordinates.
  - `Speed`: Knots (flag unrealistic GPS spikes, e.g., `> 50 knots`, or implied teleportation jumps).
  - `Heading`: Degrees (`0 - 360`; normalize out-of-range values).
  - **Distance Unit:** Nautical Miles (`Nm`) (`1 Nm = 1,852 meters`).

### Data Quality Report (Post-Import Summary)
Immediately after file ingestion, display a dismissible **Data Quality Drawer/Modal** with color-coded health badges:
- **File Summary:** Detected `VesselName`, date range (`Start` -> `End`), total rows read vs. valid rows retained.
- **Hygiene & Anomaly Checks:**
  - Duplicate timestamps removed (`count`).
  - Invalid `(0,0)` or out-of-bounds GPS points dropped (`count`).
  - Speed spikes / GPS jumps detected (`count`) with a one-click toggle: *"Exclude flagged spikes from calculation"*.
  - Signal dropout warnings (gaps `> 2 hours`).
- **Spatial Match Preview:** Progress bar showing `% of points inside Location Polygons` vs. `% At Sea`.

---

## 6. Core Engineering & Calculation Logic
### Step 1: Spatial Join & Visit Detection (Zero Dwell-Time Threshold)
1. Order valid telemetry points by `Time` ascending.
2. Perform `Point-in-Polygon` spatial intersection against active location buffer polygons to tag each point with `LocationName`, `LocType`, and `Name_Cal` (`None` if outside all polygons).
3. **Instant Visit Rule:** Because polygons already represent location buffer areas, **do not apply GPS jitter or minimum dwell-time filtering**. Any single telemetry point falling inside a polygon immediately counts as a valid visit to that location (`Name_Cal`). Consecutive points within the same `Name_Cal` collapse into a single visit node in the sequence (e.g., `A -> A -> None -> B -> B -> C` simplifies to visit sequence `A -> B -> C`).

### Step 2: Calculation Modes & Route Segmentation
- **Mode 1: `Month` (Default)**
  - Trim `idle_first` (leading records before intersecting the very first location polygon).
  - Trim `idle_last` (trailing records after leaving the very last location polygon).
  - Produces 1 route per vessel-month with `unique_fk` = `Route_{VesselName}_{YYYY}_{MM}`.
- **Mode 2: `Port-Port` (Multi-Trip Segmentation)**
  - Split the monthly telemetry stream into **multiple sub-routes** bounded strictly by consecutive visits to polygons where `LocType == "Port"` (case-insensitive match).
  - Example sequence: `Port1 -> A -> B -> C -> D -> B -> C -> D -> Port2 -> E -> F -> Port1` splits into:
    - **Trip 1:** `Port1 -> A -> B -> C -> D -> B -> C -> D -> Port2`
    - **Trip 2:** `Port2 -> E -> F -> Port1`
  - Ignore/trim points before the first `Port` visit and after the final `Port` visit of the file. Generate unique route IDs (e.g., `Route_{VesselName}_{YYYY}_{MM}_Port_{Seq}`).
- **Mode 3: `LQ-LQ` (Multi-Trip Segmentation)**
  - Same segmentation logic as `Port-Port`, but bounded strictly by consecutive visits to polygons where `LocType == "LQ"` (Living Quarters).

## 5. Activity & Progress Tracking (`PROGRESS.md`)
- Maintain a `PROGRESS.md` file at the project root as a living status board.
- **Session Start:** Always read `PROGRESS.md` first when starting a new session or continuing work to identify completed tickets, test statuses, and the immediate next task.
- **On Ticket Completion:** Immediately after finishing and verifying any ticket/task, update `PROGRESS.md` with:
  - `[x]` Completed ticket ID & title + brief summary of files created/modified.
  - Verification status (e.g., `pytest` results or build checks).
  - Exact next step / next ticket to execute.
  - Any known caveats or decisions made during implementation.
