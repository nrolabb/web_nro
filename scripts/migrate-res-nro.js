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
    console.log('Đã khởi tạo thành công các bảng: res_sale, res_cart, res_purchase.');
  } finally {
    await db.end();
  }
}

main().catch(err => {
  console.error('Lỗi migrate Res NRO:', err.message);
  process.exitCode = 1;
});
