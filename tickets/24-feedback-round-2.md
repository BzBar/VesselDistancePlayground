# 24: Feedback รอบ 2 (2026-12-01)

**Status:** done (audit ผ่าน 2026-12-01; ยังไม่ได้ลองใน browser ครบทุกข้อ)

หน้าจอแอปเป็นภาษาอังกฤษ ทำเฉพาะที่ระบุ ใช้ TDD

## A. หน้าตาแผนที่
- [x] 1. ป้ายชื่อ polygon แสดงเมื่อ zoom >= 11 (ราว 1:250,000) hover tooltip คงเดิม แท็บ Admin แสดงป้ายทุก zoom (`PolygonLayer.tsx`, `MapView.tsx`, `App.tsx`)
- [x] 2. เส้นเส้นทาง weight 2.5 -> 1.25 (`RouteLayer.tsx`) เส้นจางของ Playback คงเดิม
- [x] 3. สัญลักษณ์ `ship` ใน `lib/symbols.ts` ดูอ้วนคล้ายบ้าน เปลี่ยนเป็นลำเรือเรียว หัวแหลม กว้าง 8 จาก 24 หน่วย (เดิม 14) ขนาดเริ่มต้นคงเดิม

## B. เลือกเรือและ route (`lib/filters.ts`, `FilterPanel.tsx`, `App.tsx`)
- [x] 4. `filters.routes` (ติ๊ก, ไม่ติ๊ก = ทั้งหมด) เปลี่ยนเป็น `filters.unticked` ค่าเริ่มต้นและหลังคำนวณใหม่ = ติ๊กทุก route
- [x] 5. เพิ่ม checkbox **All** ของ route (ครอบคลุมทุก route ที่อยู่ในรายการ รวมที่ยังไม่แสดงเพราะจำกัด 100) เอาข้อความ "(none ticked = all)" ออก
- [x] 6. รายการ route แสดงเฉพาะของเรือที่ติ๊ก การติ๊กเรือ = ติ๊ก route ทั้งหมดของเรือนั้น
- [x] 7. แผงซ้ายของหน้า Summary: รายการ route ยืดลงถึงล่างสุดของจอ แผงของหน้า Map คงเดิม

## C. แผนที่แสดงช่วง route
- [x] 8. มีผลคำนวณที่ไม่ stale: วาดเฉพาะ route ที่ติ๊ก (ไม่ติ๊กเลย = ไม่มีเส้น) ไม่มีผลหรือ stale: วาดเส้นเต็มของข้อมูลที่ import (ตาม filter เรือ)
- [x] 9. แทน `GET /api/results/line` ด้วย `GET /api/results/lines?zoom=` ส่งเส้นของทุก route ในครั้งเดียว อ่านจุดของเรือแต่ละลำครั้งเดียว (Day mode มี route หลายพัน) รองรับ trip ข้ามเดือนและ toggle ตัด spike (`main.py`, `db.py`, `api.ts`, `useResults.ts`)
- [x] 10. หมุด A/B วาดเมื่อแสดงไม่เกิน 100 route

## D. ปุ่ม Playback (`LeftPanel.tsx`, `App.tsx`)
- [x] 11. ใช้ไม่ได้ = หน้าตาสีเทาแต่กดได้ (`aria-disabled`) กดแล้วแจ้งด้วย `useToast` พร้อมเหตุผล: ยังไม่มีข้อมูล / ไม่ได้เลือกเรือ / ไม่มีข้อมูลในช่วงวันที่

## E. Summary (`lib/summary.ts`, `SummaryView.tsx`, `App.tsx`)
- [x] 12. ช่อง **ระยะ route ขั้นต่ำ (Nm)** แสดงเมื่อตัวหาร = "Days with a route" ค่าเริ่มต้น 0 (ปิด) route ที่ actual น้อยกว่าค่านี้ตัดออกจากทุกอย่างในหน้า Summary (วัน, ยอดรวม, ค่าเฉลี่ย, ตาราง, กราฟ, CSV) พร้อมบอกจำนวนที่ตัด ไม่มีผลกับแผนที่และตัวหารแบบอื่น ค่าคงอยู่เมื่อสลับแท็บ
- [x] 13. **Average deviation %** = ค่าเฉลี่ยของ % รายวัน (แทนสูตรเดิม)
  - route ที่กินหลายวันกระจายระยะ actual/segmental เท่ากันทุกวันที่ครอบคลุม
  - % รายวัน = (actual - segmental) / segmental
  - ตัวหารแบบ position data และ calendar: วันที่ไม่มี route นับเป็น 0%
  - วันที่ segmental = 0 ไม่นับ (ทั้งตัวตั้งและตัวหาร); ไม่มีวันให้นับ = N/A
  - "All vessels" เฉลี่ยจากทุก vessel-day
  - ค่าเฉลี่ย Nm/วัน และ "Mean route deviation" คงเดิม

## F. กฎ Port/LQ
- [x] 14. ไม่แก้ logic เพิ่ม test ใน `backend/tests/test_trips.py` จากตัวอย่าง: `A B C Port D E F E D H Port J K` -> `Port D E F E D H Port`; `C LQ D E F E D LQ H J` -> `LQ D E F E D LQ`
