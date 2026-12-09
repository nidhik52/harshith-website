// Login cards to share in a WhatsApp group: a "How to log in" card followed
// by sheets of guest logins (name, username, password), drawn on a canvas in
// the portal's navy-and-gold style. Portrait 1080×1350 (4:5) suits WhatsApp.

export const CARD_W = 1080;
export const CARD_H = 1350;
export const ROWS_PER_SHEET = 12;

const GOLD = ["#fff1c1", "#f2d27a", "#d4af37", "#a8801f"];
const SERIF = '"Playfair Display", Georgia, serif';
const ITALIC = '"Cormorant Garamond", Georgia, serif';
const SANS = 'Montserrat, "Helvetica Neue", Arial, sans-serif';
const MONO = '"SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace';

/** Guests whose password the site knows (admins never), sorted by name. */
export const cardGuests = (users) =>
  users
    .filter((u) => u.role !== "admin" && u.role !== "gamemaster" && u.username && u.password)
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));

/** Guests who chose their own password (the site can't show it), so they are left off the images. */
export const guestsWithOwnPassword = (users) =>
  users.filter((u) => u.role !== "admin" && u.role !== "gamemaster" && u.username && !u.password).sort((a, b) => String(a.name).localeCompare(String(b.name)));

/** Guests split into sheets of ROWS_PER_SHEET. */
export const loginSheets = (users) => {
  const guests = cardGuests(users);
  const sheets = [];
  for (let i = 0; i < guests.length; i += ROWS_PER_SHEET) sheets.push(guests.slice(i, i + ROWS_PER_SHEET));
  return sheets;
};

export const siteHost = (url) => String(url || "").replace(/^https?:\/\//, "").replace(/\/$/, "");

const goldFill = (ctx, y0, y1) => {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  GOLD.forEach((c, i) => g.addColorStop(i / (GOLD.length - 1), c));
  return g;
};

const fit = (ctx, text, maxWidth) => {
  let t = String(text ?? "");
  if (ctx.measureText(t).width <= maxWidth) return t;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
};

const roundRect = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

// Navy background, soft blue and green glows, double gold frame, header.
const drawFrame = (ctx, { logo, couple, subtitle }) => {
  const bg = ctx.createLinearGradient(0, 0, 0, CARD_H);
  bg.addColorStop(0, "#071526");
  bg.addColorStop(1, "#040b14");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  for (const [x, y, c] of [[0, 0, "rgba(15,76,129,0.45)"], [CARD_W, CARD_H, "rgba(46,111,64,0.35)"]]) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 700);
    glow.addColorStop(0, c);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
  }
  ctx.strokeStyle = "rgba(212,175,55,0.75)";
  ctx.lineWidth = 3;
  roundRect(ctx, 28, 28, CARD_W - 56, CARD_H - 56, 34);
  ctx.stroke();
  ctx.strokeStyle = "rgba(212,175,55,0.3)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, 42, 42, CARD_W - 84, CARD_H - 84, 26);
  ctx.stroke();

  let y = 80;
  if (logo) {
    const s = 128;
    ctx.save();
    ctx.beginPath();
    ctx.arc(CARD_W / 2, y + s / 2, s / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, CARD_W / 2 - s / 2, y, s, s);
    ctx.restore();
    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(CARD_W / 2, y + s / 2, s / 2, 0, Math.PI * 2);
    ctx.stroke();
    y += s + 26;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 66px ${SERIF}`;
  ctx.fillStyle = goldFill(ctx, y, y + 70);
  ctx.fillText(couple, CARD_W / 2, y + 58);
  y += 100;
  ctx.font = `italic 500 38px ${ITALIC}`;
  ctx.fillStyle = "#e8d9a8";
  ctx.fillText(subtitle, CARD_W / 2, y);
  y += 30;
  const rule = ctx.createLinearGradient(CARD_W / 2 - 150, 0, CARD_W / 2 + 150, 0);
  rule.addColorStop(0, "rgba(212,175,55,0)");
  rule.addColorStop(0.5, "#d4af37");
  rule.addColorStop(1, "rgba(212,175,55,0)");
  ctx.fillStyle = rule;
  ctx.fillRect(CARD_W / 2 - 150, y, 300, 2);
  return y + 40;
};

const drawFooter = (ctx, text) => {
  ctx.textAlign = "center";
  ctx.font = `500 26px ${SANS}`;
  ctx.fillStyle = "rgba(232,217,168,0.8)";
  ctx.fillText(text, CARD_W / 2, CARD_H - 74);
};

/** The 3-step "How to log in" card. */
export const drawHowToCard = (ctx, { logo, couple, portalUrl, dateLine }) => {
  let y = drawFrame(ctx, { logo, couple, subtitle: "How to log in to our wedding website" });
  const host = siteHost(portalUrl);
  const steps = [
    ["Open the wedding website", host],
    ["Find your name in the list", "Type your username and password"],
    ["Tap “Enter Wedding Portal”", "Explore the ceremonies, photos and games"]
  ];
  y += 20;
  steps.forEach(([title, detail], i) => {
    const x = 96;
    const h = 210;
    ctx.fillStyle = "rgba(15,23,42,0.78)";
    roundRect(ctx, x, y, CARD_W - 2 * x, h, 28);
    ctx.fill();
    ctx.strokeStyle = "rgba(212,175,55,0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();
    // number badge
    ctx.beginPath();
    ctx.arc(x + 92, y + h / 2, 52, 0, Math.PI * 2);
    ctx.fillStyle = goldFill(ctx, y + h / 2 - 52, y + h / 2 + 52);
    ctx.fill();
    ctx.fillStyle = "#071526";
    ctx.textAlign = "center";
    ctx.font = `700 58px ${SERIF}`;
    ctx.fillText(String(i + 1), x + 92, y + h / 2 + 20);
    // text
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 42px ${SERIF}`;
    ctx.fillText(fit(ctx, title, CARD_W - 2 * x - 200), x + 176, y + 92);
    ctx.font = i === 0 ? `700 36px ${MONO}` : `500 31px ${SANS}`;
    ctx.fillStyle = i === 0 ? "#f2d27a" : "#cbd5e1";
    ctx.fillText(fit(ctx, detail, CARD_W - 2 * x - 200), x + 176, y + 148);
    y += h + 34;
  });
  ctx.textAlign = "center";
  ctx.font = `italic 500 34px ${ITALIC}`;
  ctx.fillStyle = "#e8d9a8";
  ctx.fillText("Your login details are in the next images.", CARD_W / 2, y + 40);
  drawFooter(ctx, dateLine || host);
};

