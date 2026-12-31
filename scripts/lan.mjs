// Prints the addresses of the storefront and the CRM for this PC, and of the CRM for a phone, with a QR code.
// Usage: node scripts/lan.mjs <CRM port> <storefront port>
import { spawnSync } from "node:child_process";
import { createSocket } from "node:dgram";
import { createRequire } from "node:module";

const qrcode = createRequire(new URL("../frontend/package.json", import.meta.url))("qrcode-terminal");
const [port, storePort] = process.argv.slice(2);

console.log(`\n  Store:  http://localhost:${storePort}/\n  CRM:    http://localhost:${port}/crm/\n`);

// Connecting a UDP socket sends nothing. It only shows which network card leads outside,
// so virtual cards (WSL, VPN, VirtualBox) are not picked by mistake.
const socket = createSocket("udp4");
socket.on("error", () => console.log("  Phone:  not available (this PC is not on a network)"));
socket.connect(53, "8.8.8.8", () => {
  const { address } = socket.address();
  const phone = `http://${address}:${port}/crm/`;
  socket.close();
  console.log(`  Phone, on the same Wi-Fi:\n  CRM:    ${phone}\n`);
  qrcode.generate(phone, { small: true });

  // the firewall rule is for private networks only
  const ask = `(Get-NetConnectionProfile -InterfaceIndex (Get-NetIPAddress -IPAddress ${address}).InterfaceIndex).NetworkCategory`;
  const { stdout } = spawnSync("powershell", ["-NoProfile", "-Command", ask], { encoding: "utf8", windowsHide: true });
  if (stdout?.trim() === "Public") {
    console.log("  NOTE: Windows treats this network as Public, so it blocks the phone.");
    console.log("  If it is your own, set it to Private: Settings, Network & Internet, Properties.");
  }
});
