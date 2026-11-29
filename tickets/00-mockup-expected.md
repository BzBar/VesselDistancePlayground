# เฉลยจาก `data_mockup/`

ใช้เป็น fixture ของ test ตัวเลขคำนวณแยกจากโค้ดแอป (WGS84 Vincenty) ตามกฎใน `00-decisions.md` เทียบด้วยค่าคลาดเคลื่อน ±0.01 Nm

ห้ามรัน `generate_mock_data.py` ระหว่าง test เพราะจะเขียนทับไฟล์ CSV (สคริปต์ไม่เขียนทับ `locations.*` ที่มีอยู่แล้ว)

## Telemetry: `MV_NauticalStar_2026_10.csv`

UTF-8, comma, เวลา `YYYY-MM-DD HH:mm:ss`, เรือ `MV_NauticalStar`, ช่วง 2026-10-01 06:00 ถึง 2026-10-03 03:00

| รายการ | ค่า |
|---|---|
| แถวข้อมูล | 94 |
| แถวไม่เรียงตามเวลา (ต้อง sort) | มี |
| Timestamp ซ้ำ (2026-10-01 08:00, พิกัดตรงกัน) | 1 |
| พิกัด `(0,0)` (2026-10-01 13:15) | 1 |
| Spike (2026-10-01 18:15, reported 68.5 kn, implied สูงสุด 29.9 kn) | 1 |
| แถวที่เก็บ เมื่อตัด spike | 91 |
| Gap > 2 ชม. | 0 |

## Polygon: `locations.shp` (มี `.prj` WGS 84, ไม่มี `.cpg`)

| Name | LocType | Name_Cal | centroid (lat, lon) | ครึ่งด้าน (องศา) |
|---|---|---|---|---|
| Port_Songkhla | Port | PORT_SKL | 7.21, 100.58 | 0.02 |
| LQ_Erawan | LQ | LQ_ERW | 9.10, 101.40 | 0.02 |
| Platform_A | Platform | PLT_A | 9.25, 101.55 | 0.015 |
| Platform_B | Platform | PLT_B | 9.18, 101.70 | 0.015 |

ไม่มี polygon ซ้อนกัน

## Spatial tagging (ตัด spike)

- อยู่ใน polygon 15 จาก 91 จุด (16.5%)
- จุด 2026-10-02 01:30 `(9.235, 101.535)` อยู่ตรงมุมของ PLT_A พอดี **ขอบนับว่าอยู่ใน** (ใช้ `covers`/`intersects` ไม่ใช่ `contains` ซึ่งจะได้ 14)

| ลำดับ visit | จำนวนจุด | ช่วงเวลา | จุดใกล้ centroid สุด |
|---|---|---|---|
| PORT_SKL | 4 | 10-01 09:30 ถึง 11:00 | 10-01 11:00 |
| LQ_ERW | 2 | 10-01 21:00 ถึง 21:30 | 10-01 21:00 |
| PLT_A | 3 | 10-02 01:30 ถึง 02:30 | 10-02 02:00 |
| PLT_B | 2 | 10-02 06:30 ถึง 07:00 | 10-02 07:00 |
| LQ_ERW | 1 | 10-02 12:00 | 10-02 12:00 |
| PORT_SKL | 3 | 10-02 22:00 ถึง 23:00 | 10-02 22:00 |

## Month mode (1 route: `Route_MV_NauticalStar_2026_10`)

10-01 11:00 ถึง 10-02 22:00

| Leg | Actual | Segmental | Deviation | % |
|---|---|---|---|---|
| PORT_SKL -> LQ_ERW | 122.969 | 122.960 | 0.009 | 0.01 |
| LQ_ERW -> PLT_A | 12.629 | 12.629 | 0.000 | 0.00 |
| PLT_A -> PLT_B | 9.833 | 9.833 | 0.000 | 0.00 |
| PLT_B -> LQ_ERW | 18.435 | 18.435 | 0.000 | 0.00 |
| LQ_ERW -> PORT_SKL | 122.969 | 122.960 | 0.009 | 0.01 |
| **รวม** | **286.835** | **286.818** | **0.017** | **0.01** |

เมื่อปิด toggle ตัด spike: actual 291.126, deviation 4.308 (1.50%), อยู่ใน polygon 15 จาก 92 จุด

## Port-Port mode

1 trip `Route_MV_NauticalStar_2026_10_Port_1` ตัวเลขเท่ากับ Month mode

## LQ-LQ mode

1 trip `Route_MV_NauticalStar_2026_10_LQ_1`, 10-01 21:00 ถึง 10-02 12:00, LQ_ERW -> PLT_A -> PLT_B -> LQ_ERW, actual 40.897, segmental 40.897, deviation 0.000

## เรือจำลองเพิ่มเติม

