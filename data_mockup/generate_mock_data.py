import os
import csv
import math
from datetime import datetime, timedelta
import shapefile  # ติดตั้งด้วยคำสั่ง: pip install pyshp

# กำหนดตำแหน่งโฟลเดอร์ให้ตรงกับที่อยู่ของไฟล์ Python นี้ (data_mockup/)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# 1. สร้าง Shapefile (WGS 84) พร้อม Attributes: Name, LocType, Name_Cal
locations = [
    {"Name": "Port_Songkhla", "LocType": "Port",     "Name_Cal": "PORT_SKL", "lat": 7.2100, "lon": 100.5800, "r": 0.02},
    {"Name": "LQ_Erawan",     "LocType": "LQ",       "Name_Cal": "LQ_ERW",   "lat": 9.1000, "lon": 101.4000, "r": 0.02},
    {"Name": "Platform_A",    "LocType": "Platform", "Name_Cal": "PLT_A",    "lat": 9.2500, "lon": 101.5500, "r": 0.015},
    {"Name": "Platform_B",    "LocType": "Platform", "Name_Cal": "PLT_B",    "lat": 9.1800, "lon": 101.7000, "r": 0.015},
]

shp_base_path = os.path.join(BASE_DIR, "locations")
w = shapefile.Writer(shp_base_path, shapeType=shapefile.POLYGON)
w.field("Name", "C", size=50)
w.field("LocType", "C", size=20)
w.field("Name_Cal", "C", size=30)

for loc in locations:
    lat, lon, r = loc["lat"], loc["lon"], loc["r"]
    poly = [[
        [lon - r, lat + r],
        [lon + r, lat + r],
        [lon + r, lat - r],
        [lon - r, lat - r],
        [lon - r, lat + r],
    ]]
    w.poly(poly)
    w.record(loc["Name"], loc["LocType"], loc["Name_Cal"])
w.close()

# สร้างไฟล์ .prj มาตรฐาน WGS 84
wgs84_prj = (
    'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",'
    'SPHEROID["WGS_1984",6378137.0,298.257223563]],'
    'PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]'
)
with open(os.path.join(BASE_DIR, "locations.prj"), "w", encoding="utf-8") as f:
    f.write(wgs84_prj)

# 2. สร้างไฟล์ CSV จำลองเส้นทางเดินเรือ (1 ลำ / 1 เดือน)
waypoints = [
    (7.1500, 100.5200, 8.0),   # Idle_first (นอก Polygon)
    (7.2100, 100.5800, 5.0),   # Port_Songkhla (Port)
    (8.1500, 101.0000, 12.5),  # กลางทะเล
    (9.1000, 101.4000, 4.0),   # LQ_Erawan (LQ)
    (9.2500, 101.5500, 3.0),   # Platform_A
    (9.1800, 101.7000, 3.5),   # Platform_B
    (9.1000, 101.4000, 4.0),   # กลับ LQ_Erawan (LQ)
    (8.1500, 101.0000, 13.0),  # กลางทะเลขากลับ
    (7.2100, 100.5800, 5.0),   # กลับ Port_Songkhla (Port)
    (7.1200, 100.5000, 6.0),   # Idle_last (นอก Polygon)
]

def calc_bearing(lat1, lon1, lat2, lon2):
    y = math.sin(math.radians(lon2 - lon1)) * math.cos(math.radians(lat2))
    x = math.cos(math.radians(lat1)) * math.sin(math.radians(lat2)) - \
        math.sin(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.cos(math.radians(lon2 - lon1))
    return round((math.degrees(math.atan2(y, x)) + 360) % 360, 1)

rows = []
t = datetime(2026, 10, 1, 6, 0, 0)  # UTC+7
steps_per_leg = 10

for i in range(len(waypoints) - 1):
    lat1, lon1, spd1 = waypoints[i]
    lat2, lon2, spd2 = waypoints[i + 1]
    hdg = calc_bearing(lat1, lon1, lat2, lon2)
    for s in range(steps_per_leg):
        frac = s / steps_per_leg
        lat = round(lat1 + (lat2 - lat1) * frac, 6)
        lon = round(lon1 + (lon2 - lon1) * frac, 6)
        spd = round(spd1 + (spd2 - spd1) * frac, 1)
        rows.append(["MV_NauticalStar", t.strftime("%Y-%m-%d %H:%M:%S"), lat, lon, spd, hdg])
        t += timedelta(minutes=30)

# เพิ่มจุดสุดท้าย
lat_end, lon_end, spd_end = waypoints[-1]
rows.append(["MV_NauticalStar", t.strftime("%Y-%m-%d %H:%M:%S"), lat_end, lon_end, spd_end, 210.0])

# แทรก Anomaly 3 จุดเพื่อทดสอบ Data Quality Gatekeeper
rows.insert(5,  list(rows[4]))  # Duplicate timestamp
rows.insert(15, ["MV_NauticalStar", "2026-10-01 13:15:00", 0.0, 0.0, 10.0, 45.0])       # Invalid (0,0)
rows.insert(25, ["MV_NauticalStar", "2026-10-01 18:15:00", 8.5000, 101.2000, 68.5, 30.0]) # Speed spike (>50 kn)

csv_path = os.path.join(BASE_DIR, "MV_NauticalStar_2026_10.csv")
with open(csv_path, "w", newline="", encoding="utf-8") as f:
    writer = csv.writer(f)
    writer.writerow(["VesselName", "Time", "Latitude", "Longitude", "Speed", "Heading"])
    writer.writerows(rows)

print(f"✅ สร้างไฟล์ตัวอย่างสำเร็จใน: {BASE_DIR}")
