# 10: โหมด Port-Port และ LQ-LQ

**Slice:** 3 (คำนวณและสรุปผล)

**What to build:** ผู้ใช้เลือกโหมดแล้วได้หลาย trip ต่อเรือ แบ่งตามการ visit Port หรือ LQ

**Blocked by:** 09

**Status:** done

- [x] Segmented control: `Month` (ค่าเริ่มต้น), `Port-Port`, `LQ-LQ`
- [x] แบ่ง trip ระหว่าง visit ติดกันของ `LocType == "Port"` หรือ `"LQ"` (ไม่สนตัวพิมพ์เล็กใหญ่)
- [x] `Port1 -> A -> B -> C -> D -> B -> C -> D -> Port2 -> E -> F -> Port1` ได้ 2 trip ตาม `claude.md`
- [x] `Port1 -> None -> Port1` ได้ trip ที่ segmental = 0 และ % เป็น `N/A`
- [x] จุดตัดคือจุดใกล้ centroid สุดของ visit นั้น trip ติดกันใช้จุดตัดร่วมกัน ระยะไม่หายและไม่นับซ้ำ
- [x] ตัดข้อมูลก่อน Port/LQ แรกและหลังอันสุดท้าย
- [x] ต่อข้อมูลข้ามเดือนที่ติดกันของเรือเดียวกัน trip เป็นของเดือนที่ออกเดินทาง ถ้าเดือนขาดไม่ต่อ
- [x] `unique_fk` = `Route_{VesselName}_{YYYY}_{MM}_Port_{Seq}` หรือ `..._LQ_{Seq}`
- [x] มี Port/LQ น้อยกว่า 2 visit ไม่สร้าง trip และมีคำเตือน
- [x] กับ mockup: Port-Port ได้ 1 trip (286.835 / 286.818), LQ-LQ ได้ 1 trip (40.897 / 40.897)
- [x] มี test ครอบคลุมทุกข้อด้านบน โดยสร้าง fixture เพิ่มสำหรับหลาย trip, ข้ามเดือน และ round trip
