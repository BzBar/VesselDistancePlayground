# Progress

อ่าน `tickets/00-decisions.md` และ `tickets/00-mockup-expected.md` ก่อนเริ่มงาน

**Next:** `tickets/02-import-telemetry-and-plot.md`

## Slice 1: นำเข้าข้อมูลและเห็นเส้นทาง
- [x] 01 โครงแอปครบวงจร (ยกเว้นการทดสอบบน Windows)
  - ไฟล์: `run.py`, `backend/app/` (config, db, main, __main__), `backend/tests/`, `frontend/src/`, `.gitignore`, `README.md`
  - ตรวจแล้ว (2026-11-29, macOS): `python3 run.py test` ผ่าน pytest 9, vitest 5; frontend build ผ่าน; Chrome headless ตรวจ basemap 3 แบบ, พับแผง, โหมดบล็อก tile, ไม่มี console error
- [ ] 02 Import ไฟล์ telemetry และวาดเส้นทาง
- [ ] 03 Data Quality Report
- [ ] 04 Filter เรือ/วันที่ และรองรับข้อมูลใหญ่

## Slice 2: ข้อมูล polygon
- [ ] 05 Admin, passphrase และ import shapefile
- [ ] 06 วาด/แก้ polygon และตรวจการซ้อน
- [ ] 07 Coordinate Sheet และ export
- [ ] 08 Spatial tagging และลำดับ visit

## Slice 3: คำนวณและสรุปผล
- [ ] 09 คำนวณโหมด Month และตาราง Summary
- [ ] 10 โหมด Port-Port และ LQ-LQ
- [ ] 11 KPI, กราฟ, export และสถานะ stale

## Slice 4: Playback และ packaging
- [ ] 12 Playback รายวัน
- [ ] 13 HUD, trail และ Auto-Follow
- [ ] 14 Desktop wrapper และ `build.py`

## Caveats
- `run.py` ยังไม่เคยรันบน Windows
- Basemap เปลี่ยนจาก CARTO (ขึ้นลายน้ำ "API KEY REQUIRED") เป็น Esri Gray Canvas ซึ่งโหลดได้โดยไม่ใช้ key ต้องตรวจเงื่อนไขการใช้งานก่อนแจกจ่าย
- แผนที่แสดงด้วย Web Mercator (ค่าเริ่มต้นของ Leaflet) ส่วนพิกัดข้อมูลเป็น WGS 84
- `requirements.txt` ยังไม่มี `shapely` และ `pyproj` จะเพิ่มใน ticket ที่ใช้
- git: branch `main` เริ่มต้นที่ commit ของ ticket 01 (ยังไม่มี remote)
- มีข้อมูลจำลองใน `data_mockup/` ยังไม่มีไฟล์จริง
- 2026-11-29: อัปเดต ticket ตาม mockup และเปลี่ยนกฎ spike เป็น reported หรือ implied speed > 50 kn
- ค่าในหัวข้อ "ค่าเสนอ (แก้ได้)" ของ `00-decisions.md` ยังไม่ได้ยืนยันรายข้อ
