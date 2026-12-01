# ข้อตัดสินจาก Grill Check

อ่านไฟล์นี้ก่อนเริ่มทุก ticket

**ลำดับความสำคัญเมื่อขัดกัน:** ไฟล์นี้ > `claude.md` > `spec.md`
`spec.md` ขาดตอนที่หัวข้อ Mode 2 กฎ Mode 2/3 จึงอ้างจาก `claude.md` ข้อ 6

## ตัดสินแล้ว

### Stack และ runtime
- Frontend: React + TypeScript + Vite + Tailwind + Lucide + Leaflet (`react-leaflet`) + ECharts หรือ Recharts
- Backend: Python + FastAPI + Uvicorn, spatial ใช้ `pyshp`, `shapely`, `pyproj` ห้ามใช้ GDAL/GeoPandas
- หน้าจอแอปเป็นภาษาอังกฤษ
- แผงซ้าย (รวมแผง Admin) กว้าง **360px** (แทน 320px ใน spec) ชื่อยาวให้ตัดขึ้นบรรทัดใหม่ ไม่ตัดทิ้งและไม่ล้นแผง, ขั้นที่ 1 ใช้ชื่อ "Import Vessel Position"
- ต้องลื่นที่ประมาณ 2 ล้านจุด
- ระบบทำงาน offline ได้ (ฝังไลบรารีและฟอนต์) ส่วน basemap โหลดออนไลน์
- Basemap ต้องใช้งานได้ตามสัญญาอนุญาตเสรี (เลิกใช้ Esri): Light/Dark = OpenFreeMap vector style (`positron`, `dark`) วาดด้วย MapLibre GL บน Leaflet, Satellite/Nautical = EOxCloudless **ปี 2016 เท่านั้น** (CC BY 4.0 ปีหลังห้ามใช้เชิงพาณิชย์) + OpenSeaMap seamark (CC BY-SA 2.0) และต้องแสดง credit บนแผนที่เสมอ
- มี `build.py` แต่ไม่ใช้ GitHub Actions เจ้าของโปรเจกต์ build และทดสอบ `.exe` บน Windows เอง
- Passphrase ของ Admin มีค่าเริ่มต้นในไฟล์ config

### การคำนวณ
- **Actual distance** = ผลรวม geodesic แบบจุดต่อจุดจาก telemetry
- **Segmental distance** = ผลรวม geodesic ระหว่าง centroid ของ location ตามลำดับ visit (A->B->C->D)
- **Deviation** = actual - segmental (Nm) และ % = deviation / segmental x 100
- segmental = 0 ให้ % เป็น `N/A` และไม่นำไปเฉลี่ย
- ออกจาก location ไปอยู่นอก polygon แล้วกลับเข้าที่เดิม นับเป็น visit ใหม่ ดังนั้น `Port1 -> None -> Port1` เป็น route จริง (segmental 0, actual คำนวณตามปกติ)
- ไม่กรอง jitter และไม่มี dwell time ขั้นต่ำ
- ทุกโหมดเริ่มและจบ route ที่จุด telemetry ซึ่งใกล้ centroid ที่สุดของ visit หัวและท้าย
- Port-Port และ LQ-LQ ต่อข้อมูลเรือลำเดียวกันข้ามเดือน trip นับเป็นของเดือนที่ออกเดินทาง ส่วน Month mode แยกตามเดือน
- Spike = reported `Speed` > 50 kn **หรือ** implied speed > 50 kn ตัดออกเป็นค่าเริ่มต้นและปิดได้ด้วย toggle เดียว
- จุดบนขอบ polygon นับว่าอยู่ใน (ตีความจาก "point-in-polygon intersection" ใน spec)
- ช่องว่าง > 2 ชม. นับระยะเป็นเส้นตรง และติดธงที่ route
- Filter กรองแค่การแสดงผล ปุ่ม Calculate คำนวณข้อมูลทั้งหมด

### Spatial
- Shapefile ใช้คอลัมน์ `Name`, `LocType`, `Name_Cal` ส่วน `LocationName`, `LocationType`, `Name for calculating` เป็นหัวตาราง Coordinate Sheet
- `Name_Cal` ห้ามซ้ำ
- พิกัดอ้างอิงใช้ centroid ของ polygon เสมอ แก้ Lat/Lon ตรง ๆ ไม่ได้
- Polygon ห้ามซ้อนทับ ถ้าซ้อนให้รับเข้า ไฮไลต์สีแดง และปิดปุ่ม Calculate จนกว่าจะแก้
- ต้องมีเครื่องมือวาด กรอก attribute และแก้รูปทรง polygon ในแอป
- ขณะแก้ไข ลากด้านในรูปเพื่อย้ายทั้ง polygon ได้ และยังไม่บันทึกจนกว่าจะกด Save

### Playback และ ingestion
- Playback เลือกดูทีละวัน timeline 00:00-23:59 (UTC+7) มีปุ่มวันก่อน/ถัดไป (แทน timeline รวมทั้งช่วงใน spec)
- Time slide panel มี **interval** (ค่าเริ่มต้น 1 ชม. ปรับเพิ่มลดได้) จุดบน slider คือเวลาปัจจุบัน `t`
- แผนที่วาด**ทุกจุด**ที่รายงานในช่วง `[t - interval, t]` (ไม่เว้น ไม่ย่อ) กับไอคอนเรือที่ `t` ส่วนเส้นทั้งวันจางมาก (แทน progressive trail ใน spec)
- ทุกจุดมีตัวอักษร `hh:mm 3.5 knt` ไม่มีกล่องพื้นหลัง สีตัดกับ basemap และมีปุ่มเล่นถอยหลังแบบต่อเนื่อง
- ปุ่ม speed แยกจาก interval: 1x = ข้อมูล 10 นาทีต่อวินาที, มี 1x/5x/10x/60x (ยืนยัน 2026-11-29 แทน 1x = 1 ชม./วินาที)
- `Time` รับ `YYYY-MM-DD HH:mm[:ss]` และ `DD/MM/YYYY HH:mm[:ss]` ปี ค.ศ.
- Delimiter: comma, tab, semicolon และ encoding: UTF-8 หรือ cp874
- ค่าเวลาที่มี offset แปลงเป็น UTC+7