ตำแหน่งทุก 10 นาที, เส้นโค้งและส่าย, ความเร็วไม่เกิน 12 kn, ไม่มีแถวถูกตัด ไม่มี spike และไม่มี gap, ใช้ polygon ชุดเดียวกัน (test: `backend/tests/test_mock_vessels.py`)

| ไฟล์ | แถว | สถานการณ์ | Month | Port-Port | LQ-LQ |
|---|---|---|---|---|---|
| `MV_SeaSwift_2026_10.csv` | 604 | Port -> PLT_A -> PLT_B -> Port 3 เที่ยว | 1 | 3 | 0 (เตือน) |
| `MV_CrewRunner_2026_10.csv` | 171 | รับส่ง LQ <-> platform | 1 | 0 (เตือน) | 4 |
| `MV_GulfTrader_2026_10.csv` | 144 | เที่ยวคร่อมสิ้นเดือน | 1 | 2 (รวมสองไฟล์) | 2 (รวมสองไฟล์) |
| `MV_GulfTrader_2026_11.csv` | 241 | ส่วนต่อจากไฟล์ ต.ค. | 1 | | |

`unique_fk` ด้านล่างตัด `Route_MV_` ออก ระยะเป็น Nm ตรวจซ้ำด้วยสคริปต์ Vincenty ที่ไม่ใช้โค้ดแอป ตรงกันทุกค่าถึง 3 ตำแหน่ง

| โหมด | Route | Visit | Actual | Segmental | Deviation % |
|---|---|---|---|---|---|
| Month | CrewRunner_2026_10 | LQ A LQ B LQ A B LQ B LQ | 164.228 | 139.893 | 17.39 |
| Month | GulfTrader_2026_10 | PORT LQ A LQ | 155.377 | 148.218 | 4.83 |
| Month | GulfTrader_2026_11 | PORT B LQ PORT | 325.945 | 276.599 | 17.84 |
| Month | SeaSwift_2026_10 | PORT A B PORT A B PORT A B PORT | 990.304 | 839.511 | 17.96 |
| Port-Port | GulfTrader_2026_10_Port_1 (ออก 31 ต.ค. ถึง 1 พ.ย.) | PORT LQ A LQ PORT | 293.781 | 271.178 | 8.33 |
| Port-Port | GulfTrader_2026_11_Port_1 | PORT B LQ PORT | 325.945 | 276.599 | 17.84 |
| Port-Port | SeaSwift_2026_10_Port_1 | PORT A B PORT | 287.732 | 279.837 | 2.82 |
| Port-Port | SeaSwift_2026_10_Port_2 | PORT A B PORT | 321.069 | 279.837 | 14.73 |
| Port-Port | SeaSwift_2026_10_Port_3 | PORT A B PORT | 381.503 | 279.837 | 36.33 |
| LQ-LQ | CrewRunner_2026_10_LQ_1 | LQ A LQ | 26.055 | 25.257 | 3.16 |
| LQ-LQ | CrewRunner_2026_10_LQ_2 | LQ B LQ | 42.638 | 36.869 | 15.65 |
| LQ-LQ | CrewRunner_2026_10_LQ_3 | LQ A B LQ | 57.530 | 40.897 | 40.67 |
| LQ-LQ | CrewRunner_2026_10_LQ_4 | LQ B LQ | 38.004 | 36.869 | 3.08 |
| LQ-LQ | GulfTrader_2026_10_LQ_1 | LQ A LQ | 29.445 | 25.257 | 16.58 |
| LQ-LQ | GulfTrader_2026_10_LQ_2 (ออก 31 ต.ค. ถึง 2 พ.ย.) | LQ PORT B LQ | 338.430 | 276.599 | 22.35 |

เมื่อ import ร่วมกับ `MV_NauticalStar` จะมี route ของ NauticalStar เพิ่มตามหัวข้อด้านบน

## กรณีที่ mockup ไม่ครอบคลุม (ticket ต้องสร้าง fixture เอง)

- `A -> None -> A` และ trip Port เดิมไปกลับโดยไม่ผ่านที่อื่น (segmental 0, % `N/A`)
- (หลาย trip และ trip ข้ามเดือน มีในเรือจำลองเพิ่มเติมแล้ว)
- Gap > 2 ชม.
- Spike ที่ implied speed > 50 แต่ reported ปกติ และจุดแรกของไฟล์เป็นจุดเสีย
- Delimiter tab/semicolon, cp874, `DD/MM/YYYY`, เวลาที่มี offset, ไฟล์หลายเรือหรือหลายเดือน
- Polygon ซ้อนกัน, `Name_Cal` ซ้ำ, attribute ขาด, CRS อื่น, ไม่มี `.prj`, ชื่อภาษาไทย
- ข้อมูล 2 ล้านจุด และหลายเรือพร้อมกัน
