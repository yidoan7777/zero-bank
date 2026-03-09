/**
 * Script một lần: set số dư 20.000.000 VNĐ cho tất cả tài khoản đang có.
 * Chạy từ thư mục gốc dự án: node scripts/set-balance-20m.js
 */

const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

const dataDir = path.join(process.cwd(), "data");
const dbPath = path.join(dataDir, "banking.db");

if (!fs.existsSync(dbPath)) {
  console.error("Không tìm thấy file database:", dbPath);
  process.exit(1);
}

const db = new Database(dbPath);
const info = db.prepare("UPDATE users SET balance = 20000000").run();
console.log("Đã cập nhật số dư 20.000.000 VNĐ cho", info.changes, "tài khoản.");
db.close();
