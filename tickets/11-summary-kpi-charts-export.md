# 11: KPI, กราฟ, export และสถานะ stale

**Slice:** 3 (คำนวณและสรุปผล)

**What to build:** ผู้บริหารเห็นภาพรวมจากการ์ดและกราฟ ส่งออกตารางได้ และรู้เมื่อผลลัพธ์เก่า

**Blocked by:** 09

**Status:** done

- [x] การ์ด KPI: จำนวน route, actual รวม, segmental รวม, deviation รวม, deviation % เฉลี่ย (ไม่รวม `N/A`)
- [x] กราฟเทียบ actual กับ segmental ต่อ route และต่อเรือ
- [x] Filter เรือ/route/วันที่ มีผลกับตาราง การ์ด กราฟ และ export
- [x] Export ตารางเป็น CSV (ราย route และราย leg)
- [x] แก้ polygon, toggle spike หรือ import ใหม่ ผลเดิมขึ้นป้าย stale จนกว่าจะคำนวณใหม่
