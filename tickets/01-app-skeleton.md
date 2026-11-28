# 01: โครงแอปครบวงจร

**Slice:** 1 (นำเข้าข้อมูลและเห็นเส้นทาง)

**What to build:** ผู้พัฒนารันคำสั่งเดียวแล้วเปิดแอปในเบราว์เซอร์ เห็นหน้าจอหลักที่ frontend คุยกับ backend และฐานข้อมูลได้จริง

**Blocked by:** None (can start immediately)

**Status:** done บน macOS, รอทดสอบ Windows

- [ ] คำสั่งเดียวรันแอปได้บน macOS และ Windows (macOS ผ่านแล้ว, **Windows ยังไม่ได้ทดสอบ**)
- [x] มีแท็บ Map, Admin, Summary และแผง Left Panel กว้าง 320px พับได้ มีขั้นตอน 1-2-3
- [x] แผนที่ WGS 84 สลับ basemap ได้ (Light, Dark, Satellite/Nautical) ถ้าออฟไลน์พื้นหลังว่างแต่แอปยังใช้งานได้
- [x] ธีม Modern Slate, overlay แบบ glassmorphism, ตัวเลขแบบ `tabular-nums`
- [x] ไลบรารีและฟอนต์อยู่ในแอป ไม่โหลดจาก CDN
- [x] มี onboarding card ตอนยังไม่มีข้อมูล และระบบ toast
- [x] ฐานข้อมูล SQLite สร้างในโฟลเดอร์ user data และมี endpoint ตรวจสถานะที่หน้าเว็บเรียกใช้
- [x] มีไฟล์ config
- [x] คำสั่ง test ของ backend และ frontend รันผ่าน
- [x] `.gitignore` กันไฟล์ข้อมูลจริงและฐานข้อมูล แต่ยังเก็บ `data_mockup/` ไว้เป็น fixture
- [x] dependency ของ Python มี `pyshp` (สคริปต์ mockup ใช้ด้วย)
