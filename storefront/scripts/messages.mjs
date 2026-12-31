// Staff tool until the CRM exists. Run from the storefront folder:
//   npm run messages      list everything sent from the contact page, newest first
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";

const db = new DatabaseSync(join(process.env.DATA_DIR || "data", "accounts.db"));

for (const m of db.prepare("SELECT * FROM messages ORDER BY id DESC").all()) {
  const at = new Date(`${m.created_at.replace(" ", "T")}Z`).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
  const out = `${at}\n${m.name}, ${m.mobile}${m.email && `, ${m.email}`}\n${m.message}`;
  // Anyone can write these, so control characters that could act on the terminal are taken out.
  console.log(`\n${out.replace(/[^\P{Cc}\n]/gu, "").replace(/\n/g, "\n  ")}`);
}
