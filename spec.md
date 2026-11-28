# Project Specification: Vessel Distance Playground

## 1. Project Overview & Build Goal
- **Objective:** A local-first, map-centric web/desktop application running on a local browser or native desktop window for analyzing vessel GPS/AIS tracking data, calculating actual vs. segmental distances, visualizing synchronized directional route playback, and tracking route deviation performance.
- **Distribution & Single-Command Build:** Must include a build script (`build.py` using PyInstaller) so any developer who clones the repository from GitHub can build a standalone `VesselDistancePlayground.exe` with a single command using standard Python & Node.js dependencies.
- **Tech Stack:**
  - **Backend:** Python + FastAPI + Uvicorn + SQLite/DuckDB (local persistence).
  - **Spatial Engine:** Pure-Python / lightweight spatial libraries (`pyshp`, `shapely`, `pyproj`) — strictly avoiding heavy GDAL/GeoPandas dependencies to guarantee reliable `.exe` compilation.
  - **Frontend:** Modern React + TypeScript + Vite + Tailwind CSS + Lucide Icons + Leaflet (`react-leaflet`) + Apache ECharts/Recharts.
  - **Desktop Wrapper:** `pywebview` (with automatic fallback to the user's default local browser).

---

## 2. Application Design & Modern UI/UX
- **Map-Centric Layout:** Full-viewport interactive map with a collapsible **Left Control Panel** (`320px` width) housing the linear workflow tools and filters.
- **3 Primary Navigation Tabs (Top Bar):**
  1. **Map Tab:** Interactive map displaying location polygons, actual vessel routes, multi-select route/date filters, and the floating Playback dock.
  2. **Admin Tab:** Passphrase-protected spatial master data manager for importing/drawing location polygons and viewing/editing the Coordinate Sheet.
  3. **Summary Tab:** Interactive performance data tables, executive KPI cards, and interactive charts.
- **Visual Aesthetic (Modern Maritime UI):**
  - Clean, high-contrast **Modern Slate Theme** (Deep Navy/Slate `#0F172A`, Crisp Light panels `#F8FAFC`, Primary Action Blue `#0284C7`, Semantic Status colors: Emerald `#10B981`, Amber `#F59E0B`, Rose `#EF4444`).
  - **Floating Glassmorphism Overlays:** Map controls, legend, and playback bar float cleanly over the map (`backdrop-blur-md`, `rounded-xl`) to maximize map space.
  - **Typography:** Clean sans-serif UI font paired with tabular monospace numbers (`tabular-nums`) for live coordinates, speed, heading, timestamps, and distance figures so numbers do not jitter during playback.
  - **Empty States & Feedback:** Friendly onboarding guide before telemetry files are imported; non-blocking toast notifications for status updates and actions.

---

## 3. Core Workflow (Left Panel)
1. **Step 1 — Import Vessel Telemetry:** Upload/drag-and-drop `.csv` or `.txt` vessel position files -> validates data, displays the **Data Quality Report**, and plots the imported vessel points/routes immediately on the map.
2. **Step 2 — Select Calculation Mode & Filters:**
   - Choose calculation mode via segmented control: **`Month` (Default)**, **`Port-Port`**, or **`LQ-LQ`**.
   - Filter visible routes on the map using **Select Multiple** (by `VesselName` / `unique_fk`) and **Filter by Date** (Date Range picker).
3. **Step 3 — Action Controls:**
   - Click **"Calculate"** (คำนวณ) to compute all distance and performance metrics and populate the Summary tab.
   - Click **"▶ Playback Mode"** (enabled automatically once telemetry data is imported and active on the map) to inspect vessel movement over time.

---

## 4. Map & Synchronized Playback Capabilities
- **Coordinate Reference System (CRS):** WGS 84 (`EPSG:4326`), Decimal Degrees (`ddd.dddddd`).
- **Map Layers:**
  - Switchable basemaps (Clean Light, Dark Slate, Satellite/Nautical).
  - Displays all active **Location Polygons** imported or drawn by Admin with hover labels (`Name`, `LocType`).
  - Displays **Actual Routes** reconstructed from vessel points ordered by time ascending, color-coded per vessel/route with Start (`A`) and End (`B`) markers.
  - Multi-select filter panel to toggle multiple routes and filter by date range.
- **Interactive Playback & Time Slider (State-Driven & Synchronized):**
  - **Disabled State (Default):** The **"▶ Playback Mode"** button remains disabled (`opacity-50`, tooltip: *"Import telemetry data to enable playback"*) until valid vessel telemetry data is imported and at least one route is active.
  - **Active State & Shared Timeline:** Clicking the enabled button opens a **Floating Bottom Playback Dock** that synchronizes **all selected vessels/routes on a single shared global timeline**:
    - **Controls:** Play/Pause button, interactive Timeline Scrubber with timestamp ticks, Playback Speed selector (`1x`, `5x`, `10x`, `60x`), and an **"Auto-Follow Vessel"** camera lock toggle.
    - **Directional Vessel Marker:** Renders a custom SVG ship/arrow icon at each vessel's position at timestamp `t`, dynamically rotated (`transform: rotate(heading deg)`) to match the exact `Heading` value (`0° = North`, clockwise).
    - **Live Telemetry HUD:** Displays real-time `VesselName`, `Timestamp (UTC+7)`, `Speed (knots)`, `Heading (°)`, `Coordinates (Lat, Lon)`, and `Current Zone` (Polygon Name or `"At Sea"`).
    - **Progressive Trail:** Highlights the traversed route segment up to the current slider timestamp while keeping the remaining route dimmed.

---

## 5. Spatial & Admin Capabilities
- **Admin Authentication:** Simple passphrase prompt to unlock the Admin tab (remains unlocked for the active session).
- **Shapefile Import (`.shp`):**
  - Admin can import polygon shapefiles (`.shp` + `.shx`, `.dbf`) containing required attributes: **`Name`**, **`LocType`**, **`Name_Cal`**.
  - Auto-validates/reprojects CRS to WGS 84 (`EPSG:4326`) and renders immediately on the map.
- **Manual Polygon Drawing on Map:**
  - Admin can manually draw polygons directly on the map using **Rectangle** and **Circle** (plus freeform polygon) tools, then assign **`Name`**, **`LocType`**, and **`Name_Cal`** in the Admin form.
- **Coordinate Sheet (Admin Table):**
  - Displays a clean tabular sheet generated from the attributes and geometry of all active Location Polygons with required columns:
    - `LocationName` (mapped from `Name`)
    - `LocationType` (mapped from `LocType`)
    - `Name for calculating` (mapped from `Name_Cal`)
    - `Latitude` (Polygon Centroid Latitude in WGS 84)
    - `Longitude` (Polygon Centroid Longitude in WGS 84)
  - Supports inline attribute editing, row deletion (with confirmation), and CSV/GeoJSON export.
- **Persistence:** All imported and manually drawn polygons persist locally across application restarts.

---

## 6. Data Model, Validation & Data Quality Gatekeeper
### Input Data Specification
- **File Formats:** `.txt` or `.csv`.
- **File Granularity:** 1 file represents **1 vessel for 1 month**.
- **Required Fields:** `VesselName`, `Time`, `Latitude`, `Longitude`, `Speed`, `Heading` (flexible case-insensitive header matching).
- **Re-import Behavior:** If a file matching an existing `VesselName` and `YYYY_MM` is imported again, prompt the user with a confirmation modal (*"Data for [VesselName] [YYYY-MM] already exists. Overwrite?"*) and overwrite existing records upon confirmation.

### Data Validation & Units
- **`Time`:** Local time, normally **`UTC+7` (Bangkok time)**; parsed and sorted strictly ascending. Duplicate timestamps are flagged/deduplicated.
- **`Latitude`, `Longitude`:** Decimal degrees format (`ddd.dddddd`, `-90..90` and `-180..180`). Invalid `(0,0)` or out-of-bounds points are flagged/dropped.
- **`Speed`:** Unit in **knots** (`kn`). Unrealistic GPS spikes (e.g., `> 50 knots`) are flagged.
- **`Heading`:** Unit in **degrees** (`0° – 360°`).
- **Distance Unit:** **Nautical Miles (`Nm`)** (`1 Nm = 1,852 meters`).

### Data Quality Report (Post-Import Summary)
Immediately after importing a file, display a dismissible **Data Quality Summary Modal/Drawer**:
- **Ingestion Overview:** Detected `VesselName`, date/time coverage (`Start` to `End`), total rows read vs. valid rows retained.
- **Hygiene & Anomaly Checks:**
  - Duplicate timestamps removed (`count`).
  - Invalid `(0,0)` or out-of-bounds coordinates dropped (`count`).
  - Speed spikes / GPS jumps flagged (`count`) with a toggle option to *"Exclude flagged spikes from calculation"*.
  - Signal dropout warnings (time gaps `> 2 hours`).
- **Spatial Match Preview:** Percentage of points intersecting known Location Polygons vs. At Sea (`None`).

---

## 7. Engineering & Logical Calculation Rules
### Step 1: Spatial Intersection & Visit Sequence
1. Order imported telemetry points by `Time` ascending (`Route` reconstruction).
2. Intersect every point (`Point-in-Polygon`) with active Location Polygons to populate `LocationName`, `LocType`, and `Name_Cal` into the point dataset (`None` if outside all polygons).
3. **Zero Dwell-Time / No Jitter Filtering:** Because polygons represent location buffer areas, **do not apply GPS jitter or minimum dwell-time filtering**. Any single position record falling inside a location buffer polygon immediately counts as a valid visit. Consecutive points inside the same `Name_Cal` collapse into one visit node (e.g., `A -> A -> None -> B -> B -> C` yields visit sequence `A -> B -> C`).

### Step 2: Calculation Modes
- **Mode 1: `Month` (Default)**
  - Remove `idle_first` records (leading position records before intersecting the very first location polygon).
  - Remove `idle_last` records (trailing position records after leaving the very last location polygon).
  - Generate `unique_fk` for joining/aggregating data using format: **`Route_{VesselName}_{YYYY}_{MM}`**.
  - Compute distances across the trimmed monthly route.
- **Mode 2: `Port-Port` (Multi-Trip Segmentation)**