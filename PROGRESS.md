# Progress

อ่าน `tickets/00-decisions.md` และ `tickets/00-mockup-expected.md` ก่อนเริ่มงาน

**Next:** build และทดสอบบน Windows (ดู "งานรอบหน้า")

## สถานะล่าสุด (checkpoint 2026-11-29)
- ticket 01-13 เสร็จ, ticket 14 โค้ดเสร็จแต่ยังรอทดสอบบน Windows, ปรับ Playback ตามคำขอหลัง ticket 13 แล้ว (เจ้าของโปรเจกต์ลองแล้วและยอมรับ)
- ผล test รอบสุดท้าย (macOS): `python3 run.py test` ผ่าน **pytest 126, vitest 35**; `npm run build` ผ่าน (JS 1.23 MB)
  - pytest มี warning 2 รายการ: Starlette แจ้งเลิกใช้ `httpx` ใน TestClient และ test ที่ตั้งใจให้ port ชน
- ไบนารี macOS จาก `build.py` สร้างก่อนการปรับ Playback ล่าสุด ต้อง build ใหม่ถ้าจะใช้
- รันบนเครื่อง: `python3 run.py` (http://127.0.0.1:8765), รหัส Admin `changeme`

## งานรอบหน้า
1. บน Windows: `python build.py` แล้วไล่ "Windows test checklist" ใน `README.md` ผ่านแล้วจึงติ๊ก ticket 14
2. ลองไฟล์ telemetry และ shapefile จริง แก้ parser ถ้ารูปแบบต่างจากที่ตั้งไว้
3. push ขึ้น GitHub เมื่อเจ้าของโปรเจกต์สั่ง (merge "Initial commit" ของ `origin/main` ก่อน ดู Caveats)
4. ให้เจ้าของโปรเจกต์ยืนยันค่าในหัวข้อ "ค่าเสนอ (แก้ได้)" ของ `tickets/00-decisions.md`
5. ถ้า Playback กระตุกกับข้อมูลจริง: ปรับการวาดใน `TrackPoints.tsx` เช่น วาดใหม่เฉพาะเมื่อชุดจุดเปลี่ยน หรือ cache ตัวอักษร
6. ยังไม่ได้ตรวจ: เปิด CSV ใน Excel จริง, ลากวางไฟล์ด้วยเมาส์จริง, กราฟเมื่อมีหลาย route
7. ก่อนแจกจ่าย: ตรวจเงื่อนไขการใช้ tile ของ Esri และ OpenSeaMap

## Slice 1: นำเข้าข้อมูลและเห็นเส้นทาง
- [x] 01 โครงแอปครบวงจร (ยกเว้นการทดสอบบน Windows)
  - ไฟล์: `run.py`, `backend/app/` (config, db, main, __main__), `backend/tests/`, `frontend/src/`, `.gitignore`, `README.md`
  - ตรวจแล้ว (2026-11-29, macOS): `python3 run.py test` ผ่าน pytest 9, vitest 5; frontend build ผ่าน; Chrome headless ตรวจ basemap 3 แบบ, พับแผง, โหมดบล็อก tile, ไม่มี console error
- [x] 02 Import ไฟล์ telemetry และวาดเส้นทาง
  - ไฟล์: `backend/app/telemetry.py`, `db.py` (migration 2), `main.py`; `frontend/src/lib/useTelemetry.ts`, `components/RouteLayer.tsx`, `LeftPanel.tsx`
  - ตรวจแล้ว: pytest 47, vitest 8; Chrome headless import mockup (92 จุด), ยกเลิกการเขียนทับ, ข้อมูลอยู่หลัง reload
  - ตัดสินระหว่างทำ: แถวที่เวลาอ่านไม่ได้ตัดทิ้งและนับแยก (`bad_time`); Speed/Heading ที่อ่านไม่ได้เก็บเป็น null; ปี พ.ศ. ถือว่าอ่านไม่ได้; ชื่อเรือไม่สนตัวพิมพ์เล็กใหญ่
  - modal เขียนทับใช้ `window.confirm`; ยังไม่ได้ทดสอบการลากวางด้วยเมาส์จริง (ทดสอบผ่านช่องเลือกไฟล์ซึ่งใช้โค้ดเดียวกัน)
- [x] 03 Data Quality Report
  - ไฟล์: `backend/app/quality.py`, `geo.py`, migration 3, `/api/settings`; `frontend/src/components/QualityReport.tsx`, `lib/health.ts`
  - ตรวจแล้ว: pytest 62, vitest 9; Chrome กับ mockup ได้ 91 แถว และ 92 เมื่อปิด toggle
  - ตัดสินระหว่างทำ: badge Poor เมื่อแถวถูกตัดเกิน 5%, Check เมื่อมีปัญหาใด ๆ; จุดเริ่มเสีย = ช่วงหัวไฟล์ที่สั้นกว่าช่วงถัดไป
  - ข้อมูลที่ import ก่อน migration 3 ไม่มีธง spike ต้อง import ใหม่; สัดส่วน At Sea ทำใน ticket 08
- [x] 04 Filter เรือ/วันที่ และรองรับข้อมูลใหญ่
  - ไฟล์: `FilterPanel.tsx`, `lib/filters.ts`, `/api/routes?zoom=&south=...`, `scripts/perf.py`
  - ตรวจแล้ว: pytest 65, vitest 14
  - วัด 2,102,400 จุด (240 ไฟล์, Mac นี้, 2026-11-29): import 13.4 s, list datasets 0.43 s, DB 79 MB, เส้นขึ้นจอครั้งแรกใน Chrome headless 0.6 s (server อุ่นแล้ว; คำนวณเส้นครั้งแรกบน server 1.1 s)
  - ซูม/pan: โหลดเส้นระดับใหม่ครั้งแรก 1.3-2.2 s, ไม่มี long task เกิน 50 ms
  - ข้อจำกัด: วัดใน headless ไม่ใช่ pywebview บน Windows; เรือ 20 ลำทั้งปีมี marker A/B 480 อันซ้อนกันบนจอ ควรใช้ filter

## Slice 2: ข้อมูล polygon
- [x] 05 Admin, passphrase และ import shapefile
  - ไฟล์: `backend/app/shapefiles.py`, migration 4, `/api/admin*`, `/api/locations*`; `AdminPanel.tsx`, `AdminLock.tsx`, `PolygonLayer.tsx`, `SidePanel.tsx`, `lib/useLocations.ts`
  - ตรวจแล้ว: pytest 79, vitest 15; Chrome ปลดล็อก, import mockup 4 polygon, อยู่หลัง reload, hover เห็นชื่อและประเภท
  - ตัดสินระหว่างทำ: อัปโหลดทีละ shapefile; `Name_Cal` ซ้ำไม่สนตัวพิมพ์; polygon ที่ตัดกับตัวเองถูกปฏิเสธตั้งแต่ import; แท็บ Admin ใช้แผนที่เดียวกับแท็บ Map
  - ปลดล็อกค้างจนปิด server; endpoint ที่แก้ polygon ต้องปลดล็อกก่อน
- [x] 06 วาด/แก้ polygon และตรวจการซ้อน
  - ไฟล์: `backend/app/overlaps.py`, `POST/PUT /api/locations`, `/api/overlaps`; `ShapeEditor.tsx`, `LocationForm.tsx`, `lib/geometry.ts`; เพิ่ม `@geoman-io/leaflet-geoman-free`
  - ตรวจแล้ว: pytest 85, vitest 17; Chrome วาด Rectangle/Circle (64 จุด)/Polygon, เห็นส่วนซ้อนสีแดง, ลาก vertex แล้วบันทึก; ticket 05 hover ตรวจซ้ำผ่าน
  - การเพิ่ม/ลบ vertex เป็นความสามารถของ Geoman ยังไม่ได้ทดสอบอัตโนมัติ
  - สถานะ "มีการซ้อน" คำนวณสดจาก `find_overlaps` ไม่ได้เก็บลงฐานข้อมูล; เปลี่ยนแท็บแล้วรูปที่ยังไม่บันทึกถูกทิ้ง
- [x] 07 Coordinate Sheet และ export
  - ไฟล์: `backend/app/export.py`, `DELETE /api/locations/{id}`, `/api/export/locations.csv|geojson`; `CoordinateSheet.tsx`
  - ตรวจแล้ว: pytest 87, vitest 18; Chrome เปิดตารางและอ่าน CSV (มี BOM สำหรับ Excel); ยังไม่ได้เปิดใน Excel จริง
  - CSV: ค่าที่ขึ้นต้นด้วย = + - @ เติม apostrophe กัน formula injection
  - แก้ race ระหว่างทำ: คำตอบ /api/admin ที่มาช้าเคยทำให้กลับเป็นล็อกหลังปลดล็อกแล้ว
  - ปุ่มดาวน์โหลดต้องตรวจอีกครั้งใน pywebview (ticket 14)
- [x] 08 Spatial tagging และลำดับ visit
  - ไฟล์: `backend/app/spatial.py`, `/api/datasets/{id}/spatial`; `SpatialMatch.tsx`
  - ตรวจแล้ว: pytest 94, vitest 18; Chrome กับ mockup ได้ 16.5% และ visit 6 รายการตรงเฉลย
  - วัด: tag + visit 2,102,400 จุด กับ 200 polygon ใช้ 1.85 s จึงคำนวณสดทุกครั้ง ไม่เก็บ tag ลงฐานข้อมูล
  - จุดที่อยู่บนขอบร่วมของสอง polygon นับเป็นอันแรกตามลำดับ Name_Cal

## Slice 3: คำนวณและสรุปผล
- [x] 09 คำนวณโหมด Month และตาราง Summary
  - ไฟล์: `backend/app/calculate.py`, `/api/calculate`, `/api/results`, `/api/results/line`, migration 5 (revision triggers); `SummaryView.tsx`, `lib/useResults.ts`
  - ตรวจแล้ว: pytest 106, vitest 20; Chrome กับ mockup: actual 286.835, segmental 286.818, 5 leg ตรงเฉลย
  - เก็บผลคำนวณล่าสุดชุดเดียว (ข้ามการปิดเปิดแอปได้); สีเตือนใช้เฉพาะ deviation บวกที่เกินเกณฑ์
  - ปุ่ม Calculate ปิดด้วยเมื่อยังไม่มี polygon
- [x] 10 โหมด Port-Port และ LQ-LQ
  - ไฟล์: `calculate.py` (`stitch`, `trip_routes`), `tests/test_trips.py`
  - ตรวจแล้ว: pytest 117, vitest 20; Chrome กับ mockup: Port-Port 286.835/286.818, LQ-LQ 40.897/40.897
  - `Seq` เริ่ม 1 ใหม่ต่อเรือต่อเดือนที่ออกเดินทาง; เวลาออกเดินทางคือเวลาของจุดตัดที่ Port/LQ ต้นทาง
  - ข้ามเดือน, หลาย trip และ round trip ทดสอบด้วยข้อมูลสร้างเอง ยังไม่มีไฟล์จริง
- [x] 11 KPI, กราฟ, export และสถานะ stale
  - ไฟล์: `SummaryView.tsx`, `DistanceChart.tsx` (ECharts), `lib/summary.ts`; เพิ่ม `echarts`
  - ตรวจแล้ว: pytest 117, vitest 24; Chrome: การ์ด, กราฟ 2 ชุด, ดาวน์โหลด Legs CSV, ป้าย stale หลังปิด toggle spike
  - แท็บ Summary มี filter ชุดเดียวกับแผนที่ในแถบซ้าย; CSV สร้างในเบราว์เซอร์จากแถวที่ผ่าน filter
  - กราฟตรวจกับข้อมูล 1 route เท่านั้น (หลาย route ให้เลื่อนในกรอบ); ยังไม่ได้เปิด CSV ใน Excel จริง
  - JS bundle 1.2 MB (ECharts)

## Slice 4: Playback และ packaging
- [x] 12 Playback รายวัน
  - ไฟล์: `/api/playback`, `lib/playback.ts`, `lib/clock.ts`, `lib/usePlayback.ts`, `PlaybackDock.tsx`, `PlaybackLayer.tsx`
  - ตรวจแล้ว: pytest 121, vitest 31; Chrome 2 ลำ: 60x, หมุน marker, ซ่อนนอกช่วง, เฟรมกลาง 16.7 ms
  - เปลี่ยนจาก spec ตามที่เจ้าของโปรเจกต์ยืนยัน: slider + interval (ค่าเริ่มต้น 1 ชม.), เส้นนอกช่วงจางมาก, 1x = 10 นาที/วินาที
  - ที่ซูมไกล เส้นในช่วง interval ของเรือช้าอาจถูกไอคอนบังหมด; เปิด playback จะซ่อน Data Quality Report
- [x] 13 HUD, trail และ Auto-Follow
  - ไฟล์: `PlaybackHud.tsx`, `/api/playback` เพิ่มชื่อ location ต่อจุด
  - ตรวจแล้ว: pytest 122, vitest 33; Chrome กับ mockup ได้ค่า HUD ถูกต้อง, Auto-Follow ล็อกเรือกลางจอ
  - 21 ลำ (1 จุด/นาที): เฟรมกลาง 16.7 ms ทั้งหน้าต่าง 1 ชม. และ 24 ชม. ใน headless Chrome; ยังไม่ได้วัดกับข้อมูลความถี่ระดับวินาทีหลายลำ
  - Zone, speed อิงจุดที่รายงานจริงล่าสุด ส่วน Lat/Lon และ heading เป็นค่า interpolate; HUD แสดงทุกลำเป็นรายการ
- [ ] 14 Desktop wrapper และ `build.py` (โค้ดเสร็จ รอเจ้าของโปรเจกต์ build และทดสอบบน Windows)
  - ไฟล์: `build.py`, `backend/app/desktop.py`, `selftest.py`, `__main__.py`, `desktop_entry.py`, `requirements-build.txt`
  - ตรวจแล้ว (macOS): pytest 126, vitest 33; `python3 build.py` ได้ไบนารี 30 MB ผ่าน self-test; ไบนารีทำ flow เต็มได้ตรงเฉลยเมื่อบล็อก tile
  - ยังไม่ได้ตรวจ: `.exe`, หน้าต่าง pywebview จริง, ดาวน์โหลดไฟล์ในหน้าต่าง, message box ตอน fallback

## ปรับเพิ่มหลัง ticket 13
- [x] 2026-11-29 Playback: เส้นเข้มเดิมเปลี่ยนเป็นจุด แสดงทุกจุดใน interval พร้อมตัวอักษร `hh:mm 3.5 knt` ไม่มีกล่อง, เอากล่องป้ายบนเรือออก, ปุ่มเล่นถอยหลังแบบต่อเนื่อง
  - ไฟล์ใหม่: `frontend/src/components/TrackPoints.tsx` (วาดบน canvas)
  - ไฟล์ที่แก้: `PlaybackLayer.tsx`, `PlaybackDock.tsx`, `views/MapView.tsx`, `lib/clock.ts`, `lib/playback.ts`, `lib/playback.test.ts`, `App.test.tsx`, `index.css`, `tickets/00-decisions.md`, `12-*.md`, `13-*.md`, `README.md`
  - แก้บั๊กระหว่างทาง: พื้นหลังแผนที่ตอน offline ไม่เปลี่ยนตาม basemap
  - ตรวจแล้ว: pytest 126, vitest 35; Chrome headless กับ mockup บน basemap Light และ Dark
  - ความลื่นขณะเล่น (21 ลำ, 1 จุด/นาที, headless): interval 1 ชม. ~60 fps, 6 ชม. ~20 fps, 24 ชม. ~9 fps (ตัวเลข ticket 13 เรื่องเฟรมใช้กับแบบเส้นเดิม)
  - ข้อมูลถี่ ตัวอักษรจะทับกัน (ตั้งใจแสดงครบ) ให้ซูมเข้าหรือลด interval

## Caveats
- `run.py` ยังไม่เคยรันบน Windows
- Basemap เปลี่ยนจาก CARTO (ขึ้นลายน้ำ "API KEY REQUIRED") เป็น Esri Gray Canvas ซึ่งโหลดได้โดยไม่ใช้ key ต้องตรวจเงื่อนไขการใช้งานก่อนแจกจ่าย
- แผนที่แสดงด้วย Web Mercator (ค่าเริ่มต้นของ Leaflet) ส่วนพิกัดข้อมูลเป็น WGS 84
- git: branch `main`, remote `origin` = https://github.com/BzBar/VesselDistancePlayground.git **ยังไม่ push** (รอ progress มากกว่านี้ และให้ถามก่อน)
  - `origin/main` มี "Initial commit" (`LICENSE`, `README.md`) ประวัติไม่ต่อกับของเรา ก่อน push ครั้งแรกต้อง merge ด้วย `--allow-unrelated-histories` ห้าม force push
- มีข้อมูลจำลองใน `data_mockup/` ยังไม่มีไฟล์จริง รูปแบบไฟล์จริงอาจทำให้ต้องแก้ parser
- 2026-11-29: อัปเดต ticket ตาม mockup และเปลี่ยนกฎ spike เป็น reported หรือ implied speed > 50 kn
- ค่าในหัวข้อ "ค่าเสนอ (แก้ได้)" ของ `00-decisions.md` ยังไม่ได้ยืนยันรายข้อ
