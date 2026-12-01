# Progress

อ่าน `tickets/00-decisions.md` และ `tickets/00-mockup-expected.md` ก่อนเริ่มงาน

**Next:** เจ้าของโปรเจกต์ pull แล้ว build/ทดสอบ ticket 15-24 บน Windows และลอง ticket 24 ใน browser

## Feedback รอบ 2 (2026-12-01)
- [x] 24 feedback รอบ 2: ป้าย polygon, ความหนาเส้น, รูปเรือ, เลือกเรือ/route, แผนที่แสดงช่วง route, ปุ่ม Playback, ระยะ route ขั้นต่ำ, % รายวัน (`tickets/24-feedback-round-2.md`; แก้ `backend/app/{db,main}.py`, `frontend/src/{App.tsx,components,views,lib}`) commit และ push ตามคำสั่ง 2026-12-01
- ตรวจ: `python3 run.py test` pytest 253, vitest 72 ผ่าน (หลังเพิ่ม test ของ RouteLayer: vitest 74); `npm run build` ผ่าน; audit ผ่าน ไม่มีข้อ high/medium
- `GET /api/results/line` ถูกแทนด้วย `/api/results/lines`; Port/LQ ไม่ต้องแก้ logic
- ข้อ low ที่ยังเปิด (ไม่แก้):
  1. ตัวหาร data: route ข้ามวันที่ไม่มีข้อมูล นับวันนั้นใน % แต่ไม่นับใน Days
  2. ตัวหาร data/calendar: route ที่ถูกเอาติ๊กออกหรือถูก filter วันที่ตัด ทำให้วันนั้นนับเป็น 0%
  3. หน้า Summary จอเตี้ย (ราวต่ำกว่า 500px) รายการเรืออาจหดจนเกือบหาย
  4. แผนที่ว่างระหว่างโหลดเส้น หรือเมื่อโหลดไม่สำเร็จ
  5. ชื่อเรือต่างกันแค่ตัวพิมพ์ใหญ่เล็ก: trip ข้ามเดือนตาม checkbox ของชื่อแรกเท่านั้น
  6. `/api/results/lines` อ่านจุดใหม่ทุกครั้งที่ zoom เปลี่ยน ยังไม่ได้วัดกับ 2 ล้านจุด


## สถานะล่าสุด (checkpoint 2026-11-29)
- ticket 01-13 เสร็จ, ticket 14 โค้ดเสร็จแต่ยังรอทดสอบบน Windows, ปรับ Playback ตามคำขอหลัง ticket 13 แล้ว (เจ้าของโปรเจกต์ลองแล้วและยอมรับ)
- ผล test รอบสุดท้าย (macOS): `python3 run.py test` ผ่าน **pytest 126, vitest 37**; `npm run build` ผ่าน (JS 2.30 MB + worker 0.52 MB)
  - pytest มี warning 2 รายการ: Starlette แจ้งเลิกใช้ `httpx` ใน TestClient และ test ที่ตั้งใจให้ port ชน
