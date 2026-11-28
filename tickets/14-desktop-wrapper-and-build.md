# 14: Desktop wrapper และ `build.py`

**Slice:** 4 (Playback และ packaging)

**What to build:** ผู้พัฒนาที่ clone repo รันคำสั่งเดียวบน Windows แล้วได้ `VesselDistancePlayground.exe` ที่เปิดเป็นหน้าต่างแอป

**Blocked by:** 07, 10, 11, 13

**Status:** โค้ดเสร็จ รอ build และทดสอบบน Windows

- [ ] เปิดผ่าน `pywebview` และ fallback ไปเบราว์เซอร์เมื่อเปิดหน้าต่างไม่ได้ (test ด้วย pywebview จำลองผ่าน **ยังไม่ได้เปิดหน้าต่างจริง**)
- [x] `python build.py` build frontend แล้วแพ็กด้วย PyInstaller (ต้องมี Python และ Node.js) (รันผ่านบน macOS)
- [ ] `.exe` รวมข้อมูล `pyproj`, ไลบรารี `shapely` และไฟล์ frontend ครบ (ไบนารี macOS ผ่าน `--self-test` **ยังไม่ใช่ `.exe`**)
- [ ] ฐานข้อมูลและ config อยู่ใน `%APPDATA%` ไม่หายเมื่อแทนที่ `.exe` (โค้ดใช้ `%APPDATA%` **ยังไม่ได้ตรวจบน Windows**)
- [x] ปิดหน้าต่างแล้ว server หยุด, port ถูกใช้อยู่ให้เลือก port อื่น (มี test)
- [x] ระบบทำงาน offline ได้ (ตรวจด้วยไบนารี macOS โดยบล็อก tile)
- [x] README บอกวิธี build และ checklist ทดสอบบน Windows
- [ ] เจ้าของโปรเจกต์ build และทดสอบบน Windows แล้ว (ทำบน macOS ไม่ได้ ห้ามติ๊กแทน)
