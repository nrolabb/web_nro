const path = require('path');
const fs = require('fs-extra');
const mysql = require('mysql2/promise');

async function main() {
  const config = require('../config');
  const sqlFile = path.join(__dirname, '..', 'sql', 'res_nro.sql');
  const rawSql = await fs.readFile(sqlFile, 'utf8');
  const statements = rawSql
    .split(/;\s*(?:\r?\n|$)/)
    .map(s => s.trim())
    .filter(Boolean);

  const db = await mysql.createConnection(config.database);
  try {
    for (const stmt of statements) {
      await db.query(stmt);
    }
    // Chuẩn hóa và chuyển cột category sang ENUM cố định nếu bảng đã tồn tại trước đó
    await db.query("UPDATE res_sale SET category = 'skin' WHERE LOWER(TRIM(category)) = 'cai-trang'");
    await db.query("UPDATE res_sale SET category = 'effect' WHERE LOWER(TRIM(category)) = 'hieu-ung'");
    await db.query("UPDATE res_sale SET category = 'khac' WHERE LOWER(TRIM(category)) NOT IN ('skin', 'aura', 'pet', 'effect', 'khac') OR category IS NULL");
    await db.query("ALTER TABLE res_sale MODIFY COLUMN category ENUM('skin', 'aura', 'pet', 'effect', 'khac') NOT NULL DEFAULT 'khac' COMMENT 'Phân loại: skin, aura, pet, effect, khac'");
    console.log('Đã khởi tạo và cập nhật ENUM category thành công cho các bảng: res_sale, res_cart, res_purchase.');
  } finally {
    await db.end();
  }
}

main().catch(err => {
  console.error('Lỗi migrate Res NRO:', err.message);
  process.exitCode = 1;
});