### Feedback รอบ Windows (ยืนยัน/อนุมัติแผน 2026-11-30, ticket 15-23)
- Average deviation (%) = ค่าเฉลี่ยของ % รายวัน (เปลี่ยน 2026-12-01 ดูหัวข้อ feedback รอบ 2)
- ตัวหารค่าเฉลี่ยต่อวันเลือกได้ ค่าเริ่มต้น = วันที่มี route
- โหมด Day/Custom วัดทั้งช่วง: segmental = จุดเริ่มช่วง -> centroid ที่ visit -> จุดจบช่วง (ต่างจากข้อ "ทุกโหมดเริ่มและจบที่จุดใกล้ centroid")
- คอลัมน์เสริมแสดงในการ์ดเรือตอน Playback
- ค่าเริ่มต้นของ Disable, Mooring Buoy, Auto Resolve, เมนูคลิกขวา และสัญลักษณ์เรือ ตามที่เขียนใน ticket 16-22
- Wave height และหน้า Spatial EDA + AI chat เป็น backlog ยังไม่ทำ

### Feedback รอบ 2 (อนุมัติแผน 2026-12-01, ticket 24)
- ใช้แทนข้อเดิมเมื่อขัดกัน
- Average deviation %: route หลายวันกระจายระยะเท่ากันทุกวัน, วันไม่มี route = 0% (ตัวหาร data/calendar), วัน segmental = 0 ไม่นับ
- ระยะ route ขั้นต่ำ (Nm, ค่าเริ่มต้น 0) ใช้เฉพาะตัวหาร "Days with a route" และตัดออกจากทุกอย่างในหน้า Summary ไม่มีผลกับแผนที่
- แผนที่: มีผลคำนวณที่ไม่ stale วาดเฉพาะ route ที่ติ๊ก, ไม่เช่นนั้นวาดเส้นเต็ม
- ติ๊ก route ทั้งหมดเป็นค่าเริ่มต้น มี checkbox All
- ป้ายชื่อ polygon แสดงเมื่อ zoom >= 11 (แท็บ Admin แสดงทุก zoom)

## ค่าเสนอ (แก้ได้)

ยังไม่ได้ยืนยันรายข้อ ใช้ตามนี้จนกว่าจะมีการเปลี่ยน

1. ระยะใช้ WGS84 geodesic (`pyproj.Geod`), เก็บข้อมูลด้วย SQLite ในโฟลเดอร์ user data (`%APPDATA%` บน Windows)
2. Timestamp ซ้ำเก็บแถวแรก และรายงานจำนวนแถวที่พิกัดขัดกัน
3. ไฟล์ที่มีหลายเรือหรือหลายเดือนให้ปฏิเสธพร้อมบอกเหตุผล
4. Spike เทียบกับจุดล่าสุดที่ยอมรับ และกันกรณีจุดแรกของไฟล์เป็นจุดเสีย
5. ต่อข้ามเดือนเฉพาะเดือนที่ติดกัน
6. ไม่เจอ polygon หรือมี Port/LQ ไม่พอ ไม่สร้าง route และแจ้งเตือน, Month mode ที่มี visit เดียวให้ติดธง
7. เรือผ่าน polygon โดยไม่มีจุดตกข้างใน ไม่นับเป็น visit
8. แก้ polygon, toggle spike หรือ import ใหม่ ผลคำนวณเดิมเป็นสถานะ stale
9. Heading 360 = 0, ค่าว่างหรือ 511 แสดง `N/A` และหมุน marker ตามทิศระหว่างจุด
10. Playback interpolate ระหว่างจุด, ช่วง gap > 2 ชม. ค้างตำแหน่งแบบจาง, Auto-Follow ตามทีละลำ
11. Date filter แสดง route ทั้งเส้นที่คาบเกี่ยวช่วงที่เลือก
12. วงกลมเก็บเป็น polygon 64 จุด, ขอบแตะกันไม่นับว่าซ้อน, แถวที่ขาด attribute หรือไม่ใช่ polygon ให้ปฏิเสธ
13. Shapefile ไม่มี `.prj` รับเมื่อพิกัดอยู่ในช่วง lat/lon พร้อมคำเตือน
14. Summary แสดงราย route และราย leg, deviation > 10% สีเหลือง และ > 25% สีแดง (ปรับได้ใน config)
15. Passphrase เริ่มต้น `changeme` เป็นแค่ประตูกันกดผิด ไม่ใช่ระบบความปลอดภัย
16. แผนที่ใช้ canvas และ simplify เส้นตามระดับ zoom ส่วนการคำนวณใช้จุดดิบเสมอ

## ความเสี่ยงที่รู้อยู่

- มีแค่ข้อมูลจำลองใน `data_mockup/` (ดู `00-mockup-expected.md`) ยังไม่มีไฟล์จริง รูปแบบจริงอาจต่างออกไป และห้าม commit ข้อมูลจริง
- ไม่กรอง jitter จุดแกว่งที่ขอบ Port/LQ จะสร้าง route สั้น ๆ จำนวนมาก
- จุดที่ใกล้ centroid ที่สุดไม่ได้อยู่ที่ centroid พอดี deviation จึงติดลบเล็กน้อยได้
- Polygon รูปเว้าอาจมี centroid อยู่นอกพื้นที่
