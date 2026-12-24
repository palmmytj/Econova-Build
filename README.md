# ECO NOVA Build
เว็บออกแบบ 3 มิติสำหรับโรงงาน บ้าน อาคาร และห้องคลีนรูม ที่ build.econovaengineer.com
เป็นเว็บ static ไม่มีขั้นตอน build เปิดด้วย GitHub Pages ได้ทันที (โครงเดียวกับ Airflow)

| ไฟล์ | หน้าที่ |
|---|---|
| index.html | หน้าจอ เข้าสู่ระบบ บันทึก แชร์ นำเข้า ดาวน์โหลด |
| lib.js | คลังผนัง อุปกรณ์ ท่อ และชนิดห้อง |
| models.js | รูปทรงอุปกรณ์ 3 มิติ และรูปในรายการเลือก |
| catalog.js | อุปกรณ์เพิ่มเติม หมวดหมู่ และแบบประตูหน้าต่าง |
| catalog2.js, catalog3.js | อุปกรณ์ชุดขยาย (โคมไฟ โครงสร้าง เครื่องจักร ฯลฯ) |
| openings.js | ผนัง ประตู หน้าต่าง และผิวพื้น |
| app.js | ตัวแก้ไขโมเดล 3 มิติ |
| light.js | กลางวัน/กลางคืน และแผนที่ความสว่าง (lux) |
| mep.js | วางผังไฟฟ้า (MDB, DB, MCCB, รางไฟ) ประปา และตรวจจุดชน |
| agent.js | Agent วิเคราะห์และออกแบบ (ทำงานในเครื่อง ไม่มีค่า API) |
| report.js | Report วัสดุ, Single Line, ตารางโหลด |
| sheets.js | PDF ชุดแบบ (ปก แปลน รูปด้าน ตารางอุปกรณ์ รายการวัสดุ) |
| io.js, cad-worker.js, vendor/ | นำเข้าและส่งออก PDF, DWG, SKP |

ข้อมูลอยู่ใน Supabase: ตาราง build_projects, build_access, build_library (เปิด RLS) ใช้บัญชีเดียวกับระบบเบิกน้ำมัน

ผลคำนวณเป็นค่าเบื้องต้น ต้องให้วิศวกรผู้มีใบอนุญาตตรวจก่อนใช้ก่อสร้าง

ไลบรารี: three.js, supabase-js, pdf.js, libredwg-web (GPL), acad-ts (MIT), openskp (MIT)
