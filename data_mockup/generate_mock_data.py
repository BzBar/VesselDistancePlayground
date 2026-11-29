import os
import csv
import math
from datetime import datetime, timedelta
import shapefile  # ติดตั้งด้วยคำสั่ง: pip install pyshp

# กำหนดตำแหน่งโฟลเดอร์ให้ตรงกับที่อยู่ของไฟล์ Python นี้ (data_mockup/)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# Shapefile (WGS 84) พร้อม Attributes: Name, LocType, Name_Cal
locations = [
    {"Name": "Port_Songkhla", "LocType": "Port",     "Name_Cal": "PORT_SKL", "lat": 7.2100, "lon": 100.5800, "r": 0.02},
    {"Name": "LQ_Erawan",     "LocType": "LQ",       "Name_Cal": "LQ_ERW",   "lat": 9.1000, "lon": 101.4000, "r": 0.02},
    {"Name": "Platform_A",    "LocType": "Platform", "Name_Cal": "PLT_A",    "lat": 9.2500, "lon": 101.5500, "r": 0.015},
    {"Name": "Platform_B",    "LocType": "Platform", "Name_Cal": "PLT_B",    "lat": 9.1800, "lon": 101.7000, "r": 0.015},
]
PLACES = {loc["Name_Cal"]: (loc["lat"], loc["lon"]) for loc in locations}


def write_shapefile():
    shp_base_path = os.path.join(BASE_DIR, "locations")
    # ไฟล์ .dbf เก็บวันที่สร้างไว้ จึงไม่เขียนทับของเดิม (ลบไฟล์ก่อนถ้าต้องการสร้างใหม่)
    if os.path.exists(shp_base_path + ".shp"):
        return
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


