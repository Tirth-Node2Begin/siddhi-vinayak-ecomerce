import { db } from "./db";

export type Message = { name: string; mobile: string; email: string; message: string };

/**
 * False when too many came in during the last hour: 5 from one number, 100 in all.
 * ponytail: a flood of made-up numbers also shuts out real people for that hour. Limit by IP once the host's proxy is known.
 */
export function saveMessage(m: Message) {
  const sent = db().prepare("SELECT count(*) AS total, coalesce(sum(mobile = ?), 0) AS mine FROM messages WHERE created_at > datetime('now', '-1 hour')").get(m.mobile)!;
  if (Number(sent.mine) >= 5 || Number(sent.total) >= 100) return false;
  db().prepare("INSERT INTO messages (name, mobile, email, message) VALUES (?, ?, ?, ?)").run(m.name, m.mobile, m.email, m.message);
  return true;
}