// Fonts for the three columns at a given size.
const sheetFonts = (size) => [`600 ${size}px ${SANS}`, `700 ${size}px ${MONO}`, `700 ${size}px ${MONO}`];

/**
 * Column layout for one sheet: every name, username and password must be
 * shown in full, so the text size is lowered until the widest entry of each
 * column fits, and the columns are as wide as their widest entry.
 */
export const sheetLayout = (ctx, guests, { left, right, gap = 34, maxSize = 32, minSize = 14 } = {}) => {
  const values = guests.map((g) => [String(g.name ?? ""), String(g.username ?? ""), String(g.password ?? "")]);
  const headers = ["NAME", "USERNAME", "PASSWORD"];
  const widthsAt = (size) =>
    sheetFonts(size).map((font, c) => {
      ctx.font = font;
      return Math.max(...values.map((v) => ctx.measureText(v[c]).width), 0);
    });
  const available = right - left - 2 * gap;
  let size = maxSize;
  let widths = widthsAt(size);
  while (size > minSize && widths.reduce((a, b) => a + b, 0) > available) {
    size -= 1;
    widths = widthsAt(size);
  }
  ctx.font = `700 25px ${SANS}`;
  widths = widths.map((w, c) => Math.max(w, ctx.measureText(headers[c]).width));
  // Share any spare room evenly between the gaps so the columns spread across the row.
  const spare = Math.max(0, available - widths.reduce((a, b) => a + b, 0));
  const g = gap + spare / 2;
  const cols = [left, left + widths[0] + g, left + widths[0] + widths[1] + 2 * g];
  return { size, cols, widths, fonts: sheetFonts(size) };
};

/** One sheet of logins. */
export const drawLoginSheet = (ctx, { logo, couple, portalUrl, guests, page, pages }) => {
  let y = drawFrame(ctx, { logo, couple, subtitle: `Wedding website logins · ${page} of ${pages}` });
  const x0 = 70;
  const x1 = CARD_W - 70;
  const { cols, widths, fonts } = sheetLayout(ctx, guests, { left: x0 + 26, right: x1 - 22 });
  ctx.textAlign = "left";
  ctx.font = `700 25px ${SANS}`;
  ctx.fillStyle = "#d4af37";
  ["NAME", "USERNAME", "PASSWORD"].forEach((h, i) => ctx.fillText(h, cols[i], y + 6));
  y += 26;
  const rowH = 64;
  guests.forEach((g, i) => {
    const top = y + i * rowH;
    if (i % 2 === 0) {
      ctx.fillStyle = "rgba(15,23,42,0.72)";
      roundRect(ctx, x0, top, x1 - x0, rowH - 6, 14);
      ctx.fill();
    }
    const mid = top + rowH / 2 + 7;
    // fit() only trims text if it is still wider than its column at the smallest size.
    ctx.font = fonts[0];
    ctx.fillStyle = "#ffffff";
    ctx.fillText(fit(ctx, g.name, widths[0] + 1), cols[0], mid);
    ctx.font = fonts[1];
    ctx.fillStyle = "#f2d27a";
    ctx.fillText(fit(ctx, g.username, widths[1] + 1), cols[1], mid);
    ctx.font = fonts[2];
    ctx.fillStyle = "#a7f3d0";
    ctx.fillText(fit(ctx, g.password, widths[2] + 1), cols[2], mid);
  });
  drawFooter(ctx, `Log in at ${siteHost(portalUrl)}`);
};

const loadImage = (src) =>
  new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));

/**
 * Renders the cards in the browser. Returns [{ name, blob, url }] – the
 * how-to card first, then the login sheets.
 */
export const renderLoginCards = async ({ users, portalUrl, couple, dateLine, logoUrl = "/wedding-logo.png" }) => {
  if (document.fonts?.load) {
    await Promise.all(
      [`700 66px "Playfair Display"`, `italic 500 38px "Cormorant Garamond"`, `600 32px Montserrat`, `700 25px Montserrat`].map((f) =>
        document.fonts.load(f).catch(() => null)
      )
    );
  }
  const logo = await loadImage(logoUrl);
  const sheets = loginSheets(users);
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  const out = [];
  const add = async (name) => {
    const blob = await toBlob(canvas);
    out.push({ name, blob, url: URL.createObjectURL(blob) });
  };
  drawHowToCard(ctx, { logo, couple, portalUrl, dateLine });
  await add("01-how-to-log-in.png");
  for (const [i, guests] of sheets.entries()) {
    ctx.clearRect(0, 0, CARD_W, CARD_H);
    drawLoginSheet(ctx, { logo, couple, portalUrl, guests, page: i + 1, pages: sheets.length });
    await add(`${String(i + 2).padStart(2, "0")}-logins-${i + 1}-of-${sheets.length}.png`);
  }
  return out;
};
