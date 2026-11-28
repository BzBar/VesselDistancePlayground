# 09: คำนวณโหมด Month และตาราง Summary

**Slice:** 3 (คำนวณและสรุปผล)

**What to build:** ผู้ใช้กด "Calculate Distances" แล้วเห็น actual, segmental และ deviation ของเรือแต่ละลำต่อเดือนในแท็บ Summary

**Blocked by:** 06, 08

**Status:** ready-for-agent

- [ ] 1 route ต่อเรือต่อเดือน, `unique_fk` = `Route_{VesselName}_{YYYY}_{MM}`
- [ ] Route เริ่มที่จุดใกล้ centroid สุดของ visit แรก และจบที่จุดใกล้ centroid สุดของ visit สุดท้าย
- [ ] Actual = ผลรวม WGS84 geodesic จุดต่อจุด หน่วย Nm (1 Nm = 1,852 m)
- [ ] Segmental = ผลรวม geodesic ระหว่าง centroid ตามลำดับ visit
- [ ] Deviation Nm และ %, segmental = 0 แสดง `N/A`
- [ ] ช่องว่าง > 2 ชม. นับเป็นเส้นตรงและติดธง route, route ที่มี visit เดียวติดธง
- [ ] เรือที่ไม่เจอ polygon เลยไม่มี route และมีคำเตือน
- [ ] ปุ่ม Calculate ปิดพร้อมบอกเหตุผลเมื่อมี polygon ซ้อน
- [ ] คำนวณข้อมูลทั้งหมดโดยไม่สน filter
- [ ] ตารางแสดงราย route ขยายดูราย leg ได้ (actual, segmental, deviation) ผลรวม leg ตรงกับ route
- [ ] สีเตือน deviation > 10% เหลือง และ > 25% แดง (ปรับได้ใน config)
- [ ] Map filter เลือกตาม `unique_fk` ได้
- [ ] กับ mockup: actual 286.835, segmental 286.818, deviation 0.017 Nm และราย leg ตรงกับ `00-mockup-expected.md` (±0.01)
- [ ] ปิด toggle spike แล้วคำนวณใหม่ได้ actual 291.126, deviation 1.50%
- [ ] ค่าที่ปัดแล้วเป็นศูนย์ไม่แสดงเป็น `-0.00`
