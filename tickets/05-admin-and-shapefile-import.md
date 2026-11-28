# 05: Admin, passphrase และ import shapefile

**Slice:** 2 (ข้อมูล polygon)

**What to build:** ผู้ดูแลปลดล็อกแท็บ Admin แล้วลาก shapefile เข้า เห็น polygon บนแผนที่ และข้อมูลคงอยู่หลังเปิดแอปใหม่

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Modal ถาม passphrase ค่าเริ่มต้น `changeme` แก้ได้ใน config, ปลดล็อกค้างจนปิดแอป
- [ ] รับ `.shp` + `.shx` + `.dbf` (และ `.prj`) ที่มีคอลัมน์ `Name`, `LocType`, `Name_Cal`
- [ ] Reproject เป็น WGS 84 เมื่อ CRS ต่างออกไป, ไม่มี `.prj` รับเมื่อพิกัดอยู่ในช่วง lat/lon พร้อมคำเตือน
- [ ] ปฏิเสธแถวที่ขาด attribute, ไม่ใช่ polygon หรือ `Name_Cal` ซ้ำ (ทั้งในไฟล์และกับของเดิม) พร้อมรายงานว่าแถวไหนเพราะอะไร
- [ ] เก็บ centroid ของแต่ละ polygon
- [ ] แผนที่แสดง polygon แบบโปร่งแสง hover เห็น `Name` และ `LocType`
- [ ] อ่าน attribute ได้ทั้งที่ไม่มี `.cpg` (ลอง UTF-8 แล้ว fallback cp874)
- [ ] Import `data_mockup/locations.*` ได้ 4 polygon ค่า attribute และ centroid ตรงกับ `00-mockup-expected.md`
- [ ] มี test ของการ import และ reprojection