def calc_bearing(lat1, lon1, lat2, lon2):
    y = math.sin(math.radians(lon2 - lon1)) * math.cos(math.radians(lat2))
    x = math.cos(math.radians(lat1)) * math.sin(math.radians(lat2)) - \
        math.sin(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.cos(math.radians(lon2 - lon1))
    return round((math.degrees(math.atan2(y, x)) + 360) % 360, 1)


def write_csv(filename, rows):
    with open(os.path.join(BASE_DIR, filename), "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["VesselName", "Time", "Latitude", "Longitude", "Speed", "Heading"])
        writer.writerows(rows)


def write_nautical_star():
    """ไฟล์ตัวอย่างเดิม (มี anomaly) test เทียบค่ากับไฟล์นี้ ห้ามเปลี่ยน"""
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

    write_csv("MV_NauticalStar_2026_10.csv", rows)


STEP = timedelta(minutes=10)


def curve(a, b, bow, cycles):
    """จุดถี่ ๆ ของเส้นโค้งจาก a ไป b: โป่งออกด้านข้าง bow เท่าของระยะตรง และส่ายเล็กน้อย cycles รอบ"""
    k = math.cos(math.radians((a[0] + b[0]) / 2))
    north, east = b[0] - a[0], (b[1] - a[1]) * k
    points = []
    for i in range(401):
        f = i / 400
        side = bow * math.sin(math.pi * f) + 0.008 * math.sin(2 * math.pi * cycles * f)
        points.append((a[0] + north * f + east * side, a[1] + (east * f - north * side) / k))
    return points


def length_nm(a, b):
    k = math.cos(math.radians((a[0] + b[0]) / 2))
    return 60 * math.hypot(b[0] - a[0], (b[1] - a[1]) * k)


def sail(path, knots):
    """ตำแหน่งทุก 10 นาทีตามเส้นทาง ด้วยความเร็วไม่เกิน knots (ไม่รวมจุดเริ่ม)"""
    done = [0.0]
    for a, b in zip(path, path[1:]):
        done.append(done[-1] + length_nm(a, b))
    count = math.ceil(done[-1] / (knots / 6))
    speed = done[-1] / count * 6
    i = 0
    for n in range(1, count + 1):
        target = done[-1] * n / count
        while i < len(path) - 2 and done[i + 1] < target:
            i += 1
        f = (target - done[i]) / (done[i + 1] - done[i])
        a, b = path[i], path[i + 1]
        yield (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f), speed


def voyage(vessel, start, origin, legs, knots=12.0):
    """origin และ legs ใช้ชื่อ Name_Cal หรือพิกัด (นอก polygon)
    legs = [(ปลายทาง, bow, จำนวนรอบที่จอด), ...]"""
    place = lambda stop: PLACES[stop] if isinstance(stop, str) else stop
    here = place(origin)
    track = [(here, 0.4)]
    for stop, bow, dwell in legs:
        there = place(stop)
        cycles = 5 if length_nm(here, there) > 40 else 1
        track += list(sail(curve(here, there, bow, cycles), knots))
        # จอด: ลอยอยู่ใกล้จุดกึ่งกลาง
        track += [((there[0] + 0.001 * math.sin(n), there[1] + 0.001 * math.cos(n)), 0.4) for n in range(1, dwell + 1)]
        here = there

    rows, heading = [], 0.0
    for n, ((lat, lon), speed) in enumerate(track):
        if n + 1 < len(track):
            heading = calc_bearing(lat, lon, *track[n + 1][0])
        time = (start + n * STEP).strftime("%Y-%m-%d %H:%M:%S")
        rows.append([vessel, time, round(lat, 6), round(lon, 6), round(speed, 1), heading])
    return rows


def write_sea_swift():
    """3 เที่ยวไปกลับ Port -> platform -> Port: เบี่ยงน้อย, ปานกลาง, มาก"""
    legs = [("PORT_SKL", 0, 12)]
    for bow, rest in ((0.06, 18), (0.24, 18), (0.42, 12)):
        # เที่ยวกลับโป่งคนละฝั่งกับเที่ยวไป
        legs += [("PLT_A", -bow, 6), ("PLT_B", bow, 6), ("PORT_SKL", -bow, rest)]
    legs.append(((7.15, 100.52), 0, 3))
    write_csv("MV_SeaSwift_2026_10.csv", voyage("MV_SeaSwift", datetime(2026, 10, 3, 6), (7.15, 100.52), legs))


def write_crew_runner():
    """รับส่งคนระหว่าง LQ กับ platform หลายรอบ"""
    legs = [("LQ_ERW", 0, 6)]
    for stops, bow in ((["PLT_A"], 0.07), (["PLT_B"], 0.25), (["PLT_A", "PLT_B"], 0.45), (["PLT_B"], 0.07)):
        legs += [(stop, bow, 3) for stop in stops]
        legs.append(("LQ_ERW", bow, 9))
    legs.append(((9.05, 101.33), 0, 3))
    write_csv("MV_CrewRunner_2026_10.csv", voyage("MV_CrewRunner", datetime(2026, 10, 5, 6), (9.05, 101.33), legs, knots=10.0))


def write_gulf_trader():
    """เที่ยวเรือคร่อมสิ้นเดือน แยกไฟล์ตามเดือน: ขากลับเข้าท่าออก 31 ต.ค. ถึง 1 พ.ย."""
    legs = [
        ("PORT_SKL", 0, 6), ("LQ_ERW", 0.05, 6), ("PLT_A", 0.25, 6), ("LQ_ERW", 0.25, 6),
        ("PORT_SKL", -0.22, 18), ("PLT_B", -0.4, 6), ("LQ_ERW", 0.06, 6), ("PORT_SKL", -0.05, 6),
        ((7.15, 100.52), 0, 3),
    ]
    rows = voyage("MV_GulfTrader", datetime(2026, 10, 31, 0), (7.15, 100.52), legs)
    for month in ("10", "11"):
        write_csv(f"MV_GulfTrader_2026_{month}.csv", [r for r in rows if r[1][5:7] == month])


def main():
    write_shapefile()
    write_nautical_star()
    write_sea_swift()
    write_crew_runner()
    write_gulf_trader()
    print(f"✅ สร้างไฟล์ตัวอย่างสำเร็จใน: {BASE_DIR}")


if __name__ == "__main__":
    main()
