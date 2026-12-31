// Staff tool until the CRM exists. Run from the storefront folder:
//   npm run orders                                     list all orders
//   npm run orders -- SV-1001 confirmed "Rs 12,400"    move an order on, with an optional note the buyer sees
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";

const STATUSES = ["placed", "confirmed", "packed", "dispatched", "delivered", "cancelled"];
const [number, status, note] = process.argv.slice(2);
const db = new DatabaseSync(join(process.env.DATA_DIR || "data", "accounts.db"));

if (!number) {
  for (const o of db.prepare("SELECT o.*, u.name, u.email FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC").all()) {
    const a = JSON.parse(o.address);
    console.log(`\nSV-${1000 + o.id}  ${o.status}  ${JSON.parse(o.log)[0].at}\n  ${o.name}, ${o.email}\n  Deliver to: ${a.name}, ${a.mobile}, ${a.line}, ${a.city}, ${a.state} ${a.pincode}`);
    if (o.gstin) console.log(`  Bill to: ${o.business}, ${o.gstin}`);
    for (const i of JSON.parse(o.items)) console.log(`  ${i.qty} x ${i.name}${i.note ? ` (${i.note})` : ""}`);
    if (o.note) console.log(`  Note: ${o.note}`);
  }
} else {
  const id = Number(number.replace(/^SV-/i, "")) - 1000;
  const order = db.prepare("SELECT status, log FROM orders WHERE id = ?").get(id);
  const from = STATUSES.indexOf(order?.status);
  const to = STATUSES.indexOf(status);
  // One step forward at a time, or cancel before dispatch (info.md 5.5).
  if (!order || !(status === "cancelled" ? from < 3 : from < 4 && to === from + 1)) {
    console.error(order ? `${number} is "${order.status}". It can't become "${status}".` : `No order ${number}.`);
    process.exit(1);
  }
  const log = [...JSON.parse(order.log), { status, at: new Date().toISOString(), ...(note && { note }) }];
  db.prepare("UPDATE orders SET status = ?, log = ? WHERE id = ?").run(status, JSON.stringify(log), id);
  console.log(`${number} is now ${status}.`);
}