- ไบนารี macOS จาก `build.py` สร้างก่อนการปรับ Playback ล่าสุด ต้อง build ใหม่ถ้าจะใช้
- รันบนเครื่อง: `python3 run.py` (http://127.0.0.1:8765), รหัส Admin `changeme`

## Feedback รอบ Windows (2026-11-30)
- เจ้าของโปรเจกต์ยืนยันว่า run test และ build บน Windows ผ่าน (ยังไม่ได้ยืนยัน "Windows test checklist" ใน `README.md` รายข้อ)
- feedback ข้อ 1-4 แตกเป็น `tickets/15` ถึง `23`
- Backlog (ยังไม่ทำ): import ข้อมูลความสูงคลื่น (`SensorLocation`, `RecordTime`, `WaveHeightMax`, `WaveHeightSig` พร้อมจับคู่คอลัมน์) เฉลี่ยต่อ route ในโหมด Day/Custom; หน้า Spatial EDA ที่ผู้ใช้ต่อ AI agent ของตัวเองในแผง chat ด้านขวา

## งานรอบหน้า
0. เจ้าของโปรเจกต์ลอง Legs CSV ใน Chrome ของตัวเอง
1. บน Windows: `python build.py` แล้วไล่ "Windows test checklist" ใน `README.md` ผ่านแล้วจึงติ๊ก ticket 14
2. ลองไฟล์ telemetry และ shapefile จริง แก้ parser ถ้ารูปแบบต่างจากที่ตั้งไว้
3. ให้เจ้าของโปรเจกต์ยืนยันค่าในหัวข้อ "ค่าเสนอ (แก้ได้)" ของ `tickets/00-decisions.md`
4. ถ้า Playback กระตุกกับข้อมูลจริง: ปรับการวาดใน `TrackPoints.tsx` เช่น วาดใหม่เฉพาะเมื่อชุดจุดเปลี่ยน หรือ cache ตัวอักษร
5. ยังไม่ได้ตรวจ: เปิด CSV ใน Excel จริง, ลากวางไฟล์ด้วยเมาส์จริง, กราฟเมื่อมีหลาย route
6. บน Windows: ตรวจว่า vector basemap (Light/Dark) แสดงในหน้าต่าง pywebview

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

## Feedback Batch A
- [x] 15 ปุ่ม Edit ใน Coordinate Sheet, ป้ายชื่อ polygon (white halo), คลิกคู่ที่ซ้อนแล้วซูม
  - ไฟล์ (`frontend/src/`): `CoordinateSheet.tsx`, `PolygonLayer.tsx` (+test), `index.css`, `AdminPanel.tsx`, `useLocations.ts`, `MapView.tsx`, `App.test.tsx`; `backend/tests/test_locations.py`
  - สาเหตุ Edit (ยืนยันใน Chrome จริง): React ใช้ปุ่ม Edit เดิมเป็นปุ่ม submit จึงบันทึกและปิดโหมดแก้ทันที; jsdom ทำซ้ำไม่ได้
  - ตรวจแล้ว: pytest 133, vitest 39, `npm run build` ผ่าน
  - ยังไม่ได้ตรวจ: Windows/pywebview, halo บน Dark/Satellite, polygon หลายร้อยอัน; ป้ายทับกันได้เมื่อซูมไกล, รูปเว้าป้ายอาจอยู่นอกพื้นที่, ป้ายอยู่เหนือเรือตอน playback
- [x] 16 คลิกขวา polygon (Edit/Disable/Delete) บนแท็บ Admin
  - ไฟล์: `db.py` (migration `locations.disabled`), `main.py` (`PUT /api/locations/{id}/disabled`), `PolygonMenu.tsx` (ใหม่), `PolygonLayer.tsx`, `AdminPanel.tsx`, `CoordinateSheet.tsx`, `MapView.tsx`, `App.tsx`, `api.ts`, `useLocations.ts`, `test_disable.py`
  - ตรวจแล้ว: pytest 135, vitest 46, build ผ่าน, Chrome headless; audit รวมกับ ticket 17 ผ่าน
  - ข้อจำกัด: คลิกขวาตรงเส้นทางที่ทับ polygon ไม่ขึ้นเมนู; เมนูไม่รองรับปุ่มลูกศร; ยังไม่ได้ตรวจบน Windows
- [x] 17 Auto Resolve การซ้อน (preview แล้ว Apply)
  - ไฟล์: `overlaps.py`, `main.py` (`GET`/`POST /api/overlaps/resolution`), `db.py`, `test_overlaps.py`, `App.tsx`, `AdminPanel.tsx`, `api.ts`, `useLocations.ts`
  - ตรวจแล้ว: pytest 145, vitest 47; audit พบ medium 1 ข้อ (รูปแตกเป็นหลายชิ้น) แก้แล้ว re-audit ผ่าน; Chrome headless ตรวจก่อนการแก้ข้อนี้
  - ตัดสินระหว่างทำ: ถ้าแบ่งแล้ว location แตกเป็นหลายชิ้นหรืออยู่ซ้อนทั้งรูป ให้แก้เอง; ไม่มี undo หลัง Apply
  - ข้อ low ที่ยังเปิด: สัดส่วน equidistant อาจต่างกันมาก (แย่สุด 98.9/1.1, เห็นใน preview); `overlaps.py` อาจ error 500 ถ้าจุด sample ฝั่งที่สองหมด (อ่านจากโค้ด); `_pieces` นับชิ้นกับรูรวมกัน; กด Auto Resolve ทิ้งรูปที่ยังไม่บันทึก; ไม่มี test อัปเกรดฐานข้อมูลเดิม (ตรวจด้วยมือผ่าน)
- [x] 20 สัญลักษณ์เรือ (สี, รูปทรง, ขนาด, ทึบ/เส้นขอบ) ปุ่ม "Symbol" ข้างชื่อเรือในขั้นที่ 2 และไอคอนจานสีบนการ์ดตอน playback
  - ไฟล์: `db.py` (ตาราง `vessel_symbols`), `main.py` (`GET`/`PUT /api/vessel-symbols`), `SymbolEditor.tsx`, `symbols.ts`, `useSymbols.ts`, `FilterPanel.tsx`, `PlaybackLayer.tsx`, `PlaybackHud.tsx`, `MapView.tsx`, `App.tsx`, `api.ts`, `colors.ts`, `test_symbols.py`
  - ตรวจแล้ว: pytest 155, vitest 50, build ผ่าน, Chrome headless
  - ยังไม่ได้ตรวจ: Windows (ตัวเลือกสีใน pywebview), basemap Dark/Satellite
- [x] 21 กฎ Mooring Buoy (< 3 kn จึงนับ visit)
  - ไฟล์: `spatial.py` (`tag_stays`), `calculate.py`, `main.py`, `db.py`, `scripts/perf.py`, `test_mooring.py`
  - ตรวจแล้ว: pytest 165, vitest 50; audit รวมกับ ticket 22
  - ตัดสินระหว่างทำ: ช่วงที่แค่ผ่านถือเป็น At Sea ทุกที่; 3.0 kn พอดีคือผ่าน
  - ข้อจำกัด: ผลคำนวณเก่าไม่ถูกทำเป็น stale ต้องคำนวณใหม่; playback ดูทั้ง track ของเรือ ต่างจาก Month mode ได้เมื่อช่วงคร่อมเดือน
- [x] 22 โหมด Day และ Custom Time Frame (ขั้นที่ 2 ในแผงซ้าย)
  - ไฟล์: `calculate.py` (`window_routes`, `custom_routes`), `main.py`, `LeftPanel.tsx`, `App.tsx`, `api.ts`, `useResults.ts`, `SummaryView.tsx`, `test_windows.py`
  - ตรวจแล้ว: pytest 179, vitest 52, build ผ่าน; 2.1M จุด/7,300 routes: คำนวณ ~4 s, ถึง Summary ~5.5 s
  - แก้บั๊กระหว่างทาง: segmental ใกล้ 0 (8e-15) แสดง % มหาศาล ตอนนี้เป็น N/A
  - ตัดสินระหว่างทำ: Day ไม่ใช้ช่วงวันที่; ช่วงที่มีจุดเดียวข้ามเงียบ ๆ; ช่องเวลากลับเป็น 08:00-20:00 หลัง reload; กราฟต่อ route แสดง 100 อันแรก
  - ยังช้า: ติ๊ก route filter 2 s เมื่อมีหลายพัน route
- [x] Audit 21+22: พบ high 2 ข้อ (Day/Custom error 500 เมื่อไฟล์ถูกตัดเป็น spike ทั้งหมด; playback ช้า 2.8 s) แก้แล้ว re-audit ผ่าน; pytest 185, vitest 52
  - ไฟล์: `calculate.py`, `main.py` (`stay_tags` cache), `spatial.py` (`is_buoy`), `test_windows.py`, `test_playback_zones.py`
  - ข้อ low ที่ยังเปิด: playback ดูข้ามเดือนที่ขาดหาย; speed ติดลบนับว่าต่ำกว่า 3 kn; ข้อมูลเปลี่ยนระหว่าง request อาจ error 500 หนึ่งครั้ง; มี buoy แล้ว request แรกหลังข้อมูลเปลี่ยนใช้ ~2.6 s
- [x] 23 ค่าเฉลี่ยต่อวัน, ตารางต่อเรือ, กราฟรายวัน, จัดหน้า Summary
  - ไฟล์: `SummaryView.tsx`, `summary.ts`, `DistanceChart.tsx`, `FilterPanel.tsx`, `App.tsx`, `api.ts`, `calculate.py`, `main.py` (`data_days`)
  - ตรวจแล้ว: pytest 187, vitest 57, build ผ่าน; 7,300 routes ติ๊ก filter 25-134 ms
  - ตัดสินระหว่างทำ: ค่าเฉลี่ยรวมเป็นต่อ vessel-day; % ต่อ route = คอลัมน์ Deviation % เดิม; ค่าใหม่อยู่ใน Vessels CSV แยกไฟล์; ตารางและ filter แสดง 100 แถว มีปุ่ม Show all
  - ผลคำนวณเก่าแสดง N/A สำหรับ "Days with position data" จนกว่าจะคำนวณใหม่; ยังไม่ได้ลองดาวน์โหลด CSV ใน browser
- [x] 18 จับคู่คอลัมน์ (telemetry, shapefile) และเลือกรูปแบบวันที่
  - ไฟล์: `telemetry.py`, `shapefiles.py`, `main.py` (`/preview` 2 ตัว), `MappingDialog.tsx`, `mapping.ts`, `api.ts`, `useTelemetry.ts`, `useLocations.ts`, `App.tsx`, `AdminPanel.tsx`, `test_mapping.py`
  - ตรวจแล้ว: pytest 240, vitest 59, build ผ่าน, Chrome headless; audit รวมกับ ticket 19
  - ข้อจำกัด: ไม่รองรับปี 2 หลัก, ชื่อเดือนไทย, เศษวินาที; ไฟล์หัวตารางเดียวกันใน drop เดียวใช้รูปแบบวันที่เดิมโดยไม่ preview ซ้ำ; การจับคู่ที่จำไว้อยู่ใน localStorage
- [x] 19 คอลัมน์ข้อความเพิ่มเติม (เลือกตอน import, แสดงในการ์ดเรือตอน playback)
  - ไฟล์: `telemetry.py`, `db.py` (migration), `main.py`, `MappingDialog.tsx`, `PlaybackHud.tsx`, `api.ts`, `mapping.ts`, `playback.ts`, `test_extra.py`
  - ข้อมูลที่ import ก่อนหน้านี้ต้อง import ใหม่ถึงจะมีคอลัมน์เสริม; ไม่จำกัดจำนวน/ความยาวคอลัมน์; ยังไม่ได้วัดกับ 2M จุดจริง
- [x] Audit 18+19: พบ medium 1 ข้อ (ไฟล์ถัดไปใน drop เดียวใช้รูปแบบวันที่เดิมโดยไม่ตรวจ) แก้แล้ว re-audit ผ่าน (`useTelemetry.ts`, `App.test.tsx`)
  - ข้อ low ที่ยังเปิด: รูปแบบ dmy/mdy ที่ใช้ซ้ำกับไฟล์ที่ทุกวัน <= 12 ยังไม่ถาม; หัวตารางต่างกันแค่ตัวพิมพ์ (`Time`/`TIME`) เลือกแล้วได้คอลัมน์แรก

## ปรับเพิ่มหลัง ticket 13
- [x] 2026-11-29 Playback: เส้นเข้มเดิมเปลี่ยนเป็นจุด แสดงทุกจุดใน interval พร้อมตัวอักษร `hh:mm 3.5 knt` ไม่มีกล่อง, เอากล่องป้ายบนเรือออก, ปุ่มเล่นถอยหลังแบบต่อเนื่อง
  - ไฟล์ใหม่: `frontend/src/components/TrackPoints.tsx` (วาดบน canvas)
  - ไฟล์ที่แก้: `PlaybackLayer.tsx`, `PlaybackDock.tsx`, `views/MapView.tsx`, `lib/clock.ts`, `lib/playback.ts`, `lib/playback.test.ts`, `App.test.tsx`, `index.css`, `tickets/00-decisions.md`, `12-*.md`, `13-*.md`, `README.md`
  - แก้บั๊กระหว่างทาง: พื้นหลังแผนที่ตอน offline ไม่เปลี่ยนตาม basemap
  - ตรวจแล้ว: pytest 126, vitest 35; Chrome headless กับ mockup บน basemap Light และ Dark
  - ความลื่นขณะเล่น (21 ลำ, 1 จุด/นาที, headless): interval 1 ชม. ~60 fps, 6 ชม. ~20 fps, 24 ชม. ~9 fps (ตัวเลข ticket 13 เรื่องเฟรมใช้กับแบบเส้นเดิม)
  - ข้อมูลถี่ ตัวอักษรจะทับกัน (ตั้งใจแสดงครบ) ให้ซูมเข้าหรือลด interval
- [x] 2026-11-29 เปลี่ยน basemap จาก Esri เป็นแหล่งสัญญาอนุญาตเสรี: OpenFreeMap (Light/Dark), EOxCloudless 2016 + OpenSeaMap (Satellite/Nautical)
  - ไฟล์ใหม่: `frontend/src/components/VectorBasemap.tsx`, `VectorBasemap.test.tsx`
  - ไฟล์ที่แก้: `lib/basemaps.ts`, `views/MapView.tsx`, `package.json` (+lock; เพิ่ม `maplibre-gl` 6.18.0, `@maplibre/maplibre-gl-leaflet`; ไม่ใช้ 5.x เพราะ GHSA-jrc7-96c5-q579), `README.md`, `tickets/00-decisions.md`
  - ตรวจแล้ว: pytest 126, vitest 37; `npm run build` JS 2.30 MB (gzip 672 kB) + worker 0.52 MB จากเดิม 1.23 MB; `npm audit` 0; Chrome headless (SwiftShader) กับ mockup: basemap 3 แบบพร้อม credit, ไม่มี request ไป arcgisonline, เส้น/polygon/playback อยู่เหนือ basemap, บล็อก tile แล้วยังใช้งานได้และมี toast เดียว
  - ยังไม่ได้ตรวจ: หน้าต่าง pywebview/WebView2 บน Windows, `build.py` หลังเปลี่ยน, เครื่องที่ไม่มี WebGL 2 (ทดสอบด้วย unit test เท่านั้น แสดง toast ให้เลือก Satellite / Nautical)
  - credit ของ Satellite / Nautical ยาว ทับแถบ scale เล็กน้อยที่ความกว้าง 1400 px

- [x] 2026-11-29 แผงซ้าย, ย้าย polygon, Legs CSV และข้อมูลจำลองเพิ่ม
  - ไฟล์: `SidePanel.tsx` (360px), `FilterPanel.tsx`, `LeftPanel.tsx`, `AdminPanel.tsx`, `ShapeEditor.tsx`, `LocationForm.tsx`, `SummaryView.tsx`, `lib/summary.ts`, `data_mockup/generate_mock_data.py` + CSV ใหม่ 4 ไฟล์, `ShapeEditor.test.tsx`, `test_mock_vessels.py`, `App.test.tsx`
  - Legs CSV: ทำซ้ำไม่ได้ (Chrome headless โปรไฟล์ชั่วคราว ดาวน์โหลดได้ทั้งกดเดี่ยวและกดต่อจาก Routes CSV, `legsCsv` กับผลคำนวณจริงใน server ที่เปิดอยู่ก็สร้างได้) จึง**ยังไม่ทราบสาเหตุ** เปลี่ยนสองปุ่มเป็นลิงก์ `<a download>` ตามแผน **รอเจ้าของโปรเจกต์ยืนยันใน Chrome ของตัวเอง** ถ้ายังไม่ได้ ให้ดู `chrome://settings/content/automaticDownloads` ว่าบล็อก `127.0.0.1:8765` หรือไม่
  - ย้าย polygon: Geoman 2.20.8 ไม่เปิด layer drag ในโหมดแก้ polygon เอง ต้องเรียก `enableLayerDrag()` ก่อน `enable()` และสร้าง vertex handle ใหม่หลังลาก
  - ตรวจแล้ว: pytest 131, vitest 38; `npm run build` ผ่าน; Chrome headless: ไม่ล้นแผงกับชื่อยาวมาก, ย้ายแล้วแก้ vertex บันทึกและอยู่หลัง reload, ดาวน์โหลด CSV สองไฟล์ต่อกัน, ไฟล์จำลองใหม่ import ครบ; `MV_NauticalStar` และ `locations.*` ไม่เปลี่ยน
  - ยังไม่ได้ตรวจ: ดาวน์โหลดในหน้าต่าง pywebview, ลาก polygon ด้วยจอสัมผัส

- [x] 2026-11-30 ความปลอดภัย: ยกขั้นต่ำ FastAPI เป็น 0.132.0 (ปฏิเสธ JSON ที่ไม่มี `Content-Type` กันหน้าเว็บอื่นยิง POST เข้า server ในเครื่อง)
  - ไฟล์: `backend/requirements.txt`, `backend/tests/test_app.py`
  - ตรวจแล้ว: pytest 132, vitest 38 (`python3 run.py test`); audit ผ่าน ไม่มีข้อ high/medium
  - ข้อ low ที่ยังเปิด: ยังไม่มี comment ใน `main.py`, test ครอบเฉพาะ unlock, ไบนารีใน `dist/` ต้อง build ใหม่

## Caveats
- `run.py` ยังไม่เคยรันบน Windows
- Basemap ใช้บริการฟรีของ OpenFreeMap, EOX และ OpenSeaMap ไม่มีการรับประกันความพร้อมใช้งาน ใช้เฉพาะ EOxCloudless ปี 2016 (ปีหลังห้ามใช้เชิงพาณิชย์)
- แผนที่แสดงด้วย Web Mercator (ค่าเริ่มต้นของ Leaflet) ส่วนพิกัดข้อมูลเป็น WGS 84
- git: push `main` ขึ้น `origin` (https://github.com/BzBar/VesselDistancePlayground.git) ครั้งแรกเมื่อ 2026-11-29 ตามคำสั่งเจ้าของโปรเจกต์ ครั้งต่อไป push เมื่อสั่งเท่านั้น ห้าม force push
  - merge "Initial commit" ของ `origin/main` แล้ว: ได้ `LICENSE` (MIT), ใช้ `README.md` ของเรา; ก่อน push รัน test ผ่าน pytest 126, vitest 35
- มีข้อมูลจำลองใน `data_mockup/` ยังไม่มีไฟล์จริง รูปแบบไฟล์จริงอาจทำให้ต้องแก้ parser
- 2026-11-29: อัปเดต ticket ตาม mockup และเปลี่ยนกฎ spike เป็น reported หรือ implied speed > 50 kn
- ค่าในหัวข้อ "ค่าเสนอ (แก้ได้)" ของ `00-decisions.md` ยังไม่ได้ยืนยันรายข้อ
