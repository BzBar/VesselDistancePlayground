# 13: HUD, trail และ Auto-Follow

**Slice:** 4 (Playback และ packaging)

**What to build:** ระหว่าง playback ผู้ใช้อ่านข้อมูลสดของเรือ เห็นเส้นที่วิ่งผ่านแล้ว และให้กล้องตามเรือได้

**Blocked by:** 12, 08

**Status:** done

- [x] HUD แสดง `VesselName`, เวลา (UTC+7), speed (kn), heading (°), Lat/Lon และ Current Zone (ชื่อ polygon หรือ `At Sea`)
- [x] ตัวเลขใช้ `tabular-nums` ไม่ขยับระหว่างเล่น, heading ที่ว่างแสดง `N/A`
- [x] เส้นในช่วง interval เด่น ส่วนที่เหลือของวันจางมาก (ทำใน ticket 12 แล้ว ให้ตรวจร่วมกับหลายเรือ)
- [x] ปุ่ม Auto-Follow ล็อกกล้องกับเรือที่เลือกทีละลำ
- [x] เล่นหลายลำพร้อมกันแล้วยังลื่น
