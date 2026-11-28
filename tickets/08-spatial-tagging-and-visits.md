# 08: Spatial tagging และลำดับ visit

**Slice:** 2 (ข้อมูล polygon)

**What to build:** ผู้ใช้เห็นว่าจุดเรืออยู่ใน location ใด สัดส่วนใน polygon เทียบ At Sea และลำดับ visit ของเรือแต่ละลำ

**Blocked by:** 03, 05

**Status:** ready-for-agent

- [ ] ทุกจุดมี `LocationName`, `LocType`, `Name_Cal` หรือ `None`
- [ ] จุดใดจุดหนึ่งตกใน polygon นับเป็น visit ทันที ไม่กรอง jitter
- [ ] จุดติดกันใน `Name_Cal` เดียวกันรวมเป็น visit เดียว, `A -> None -> A` เป็น 2 visit
- [ ] ผ่าน polygon โดยไม่มีจุดตกข้างในไม่นับ
- [ ] จุด spike ที่ถูกตัดไม่ถูกนำมาสร้าง visit
- [ ] Data Quality Report มี progress bar % ใน polygon เทียบ % At Sea
- [ ] เปลี่ยน polygon หรือ import ใหม่แล้ว tag อัปเดต
- [ ] ใช้ spatial index และบันทึกเวลาที่ 2 ล้านจุดไว้ใน `PROGRESS.md`
- [ ] จุดบนขอบหรือมุม polygon นับว่าอยู่ใน
- [ ] กับ mockup: อยู่ใน polygon 15/91 (16.5%) และลำดับ `PORT_SKL, LQ_ERW, PLT_A, PLT_B, LQ_ERW, PORT_SKL`
- [ ] มี test ของลำดับ visit รวมกรณี `A -> None -> A`
