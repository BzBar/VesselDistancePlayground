# 08: Spatial tagging และลำดับ visit

**Slice:** 2 (ข้อมูล polygon)

**What to build:** ผู้ใช้เห็นว่าจุดเรืออยู่ใน location ใด สัดส่วนใน polygon เทียบ At Sea และลำดับ visit ของเรือแต่ละลำ

**Blocked by:** 03, 05

**Status:** done

- [x] ทุกจุดมี `LocationName`, `LocType`, `Name_Cal` หรือ `None`
- [x] จุดใดจุดหนึ่งตกใน polygon นับเป็น visit ทันที ไม่กรอง jitter
- [x] จุดติดกันใน `Name_Cal` เดียวกันรวมเป็น visit เดียว, `A -> None -> A` เป็น 2 visit
- [x] ผ่าน polygon โดยไม่มีจุดตกข้างในไม่นับ
- [x] จุด spike ที่ถูกตัดไม่ถูกนำมาสร้าง visit
- [x] Data Quality Report มี progress bar % ใน polygon เทียบ % At Sea
- [x] เปลี่ยน polygon หรือ import ใหม่แล้ว tag อัปเดต
- [x] ใช้ spatial index และบันทึกเวลาที่ 2 ล้านจุดไว้ใน `PROGRESS.md`
- [x] จุดบนขอบหรือมุม polygon นับว่าอยู่ใน
- [x] กับ mockup: อยู่ใน polygon 15/91 (16.5%) และลำดับ `PORT_SKL, LQ_ERW, PLT_A, PLT_B, LQ_ERW, PORT_SKL`
- [x] มี test ของลำดับ visit รวมกรณี `A -> None -> A`
