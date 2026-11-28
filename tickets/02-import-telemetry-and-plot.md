# 02: Import ไฟล์ telemetry และวาดเส้นทาง

**Slice:** 1 (นำเข้าข้อมูลและเห็นเส้นทาง)

**What to build:** ผู้ใช้ลากไฟล์ `.csv`/`.txt` (เรือ 1 ลำ 1 เดือน) เข้า Step 1 แล้วเห็นเส้นทางบนแผนที่ทันที ข้อมูลยังอยู่หลังปิดเปิดแอป

**Blocked by:** 01

**Status:** done

- [x] ต้องมีคอลัมน์ `VesselName`, `Time`, `Latitude`, `Longitude`, `Speed`, `Heading` โดยจับคู่หัวคอลัมน์แบบไม่สนตัวพิมพ์เล็กใหญ่ ถ้าขาดให้บอกชื่อคอลัมน์ที่ขาด
- [x] รับ delimiter comma/tab/semicolon และ encoding UTF-8/cp874
- [x] รับเวลา `YYYY-MM-DD HH:mm[:ss]` และ `DD/MM/YYYY HH:mm[:ss]` (วันก่อนเดือน), ค่าที่มี offset แปลงเป็น UTC+7
- [x] เรียงตามเวลา, ตัด timestamp ซ้ำโดยเก็บแถวแรก, ตัด `(0,0)` และพิกัดนอกช่วง
- [x] Heading 360 = 0, ค่านอกช่วง normalize, ค่าว่างหรือ 511 เก็บเป็น null
- [x] ไฟล์ที่มีหลายเรือหรือหลายเดือนถูกปฏิเสธพร้อมเหตุผล
- [x] ถ้ามีข้อมูล `VesselName` + `YYYY_MM` อยู่แล้ว ขึ้น modal *"Data for [VesselName] [YYYY-MM] already exists. Overwrite existing records?"* ยกเลิกแล้วข้อมูลเดิมไม่เปลี่ยน
- [x] เส้นทางแต่ละลำสีต่างกัน มี marker เริ่ม (`A`) และจบ (`B`)
- [x] มี test ของ parser ครอบคลุมทุกข้อด้านบน
- [x] Import `data_mockup/MV_NauticalStar_2026_10.csv`: อ่าน 94 แถว, แถวที่ไม่เรียงถูก sort, ตัดซ้ำ 1 และ `(0,0)` 1 เหลือ 92 แถว (ก่อนกฎ spike ของ ticket 03)
- [x] สร้าง fixture เพิ่มสำหรับรูปแบบที่ mockup ไม่มี (ดูท้าย `00-mockup-expected.md`)
