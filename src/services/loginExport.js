// Export of guest logins for sharing (Admin Suite → User Master).

// Spreadsheet-safe cell: quoted, and text that a spreadsheet would run as a
// formula (=, +, -, @) is prefixed with an apostrophe.
const cell = (value) => {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

export const loginMessage = (u, portalUrl, couple) =>
  [
    `Namaste ${u.name},`,
    `Your login for ${couple}'s wedding portal:`,
    `Website: ${portalUrl}`,
    `Username: ${u.username}`,
    `Password: ${u.password || "the one you chose"}`
  ].join("\n");

/**
 * CSV of guest logins (admins are never included). Opens in Excel / Google
 * Sheets; the "Message" column is ready to paste into WhatsApp.
 */
export const buildLoginsCsv = (users, { portalUrl, couple }) => {
  const guests = users
    .filter((u) => u.role !== "admin" && u.role !== "gamemaster" && u.username)
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const header = ["Name", "Username", "Password", "Side", "Phone", "Website", "Message"];
  const rows = guests.map((u) => [
    u.name,
    u.username,
    u.password || "(chosen by guest)",
    u.side || "",
    u.phone || "",
    portalUrl,
    loginMessage(u, portalUrl, couple)
  ]);
  // The BOM lets Excel read names with accents or Kannada script correctly.
  return { csv: "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n", count: guests.length };
};
