# 07: Coordinate Sheet และ export

**Slice:** 2 (ข้อมูล polygon)

**What to build:** ผู้ดูแลดูและจัดการ polygon ทั้งหมดในรูปตาราง และส่งออกได้

**Blocked by:** 05

**Status:** done

- [x] คอลัมน์ `LocationName`, `LocationType`, `Name for calculating`, `Latitude`, `Longitude` (centroid)
- [x] ค้นหาได้
- [x] แก้ attribute ในตารางได้ โดยตรวจ `Name_Cal` ซ้ำ ส่วน Latitude/Longitude แก้ไม่ได้
- [x] ลบแถวมีการยืนยัน
- [x] Export CSV และ GeoJSON ภาษาไทยเปิดใน Excel ได้ไม่เพี้ยน (ใส่ BOM และมี test แล้ว **ยังไม่ได้เปิดใน Excel จริง**)
