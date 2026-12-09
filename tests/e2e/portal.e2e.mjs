// End-to-end test: real Chromium against the Vite dev server + Firebase emulators.
// Run via `npm run test:e2e` (starts emulators and the dev server).
import { createRequire } from "node:module";
// Playwright may be installed globally (resolved through NODE_PATH) or locally.
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:5199";
const PROJECT = process.env.E2E_PROJECT || "demo-harshith-nidhi";
const DATABASE = process.env.E2E_DATABASE || "(default)";
const AUTH = "http://127.0.0.1:9099";
const ADMIN = { email: "e2e-admin@example.com", password: "admin-pass-123" };
const GUEST = { username: "guest_e2e", password: "vivah-e2e-1" };
const SHOTS = process.env.E2E_SCREENSHOT_DIR || "test-results/e2e";
mkdirSync(SHOTS, { recursive: true });

const results = [];
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const axeReport = [];
const runAxe = async (page, label) => {
  await page.addScriptTag({ content: axeSource });
  const res = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] }, resultTypes: ["violations"] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, sample: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) }));
  });
  axeReport.push({ page: label, violations: res });
  const summary = res.map((v) => `${v.impact}:${v.id}(${v.nodes})`).join(", ") || "none";
  console.log(`    a11y [${label}] ${summary}`);
  return res;
};
const step = async (name, fn) => {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - started });
    console.log(`  ✓ ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error: error.message });
    console.log(`  ✗ ${name}\n    ${error.message.split("\n").join("\n    ")}`);
    throw error;
  }
};

const createVerifiedAdmin = async () => {
  await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/${DATABASE}/documents`, { method: "DELETE" });
  const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...ADMIN, returnSecureToken: true })
  });
  const { localId } = await res.json();
  await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer owner" },
    body: JSON.stringify({ localId, emailVerified: true })
  });
};

// A small, valid PNG generated in-memory (unique per run so de-dup doesn't trip).
const makePng = (seed) => {
  const base64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVQI12P8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==";
  const bytes = Buffer.from(base64, "base64");
  return Buffer.concat([bytes, Buffer.from(`seed-${seed}`)]); // trailing bytes are ignored by decoders
};

const signIn = async (page, user, password) => {
  await page.goto(BASE);
  await page.getByLabel(/username/i).fill(user);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole("button", { name: /enter wedding portal/i }).click();
};

// "All Memories" shows one box per category; pick a category to see all of it.
const showCategory = async (page, name) => {
  await page.locator("#gallery").scrollIntoViewIfNeeded();
  const tab = page.getByRole("tab", { name });
  if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
};

const main = async () => {
  await createVerifiedAdmin();
  const browser = await chromium.launch();
  const consoleErrors = [];
  const watch = (page, label) => {
    page.on("console", (msg) => {
      if (msg.type() === "error" && !/favicon|ERR_BLOCKED|net::ERR|Failed to load resource/.test(msg.text())) {
        consoleErrors.push(`[${label}] ${msg.text()}`);
      }
    });
    page.on("pageerror", (err) => consoleErrors.push(`[${label}] pageerror ${err.message}`));
  };

  const adminCtx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const admin = await adminCtx.newPage();
  watch(admin, "admin");
  const photoTitle = `E2E Haldi ${Date.now()}`;

  try {
    await step("unauthenticated visitor sees only the sign-in screen (no account list)", async () => {
      await admin.goto(BASE);
      await admin.getByRole("button", { name: /enter wedding portal/i }).waitFor();
      assert.equal(await admin.getByText(/administrator$/i).count(), 0);
      // A clear "Create account" button opens the registration form, and back again.
      await admin.getByRole("button", { name: /^create account$/i }).click();
      await admin.locator("#reg-invite").waitFor();
      await admin.getByRole("button", { name: /sign in instead/i }).click();
      await admin.getByRole("button", { name: /enter wedding portal/i }).waitFor();
      await runAxe(admin, "login screen");
      await admin.screenshot({ path: join(SHOTS, "01-login.png") });
    });

    await step("wrong password is rejected with a message", async () => {
      await signIn(admin, ADMIN.email, "wrong-password");
      await admin.getByRole("alert").filter({ hasText: /invalid username or password/i }).waitFor();
    });

    await step("Protego: a failed sign-in ripples the login card's border", async () => {
      const card = admin.locator("form[aria-label='Wedding portal sign in']").locator("xpath=..");
      assert.match(await card.getAttribute("class"), /\bprotego\b/);
      const sweep = await card.evaluate((el) => getComputedStyle(el, "::after").animationName);
      assert.equal(sweep, "protego-sweep");
    });

    await step("verified bootstrap admin signs in and lands on the admin suite", async () => {
      await signIn(admin, ADMIN.email, ADMIN.password);
      await admin.getByRole("heading", { name: /admin command suite/i }).waitFor({ timeout: 20000 });
      await admin.getByText(/published to the shared database/i).waitFor({ timeout: 20000 });
      assert.equal(await admin.getByText(/rsvp/i).count(), 0, "admin suite must not show RSVP");
      await admin.screenshot({ path: join(SHOTS, "02-admin.png") });
    });

    await step("admin creates a guest login in User Master", async () => {
      await admin.getByRole("button", { name: /user master/i }).click();
      await admin.getByRole("button", { name: /create user account/i }).click();
      await admin.getByPlaceholder("e.g. Suresh Nayak").fill("E2E Guest");
      await admin.getByPlaceholder("e.g. guest_suresh").fill(GUEST.username);
      await admin.getByPlaceholder("e.g. vivah2026").fill(GUEST.password);
      await admin.getByRole("button", { name: /^create user$/i }).click();
      await admin.getByText(/login created for e2e guest/i).waitFor({ timeout: 20000 });
      await admin.getByRole("cell", { name: GUEST.username }).waitFor();
    });

    await step("bulk guest import (7 columns, repeated names made unique) and bulk logins with unique usernames", async () => {
      await admin.getByRole("button", { name: /guest list/i }).first().click();
      await admin.getByRole("button", { name: /bulk paste contacts/i }).click();
      await admin.locator("form textarea").fill(
        ["Ditvi, 915079819331, Groom Side, 1, Nagoor, Family, yes", "Ditvi, 915111111111, Groom Side, 1, Nagoor, Family, yes", "Nitin P, 915222222222, Groom Side, 1, Nagoor, Family, yes"].join("\n")
      );
      await admin.getByRole("button", { name: /import contacts/i }).click();
      await admin.getByText(/3 guests imported/i).waitFor({ timeout: 20000 });
      const row = admin.locator("tr").filter({ hasText: "Ditvi 2" });
      await row.waitFor();
      assert.match(await row.textContent(), /Family/);
      assert.match(await row.textContent(), /Nagoor/);
      // Logins for everyone on the list: readable, unique usernames.
      await admin.getByRole("button", { name: /user master/i }).click();
      await admin.getByRole("button", { name: /auto-generate from invitees/i }).click();
      await admin.getByText(/created \d+ guest logins? from the guest list/i).waitFor({ timeout: 60000 });
      for (const username of ["ditvi", "ditvi_2", "nitin_p"]) await admin.getByRole("cell", { name: username, exact: true }).waitFor();
      // Export: a spreadsheet of guest logins (never admins) with passwords and a ready message.
      const [download] = await Promise.all([admin.waitForEvent("download"), admin.getByRole("button", { name: /export logins/i }).click()]);
      assert.match(download.suggestedFilename(), /^wedding-guest-logins-\d{4}-\d{2}-\d{2}\.csv$/);
      const csv = readFileSync(await download.path(), "utf8");
      assert.match(csv, /"Name","Username","Password","Side","Phone","Website","Message"/);
      assert.match(csv, /"Ditvi 2","ditvi_2","vivah\d+"/);
      assert.ok(!csv.includes(ADMIN.email), "admins are never exported");
      // WhatsApp login cards: a how-to image plus sheets of logins, downloadable as a ZIP.
      await admin.getByRole("button", { name: /whatsapp login cards/i }).click();
      const cardsDialog = admin.getByRole("dialog", { name: /whatsapp login cards/i });
      await cardsDialog.getByRole("button", { name: /create images/i }).click();
      const previews = cardsDialog.getByTestId("login-card-previews").locator("img");
      await previews.first().waitFor({ timeout: 30000 });
      const imageCount = await previews.count();
      assert.ok(imageCount >= 2, `expected the how-to card and at least one login sheet, got ${imageCount}`);
      const [zipDownload] = await Promise.all([admin.waitForEvent("download"), cardsDialog.getByRole("button", { name: /download all \(zip\)/i }).click()]);
      assert.match(zipDownload.suggestedFilename(), /^wedding-login-cards-\d{4}-\d{2}-\d{2}\.zip$/);
      const zipBytes = readFileSync(await zipDownload.path());
      assert.equal(zipBytes.readUInt32LE(0), 0x04034b50, "a real ZIP file");
      assert.ok(zipBytes.includes(Buffer.from("01-how-to-log-in.png")), "the how-to card comes first");
      await cardsDialog.getByRole("button", { name: "Close" }).click();
      // Running it again creates nothing new.
      await admin.getByRole("button", { name: /auto-generate from invitees/i }).click();
      await admin.getByText(/every invitee already has a login/i).waitFor({ timeout: 30000 });
    });

    await step("admin opens guest self-registration with an invitation code", async () => {
      await admin.locator("#invite-code").fill("E2EVIVAH");
      await admin.locator("#invite-enabled").check();
      await admin.getByRole("button", { name: /^save$/i }).click();
      await admin.getByText(/guest registration is open/i).waitFor({ timeout: 20000 });
      assert.match(await admin.getByTestId("invite-link").textContent(), /\?invite=E2EVIVAH$/);
    });

    await step("a new guest registers via the invite link; wrong codes leave no account behind", async () => {
      const regCtx = await browser.newContext({ viewport: { width: 1200, height: 860 } });
      const reg = await regCtx.newPage();
      watch(reg, "register");
      await reg.goto(`${BASE}/?invite=WRONGCODE`);
      assert.equal(await reg.getByRole("tab", { name: /create account/i }).getAttribute("aria-selected"), "true");
      const fill = async (code) => {
        await reg.locator("#reg-name").fill("Self Registered Guest");
        await reg.locator("#reg-side").selectOption("bride");
        await reg.locator("#reg-username").fill("self_guest");
        await reg.locator("#reg-password").fill("selfpass1");
        await reg.locator("#reg-confirm").fill("selfpass1");
        await reg.locator("#reg-invite").fill(code);
        await reg.getByRole("button", { name: /create my account/i }).click();
      };
      await fill("WRONGCODE");
      await reg.getByRole("alert").filter({ hasText: /invitation code isn't valid/i }).waitFor({ timeout: 20000 });
      // The same username works with the right code, so the failed attempt was rolled back.
      await fill("E2EVIVAH");
      await reg.locator("#gallery").waitFor({ timeout: 30000 });
      await admin.getByRole("cell", { name: "self_guest" }).waitFor({ timeout: 20000 });
      await admin.getByText("chosen by guest").first().waitFor();
      await regCtx.close();
    });

    await step("admin uploads a photo with progress; it is stored and listed", async () => {
      // Apparition: the view switch runs through the View Transitions API.
      await admin.evaluate(() => {
        window.__seen = new Set();
        new MutationObserver(() => document.documentElement.classList.forEach((c) => window.__seen.add(c))).observe(
          document.documentElement,
          { attributes: true, attributeFilter: ["class"] }
        );
      });
      await admin.getByRole("button", { name: /view portal/i }).click();
      await admin.locator("#gallery").waitFor();
      await admin.waitForTimeout(600);
      const seen = await admin.evaluate(() => [...window.__seen]);
      const hasVT = await admin.evaluate(() => typeof document.startViewTransition === "function");
      if (hasVT) assert.ok(seen.includes("vt-apparate"), `apparition class not applied (saw ${seen.join(",")})`);
      await admin.waitForFunction(() => !document.documentElement.classList.contains("vt-apparate"), null, { timeout: 4000 });
      await admin.locator("#gallery").scrollIntoViewIfNeeded();
      await admin.getByRole("button", { name: /add photos/i }).click();
      await admin.getByLabel(/^title/i).fill(photoTitle);
      await admin.getByTestId("photo-file-input").setInputFiles({ name: "haldi.png", mimeType: "image/png", buffer: makePng(Date.now()) });
      await admin.getByRole("button", { name: /^upload$/i }).click();
      await admin.getByLabel("Uploaded").waitFor({ timeout: 30000 });
      await admin.getByRole("button", { name: "Close" }).first().click();
      await showCategory(admin, "Pre Wedding");
      await admin.getByRole("heading", { name: photoTitle }).waitFor();
    });

    await step("duplicate upload of the same file is refused", async () => {
      // same bytes as before -> new seed would differ, so reuse the uploaded card's file via a second identical buffer
      const buffer = makePng("dup");
      await admin.getByRole("button", { name: /add photos/i }).click();
      await admin.getByTestId("photo-file-input").setInputFiles({ name: "a.png", mimeType: "image/png", buffer });
      await admin.getByRole("button", { name: /^upload$/i }).click();
      await admin.getByLabel("Uploaded").waitFor({ timeout: 30000 });
      await admin.getByTestId("photo-file-input").setInputFiles({ name: "b.png", mimeType: "image/png", buffer });
      await admin.getByRole("button", { name: /^upload$/i }).click();
      await admin.getByText(/already in the gallery/i).waitFor({ timeout: 20000 });
      await admin.getByRole("button", { name: "Close" }).first().click();
    });

    await step("unsupported file types are refused before upload", async () => {
      await admin.getByRole("button", { name: /add photos/i }).click();
      await admin.getByTestId("photo-file-input").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
      await admin.getByText(/not a supported file/i).waitFor();
      await admin.getByRole("button", { name: "Close" }).first().click();
    });

    let downloadHref;
    await step("download link serves the stored file as an attachment", async () => {
      await showCategory(admin, "Pre Wedding");
      const card = admin.getByTestId("gallery-card").filter({ hasText: photoTitle });
      downloadHref = await card.getByRole("link", { name: /download/i }).getAttribute("href");
      assert.match(downloadHref, /127\.0\.0\.1:9199|firebasestorage/);
      const res = await fetch(downloadHref);
      assert.equal(res.status, 200);
      assert.match(res.headers.get("content-disposition") || "", /attachment/);
      assert.equal(res.headers.get("content-type"), "image/png");
    });

    const guestCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const guest = await guestCtx.newPage();
    await guest.addInitScript(() => {
      new MutationObserver(() => {
        if (document.querySelector(".floo-layer")) window.__flooSeen = true;
      }).observe(document, { childList: true, subtree: true });
    });
    watch(guest, "guest");

    await step("guest signs in with username and sees the admin's photo (shared data)", async () => {
      await signIn(guest, GUEST.username, GUEST.password);
      await guest.locator("#gallery").waitFor({ timeout: 20000 });
      await showCategory(guest, "Pre Wedding");
      await guest.getByRole("heading", { name: photoTitle }).waitFor();
      assert.equal(await guest.getByText(/^rsvp$/i).count(), 0, "guests must not see RSVP");
      assert.equal(await guest.locator("#rsvp").count(), 0);
      // Guests can't remove the admin's photo.
      const adminCard = guest.getByTestId("gallery-card").filter({ hasText: photoTitle });
      assert.equal(await adminCard.getByRole("button", { name: /remove/i }).count(), 0);
    });

    await step("All Memories shows one box per category, headed by the category with its own cover", async () => {
      await showCategory(guest, "All Memories");
      const boxes = guest.getByTestId("category-box");
      const headings = await boxes.locator("h4").allTextContents();
      assert.deepEqual(headings.slice(0, 9), [
        "Card", "Childhood Memories", "Pre Wedding", "Mehendi Ceremony", "Haldi", "Phool Muddi", "Marriage", "Grand Wedding Reception", "Lovely Memories"
      ]);
      assert.equal(new Set(headings).size, headings.length, "each category appears once");
      // Every category shows its default artwork as the cover.
      for (const heading of headings.slice(0, 9)) {
        const box = boxes.filter({ has: guest.getByRole("heading", { name: heading, exact: true }) });
        assert.equal(await box.locator("img").count(), 1, `${heading} has a cover picture`);
      }
      const preWedding = boxes.filter({ has: guest.getByRole("heading", { name: /^pre wedding$/i }) });
      assert.equal(await preWedding.locator("img").count(), 1, "Pre Wedding has a cover photo");
      assert.match(await preWedding.textContent(), /\d+ photos?/);
      // Ceremony categories carry the exact event names from Admin Suite → Event Details.
      const mehendi = boxes.filter({ has: guest.getByRole("heading", { name: /^mehendi ceremony$/i }) });
      assert.equal(await mehendi.locator("img").count(), 1, "Mehendi shows the ceremony artwork");
      assert.match(await mehendi.textContent(), /1 photo/);
      const reception = boxes.filter({ has: guest.getByRole("heading", { name: /^grand wedding reception$/i }) });
      assert.equal(await reception.locator("img").count(), 1, "the Reception shows the ceremony artwork");
      await preWedding.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await guest.waitForTimeout(500);
      await guest.screenshot({ path: join(SHOTS, "05b-categories.png") });
      // Clicking a box opens that category with all of its memories.
      await preWedding.click();
      assert.equal(await guest.getByRole("tab", { name: "Pre Wedding" }).getAttribute("aria-selected"), "true");
      assert.ok((await guest.getByTestId("gallery-card").count()) >= 2, "the Pre Wedding category shows all its photos");
    });

    const guestPhotoTitle = `Guest snap ${Date.now()}`;
    await step("guest uploads their own photo, sees it credited, and can remove only theirs", async () => {
      await guest.locator("#gallery").scrollIntoViewIfNeeded();
      await guest.getByRole("button", { name: /add photos/i }).click();
      await guest.getByLabel(/^title/i).fill(guestPhotoTitle);
      await guest.getByTestId("photo-file-input").setInputFiles({ name: "guest.png", mimeType: "image/png", buffer: makePng(`guest-${Date.now()}`) });
      await guest.getByRole("button", { name: /^upload$/i }).click();
      await guest.getByLabel("Uploaded").waitFor({ timeout: 30000 });
      await guest.getByRole("button", { name: "Close" }).first().click();
      const card = guest.getByTestId("gallery-card").filter({ hasText: guestPhotoTitle });
      await card.getByText(/shared by you/i).waitFor();
      // The admin sees it live, credited to the guest.
      await admin.getByTestId("gallery-card").filter({ hasText: guestPhotoTitle }).getByText(/shared by e2e guest/i).waitFor({ timeout: 20000 });
      guest.once("dialog", (d) => d.accept());
      await card.getByRole("button", { name: /remove/i }).click();
      await card.waitFor({ state: "detached", timeout: 20000 });
    });

    await step("guests can share a video and an audio clip, and both play in the gallery", async () => {
      const stamp = Date.now();
      await guest.locator("#gallery").scrollIntoViewIfNeeded();
      await guest.getByRole("button", { name: /add photos/i }).click();
      await guest.getByText(/videos up to 3 GB/i).waitFor();
      await guest.getByTestId("photo-file-input").setInputFiles([
        { name: `clip-${stamp}.webm`, mimeType: "video/webm", buffer: readFileSync("tests/e2e/fixtures/clip.webm") },
        { name: `tone-${stamp}.mp3`, mimeType: "audio/mpeg", buffer: readFileSync("tests/e2e/fixtures/tone.mp3") }
      ]);
      await guest.getByRole("button", { name: /^upload$/i }).click();
      await guest.waitForFunction(() => document.querySelectorAll("[aria-label='Uploaded']").length >= 2, null, { timeout: 30000 });
      await guest.getByRole("button", { name: "Close" }).first().click();
      await showCategory(guest, "Pre Wedding");
      // Video: a still frame with a play badge on the card, a player when opened.
      const videoCard = guest.getByTestId("gallery-card").filter({ hasText: `clip-${stamp}` });
      await videoCard.locator("[data-testid=gallery-video]").waitFor();
      await videoCard.getByRole("button", { name: new RegExp(`^play clip-${stamp}`, "i") }).click();
      const player = guest.locator("[role=dialog] [data-testid=gallery-video]");
      await player.waitFor();
      assert.equal(await player.evaluate((v) => v.controls), true);
      await guest.waitForFunction(() => {
        const v = document.querySelector("[role=dialog] [data-testid=gallery-video]");
        return v && v.readyState >= 1 && v.duration > 0;
      }, null, { timeout: 10000 });
      await guest.screenshot({ path: join(SHOTS, "06b-video.png") });
      await guest.getByRole("button", { name: "Close" }).first().click();
      // Audio: a card with sound bars, and a player when opened.
      const audioCard = guest.getByTestId("gallery-card").filter({ hasText: `tone-${stamp}` });
      await audioCard.getByRole("button", { name: new RegExp(`^listen to tone-${stamp}`, "i") }).click();
      await guest.waitForFunction(() => {
        const a = document.querySelector("[role=dialog] [data-testid=gallery-audio]");
        return a && a.readyState >= 1 && a.duration > 0;
      }, null, { timeout: 10000 });
      await guest.getByRole("button", { name: "Close" }).first().click();
    });

    await step("the Muhurtham clock ticks to the current IST time and counts down to 12:21 PM IST", async () => {
      const clock = guest.locator("figure.mclock");
      await clock.scrollIntoViewIfNeeded();
      await guest.bringToFront();
      assert.match(await clock.locator(".mclock-date").textContent(), /13 December 2026 at 12:21 pm IST/i);
      const band = clock.locator(".mclock-band.upper textPath");
      const first = await band.textContent();
      assert.match(first, /^\d+ Days \| \d+ Hrs \| \d+ Mins \| \d+ Secs$/);
      assert.equal(await clock.locator(".mclock-band.lower textPath").textContent(), first, "both bands show the countdown");
      await guest.waitForFunction((prev) => document.querySelector(".mclock-band.upper textPath")?.textContent !== prev, first, { timeout: 5000 });
      // The hands show the time in India.
      const angles = await clock.locator(".mclock-hand").evaluateAll((els) => els.map((el) => parseFloat(el.style.transform.replace("rotate(", ""))));
      const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
      const expectedHour = ((ist.getUTCHours() % 12) + ist.getUTCMinutes() / 60) * 30;
      const diff = Math.abs((((angles[0] - expectedHour) % 360) + 540) % 360 - 180);
      assert.ok(diff < 2, `hour hand at ${angles[0] % 360}° should be near ${expectedHour}° (IST)`);
      const sec1 = angles[2];
      await guest.waitForTimeout(1200);
      const sec2 = await clock.locator(".mclock-hand.second").evaluate((el) => parseFloat(el.style.transform.replace("rotate(", "")));
      assert.ok(sec2 > sec1, "the second hand ticks forward");
      const imgOk = await guest.evaluate(() => fetch("/muhurtham-clock.webp").then((r) => r.ok && r.headers.get("content-type").includes("image")));
      assert.equal(imgOk, true, "clock face image is served");
      await clock.screenshot({ path: join(SHOTS, "07-clock.png") });
    });

    await step("Floo Network played when the portal appeared after sign-in", async () => {
      assert.equal(await guest.evaluate(() => window.__flooSeen === true), true);
    });

    await step("the ceremonies section has its heading", async () => {
      await guest.locator("#ceremonies").getByRole("heading", { level: 2, name: /wedding ceremonies/i }).waitFor();
    });

    await step("the Grand Reception is a daytime event; old evening labels are corrected for everyone", async () => {
      const url = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/${DATABASE}/documents/events/evt-reception`;
      const owner = { Authorization: "Bearer owner", "Content-Type": "application/json" };
      const read = async () => (await (await fetch(url, { headers: owner })).json()).fields || {};
      // Simulate a project seeded before the Mehendi / Reception gallery pictures existed.
      const docs = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/${DATABASE}/documents`;
      for (const id of ["ph-10", "ph-11"]) await fetch(`${docs}/photos/${id}`, { method: "DELETE", headers: owner });
      await fetch(`${docs}/site/meta?updateMask.fieldPaths=ceremonyPhotosAdded`, {
        method: "PATCH",
        headers: owner,
        body: JSON.stringify({ fields: { ceremonyPhotosAdded: { booleanValue: false } } })
      });
      // A default artwork whose stored copy was removed is still shown, read-only.
      await fetch(`${docs}/photos/ph-4`, { method: "DELETE", headers: owner });
      await showCategory(guest, "Haldi");
      const haldi = guest.getByTestId("gallery-card").filter({ hasText: "Golden Haldi Blessings" });
      await haldi.locator("img").waitFor({ timeout: 10000 });
      assert.equal(await haldi.getByRole("button", { name: /remove/i }).count(), 0);
      // Even before any admin opens the site, guests see the ceremony picture in that category.
      await showCategory(guest, "Grand Wedding Reception");
      await guest.getByTestId("gallery-card").filter({ hasText: "Grand Wedding Reception" }).locator("img").waitFor({ timeout: 10000 });
      assert.equal(await guest.getByTestId("gallery-card").filter({ hasText: "Grand Wedding Reception" }).getByRole("button", { name: /remove/i }).count(), 0);
      await showCategory(guest, "All Memories");
      // ...and with the old default labels.
      const res = await fetch(`${url}?updateMask.fieldPaths=badge&updateMask.fieldPaths=day`, {
        method: "PATCH",
        headers: owner,
        body: JSON.stringify({ fields: { badge: { stringValue: "Evening Gala" }, day: { stringValue: "Day 6 - Evening" } } })
      });
      assert.equal(res.status, 200);
      await admin.reload();
      let fields = {};
      for (let i = 0; i < 40; i++) {
        fields = await read();
        if (fields.day?.stringValue === "Day 6 - Morning") break;
        await admin.waitForTimeout(250);
      }
      assert.equal(fields.badge?.stringValue, "Grand Celebration");
      assert.equal(fields.day?.stringValue, "Day 6 - Morning");
      // The ceremony pictures were added to Visual Memories under the event names, once.
      let photo = {};
      for (let i = 0; i < 40; i++) {
        photo = (await (await fetch(`${docs}/photos/ph-11`, { headers: owner })).json()).fields || {};
        if (photo.category) break;
        await admin.waitForTimeout(250);
      }
      assert.equal(photo.category?.stringValue, "Grand Wedding Reception");
      assert.equal(photo.url?.stringValue, "/wedding-reception-watercolor.jpg");
      const mehendiPhoto = (await (await fetch(`${docs}/photos/ph-10`, { headers: owner })).json()).fields || {};
      assert.equal(mehendiPhoto.category?.stringValue, "Mehendi Ceremony");
      let meta = {};
      for (let i = 0; i < 40; i++) {
        meta = (await (await fetch(`${docs}/site/meta`, { headers: owner })).json()).fields || {};
        if (meta.ceremonyPhotosAdded?.booleanValue) break;
        await admin.waitForTimeout(250);
      }
      assert.equal(meta.ceremonyPhotosAdded?.booleanValue, true);
      // Guests see it live.
      const card = guest.locator("#ceremonies").getByText("Day 6 - Morning");
      await card.waitFor({ timeout: 10000 });
      assert.equal(await guest.locator("#ceremonies").getByText(/evening gala/i).count(), 0);
      // Back to the portal view the following steps expect.
      await admin.getByRole("button", { name: /^(admin suite|view portal)$/i }).waitFor({ timeout: 20000 });
      await admin.waitForTimeout(500);
      const toPortal = admin.getByRole("button", { name: /^view portal$/i });
      if (await toPortal.isVisible()) {
        await toPortal.click();
        await admin.getByRole("button", { name: /^admin suite$/i }).waitFor();
      }
    });

    await step("event map links are clean Google Maps links", async () => {
      const hrefs = await guest.locator("#ceremonies a[title='Open in Google Maps']").evaluateAll((els) => els.map((e) => e.href));
      assert.ok(hrefs.length >= 4);
      for (const h of hrefs) {
        assert.match(h, /^https:\/\/(maps\.app\.goo\.gl\/|www\.google\.com\/maps\/search\/\?api=1&query=)/, h);
        assert.ok(!h.includes("g_st="), `tracking parameter left in ${h}`);
      }
    });

    await step("the Golden Snitch flies past, chased by the seeker", async () => {
      // The Snitch flies every 25–45 s, so allow for the longest gap.
      await guest.waitForFunction(() => getComputedStyle(document.querySelector("[data-testid=snitch]")).opacity === "1", null, { timeout: 55000 });
      assert.equal(await guest.locator(".snitch-layer").evaluate((el) => getComputedStyle(el).pointerEvents), "none");
      await guest.waitForTimeout(1500);
      await guest.screenshot({ path: join(SHOTS, "15-snitch.png") });
    });

    await step("admin edits a game; the guest portal updates live without a refresh", async () => {
      const newTitle = `Couple Trivia (edited ${Date.now() % 100000})`;
      await admin.getByRole("button", { name: /admin suite/i }).click();
      await admin.getByRole("button", { name: /games, qr/i }).click();
      await admin.getByRole("button", { name: /^edit /i }).first().click();
      await admin.locator("#game-title").fill(newTitle);
      await admin.getByRole("button", { name: /add question/i }).click();
      const qCount = await admin.locator('input[aria-label^="Question "]:not([aria-label*="answer"])').count();
      await admin.getByLabel(`Question ${qCount}`, { exact: true }).fill("Which river flows through Dandeli?");
      await admin.getByLabel(`Question ${qCount} answer 1`).fill("Kali");
      await admin.getByLabel(`Question ${qCount} answer 2`).fill("Kaveri");
      await admin.getByRole("button", { name: /save changes/i }).click();
      await admin.getByText(/game updated for all guests/i).waitFor({ timeout: 20000 });
      await admin.getByRole("heading", { name: newTitle }).waitFor();
      const fun = guest.locator("#fun-and-joy");
      await fun.scrollIntoViewIfNeeded();
      await fun.getByRole("heading", { name: newTitle }).first().waitFor({ timeout: 20000 });
      await fun.getByText("Which river flows through Dandeli?").waitFor({ timeout: 20000 });
      await admin.getByRole("button", { name: /view portal/i }).click();
      await admin.locator("#gallery").waitFor();
    });

    await step("Accio: quiz points fly into the team score", async () => {
      const fun = guest.locator("#fun-and-joy");
      await guest.evaluate(() => {
        window.__accio = false;
        new MutationObserver(() => {
          if (document.querySelector(".accio-token")) window.__accio = true;
        }).observe(document.body, { childList: true });
      });
      const questions = fun.locator("span", { hasText: /^Q\d+:/ });
      const n = await questions.count();
      for (let i = 0; i < n; i += 1) {
        await questions.nth(i).locator("xpath=..").getByRole("button").first().click();
      }
      // Pick the right answers where we know them (first question's answer is option 2).
      await fun.getByRole("button", { name: "Cafe in Bangalore" }).click();
      await fun.getByRole("button", { name: /submit answers/i }).click();
      await guest.waitForFunction(() => window.__accio === true, null, { timeout: 5000 });
      await guest.getByText(/points recorded/i).waitFor({ timeout: 20000 });
    });

    await step("data survives a full page refresh", async () => {
      await guest.reload();
      await guest.locator("#gallery").waitFor({ timeout: 20000 });
      await showCategory(guest, "Pre Wedding");
      await guest.getByRole("heading", { name: photoTitle }).waitFor({ timeout: 20000 });
    });

    const pillScore = async (page) => Number((await page.getByTestId("my-points").textContent()).replace(/\D+/g, ""));

    await step("each game can be played once; running points show in the top bar; the 10-question trivia is live", async () => {
      const fun = guest.locator("#fun-and-joy");
      await fun.scrollIntoViewIfNeeded();
      await fun.getByTestId("already-played").waitFor({ timeout: 20000 });
      assert.equal(await fun.getByRole("button", { name: /submit answers/i }).count(), 0, "a played game cannot be submitted again");
      assert.ok((await pillScore(guest)) >= 10, "the quiz points show in the top bar");
      // Added once by the admin session: ten questions, 10 points each.
      await fun.getByRole("heading", { name: /shubha vivaha trivia/i }).first().click();
      assert.equal(await fun.locator("span", { hasText: /^Q\d+:/ }).count(), 10);
      await fun.getByText(/one try: 10 points for every correct answer/i).waitFor();
    });

    // Creates a login in User Master (admin is in the Admin Suite).
    const createLogin = async ({ name, username, password, role }) => {
      await admin.getByRole("button", { name: /user master/i }).click();
      await admin.getByRole("button", { name: /create user account/i }).click();
      await admin.getByPlaceholder("e.g. Suresh Nayak").fill(name);
      await admin.getByPlaceholder("e.g. guest_suresh").fill(username);
      await admin.getByPlaceholder("e.g. vivah2026").fill(password);
      if (role) await admin.locator("select").filter({ has: admin.locator('option[value="gamemaster"]') }).selectOption(role);
      await admin.getByRole("button", { name: /^create user$/i }).click();
      await admin.getByText(new RegExp(`login created for ${name}`, "i")).waitFor({ timeout: 20000 });
    };
    const FRIEND = { name: "E2E Friend", username: "friend_e2e", password: "vivah-friend-1" };
    const GM = { name: "E2E Game Master", username: "gm_e2e", password: "vivah-gm-1" };

    await step("admin customises points: Meet & Greet points and points per correct answer", async () => {
      await admin.getByRole("button", { name: /admin suite/i }).click();
      await admin.getByRole("button", { name: /games, qr/i }).click();
      await admin.locator("#meet-points").fill("7");
      await admin.getByRole("button", { name: /^save$/i }).first().click();
      await admin.getByText(/game settings saved/i).waitFor({ timeout: 20000 });
      await admin.getByRole("button", { name: /^edit /i }).first().click();
      await admin.getByText(/point allocation/i).waitFor();
      assert.equal(await admin.locator("#game-points-correct").inputValue(), "10");
      await admin.getByRole("button", { name: /cancel/i }).click();
      await createLogin(FRIEND);
      await createLogin({ ...GM, role: "gamemaster" });
      await admin.getByRole("cell", { name: GM.username }).waitFor();
      await admin.getByText("Game master", { exact: true }).first().waitFor();
    });

    const friendCtx = await browser.newContext({ viewport: { width: 1200, height: 860 } });
    const friend = await friendCtx.newPage();
    watch(friend, "friend");

    await step("Meet & Greet: scanning another guest's QR gives points once and names them; repeats ask to meet more people", async () => {
      await signIn(friend, FRIEND.username, FRIEND.password);
      await friend.getByTestId("my-points").click();
      const dialog = friend.getByRole("dialog", { name: /meet and greet/i });
      const friendCode = (await dialog.getByTestId("my-meet-code").textContent({ timeout: 30000 })).trim();
      assert.match(friendCode, /^[A-Z2-9]{10}$/);
      await dialog.getByTestId("my-meet-qr").locator("img").waitFor();
      await dialog.getByRole("button", { name: "Close" }).click();

      // The guest scans the friend's code (camera or typed code).
      const before = await pillScore(guest);
      await guest.getByTestId("my-points").click();
      const gd = guest.getByRole("dialog", { name: /meet and greet/i });
      await gd.getByRole("tab", { name: /scan a guest/i }).click();
      await gd.getByLabel(/type a guest's code/i).fill(friendCode);
      await gd.getByRole("button", { name: /^check$/i }).click();
      await gd.getByTestId("meet-result").getByText("You met E2E Friend!").waitFor({ timeout: 30000 });
      await gd.getByText("+7 points added to your score.").waitFor();
      await guest.waitForFunction((n) => Number(document.querySelector('[data-testid="my-points"]').textContent.replace(/\D+/g, "")) === n + 7, before, { timeout: 20000 });
      // Same person again: no points, and a nudge to meet more people.
      await gd.getByRole("button", { name: /scan another guest/i }).click();
      await gd.getByLabel(/type a guest's code/i).fill(friendCode);
      await gd.getByRole("button", { name: /^check$/i }).click();
      await gd.getByText("You've already met E2E Friend.").waitFor({ timeout: 30000 });
      await gd.getByText("Please get to know more people!").waitFor();
      assert.equal(await pillScore(guest), before + 7);
      await gd.getByRole("button", { name: "Close" }).click();

      // Opening a guest's QR link with the phone camera (?meet=CODE) claims it too.
      await guest.getByTestId("my-points").click();
      const guestCode = (await guest.getByTestId("my-meet-code").textContent({ timeout: 30000 })).trim();
      await guest.getByRole("dialog", { name: /meet and greet/i }).getByRole("button", { name: "Close" }).click();
      await friend.goto(`${BASE}/?meet=${guestCode}`);
      await friend.getByTestId("meet-result").getByText("You met E2E Guest!").waitFor({ timeout: 30000 });
      assert.ok(!friend.url().includes("meet="), "the code is removed from the address");
      await friend.waitForFunction(() => Number(document.querySelector('[data-testid="my-points"]').textContent.replace(/\D+/g, "")) === 7, null, { timeout: 20000 });
    });

    await step("game master login: only the points console; scores each player once per on-site game", async () => {
      const gmCtx = await browser.newContext({ viewport: { width: 420, height: 860 } });
      const gm = await gmCtx.newPage();
      watch(gm, "gamemaster");
      await signIn(gm, GM.username, GM.password);
      await gm.getByRole("heading", { name: /game master/i }).waitFor({ timeout: 30000 });
      assert.equal(await gm.locator("#gallery").count(), 0, "game masters see no portal");
      assert.equal(await gm.getByRole("button", { name: /admin suite/i }).count(), 0);
      const panel = gm.getByTestId("game-master-panel");
      const tugValue = await panel.getByLabel("Game").locator("option", { hasText: /tug of war/i }).first().getAttribute("value");
      await panel.getByLabel("Game").selectOption(tugValue);
      await panel.getByLabel("Search players").fill("E2E Friend");
      await panel.getByRole("button", { name: /E2E Friend/ }).click();
      await panel.getByLabel("Points to award").fill("50");
      const before = await pillScore(friend);
      await panel.getByRole("button", { name: /award 50 pts to e2e friend/i }).click();
      await panel.getByRole("status").getByText(/\+50 points to E2E Friend/).waitFor({ timeout: 20000 });
      await friend.waitForFunction((n) => Number(document.querySelector('[data-testid="my-points"]').textContent.replace(/\D+/g, "")) === n + 50, before, { timeout: 20000 });
      // Played once: the same game can't be scored again for them.
      await panel.getByLabel("Search players").fill("E2E Friend");
      await panel.getByRole("button", { name: /E2E Friend/ }).click();
      await panel.getByRole("button", { name: /e2e friend already played/i }).waitFor();
      assert.ok(await panel.getByRole("button", { name: /e2e friend already played/i }).isDisabled());
      await gm.screenshot({ path: join(SHOTS, "30-game-master.png") });
      await gmCtx.close();
      await friendCtx.close();
      await admin.getByRole("button", { name: /view portal/i }).click();
      await admin.locator("#gallery").waitFor();
    });

    await step("story shows Read more and expands / collapses", async () => {
      const btn = guest.getByRole("button", { name: /read more of how i met your mother/i });
      await btn.scrollIntoViewIfNeeded();
      const collapsedHeight = await guest.locator("#harshith-story").evaluate((el) => el.offsetHeight);
      await btn.click();
      await guest.getByRole("button", { name: /read less of how i met your mother/i }).waitFor();
      await guest.waitForTimeout(500);
      const turned = await guest.locator("#harshith-story .alohomora-icon").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).b);
      assert.ok(Math.abs(turned - 1) < 0.01, "Alohomora: the lock icon makes a quarter turn");
      const expandedHeight = await guest.locator("#harshith-story").evaluate((el) => el.offsetHeight);
      assert.ok(expandedHeight > collapsedHeight * 2, `expanded ${expandedHeight} vs ${collapsedHeight}`);
      const lines = await guest.locator("#harshith-story .line-clamp-4").count();
      assert.equal(lines, 0);
      await guest.getByRole("button", { name: /read less of how i met your mother/i }).click();
      const clamp = await guest.locator("#harshith-story .line-clamp-4").evaluate((el) => {
        const lh = parseFloat(getComputedStyle(el).lineHeight);
        return Math.round(el.offsetHeight / lh);
      });
      assert.equal(clamp, 4, `collapsed story shows ${clamp} lines`);
    });

    await step("each story has its own Listen button; starting one pauses the other", async () => {
      assert.equal(await guest.getByRole("button", { name: /listen to our story/i }).count(), 0, "the old shared button is gone");
      const harshith = guest.getByRole("button", { name: /^listen: how i met your mother/i });
      const nidhi = guest.getByRole("button", { name: /^listen: my side of the story/i });
      await nidhi.scrollIntoViewIfNeeded();
      for (const src of ["/our-love-story.mp3", "/nidhi-story.mp3"]) {
        const ok = await guest.evaluate((u) => fetch(u, { method: "HEAD" }).then((r) => r.ok && r.headers.get("content-type").includes("audio")), src);
        assert.equal(ok, true, `${src} is served`);
      }
      await nidhi.click();
      const nidhiPause = guest.getByRole("button", { name: /^pause: my side of the story/i });
      await nidhiPause.waitFor({ timeout: 8000 });
      await harshith.click();
      await guest.getByRole("button", { name: /^pause: how i met your mother/i }).waitFor({ timeout: 8000 });
      await guest.getByRole("button", { name: /^resume: my side of the story/i }).waitFor({ timeout: 3000 });
      await guest.getByRole("button", { name: /^pause: how i met your mother/i }).click();
      await guest.getByRole("button", { name: /^resume: how i met your mother/i }).waitFor();
    });

    await step("horizontal rails scroll with the arrow controls (events, memories, pangath, rituals)", async () => {
      for (const label of ["Wedding events", "Visual memories gallery", "Royal Pangath dishes", "Sacred rituals"]) {
        const track = guest.getByRole("region", { name: label });
        await track.scrollIntoViewIfNeeded();
        const overflow = await track.evaluate((el) => el.scrollWidth - el.clientWidth);
        if (overflow <= 4) continue; // fits – controls are hidden by design
        const right = guest.getByRole("button", { name: new RegExp(`scroll ${label} right`, "i") });
        await right.click();
        await guest.waitForFunction((l) => document.querySelector(`[aria-label="${l}"]`).scrollLeft > 0, label, { timeout: 5000 });
        const pageOverflow = await guest.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(pageOverflow <= 1, `page overflows horizontally by ${pageOverflow}px`);
      }
      await guest.screenshot({ path: join(SHOTS, "03-guest-desktop.png") });
    });

    await step("Explore section is intact and reachable", async () => {
      await guest.getByRole("link", { name: /explore/i }).click();
      await guest.locator("#explore").waitFor();
      await guest.getByRole("heading", { name: /area gems/i }).waitFor();
      assert.equal(await guest.locator("#explore [role=region]").count(), 0, "Explore must not be converted to a rail");
    });

    await step("Aparecium, Leviosa and Portkey run on the guest page", async () => {
      const heading = guest.locator("#feast h2");
      await heading.scrollIntoViewIfNeeded();
      await guest.waitForTimeout(150);
      assert.equal(await heading.evaluate((el) => getComputedStyle(el).animationName), "aparecium");
      assert.match(await heading.evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage), /radial-gradient/);
      // Freeze a fresh ink reveal half-way for a visual record.
      const traditions = guest.locator("#traditions h2");
      await traditions.scrollIntoViewIfNeeded();
      await traditions.evaluate((el) => {
        el.style.animation = "none";
        el.style.setProperty("--ink", "38%");
      });
      await traditions.screenshot({ path: join(SHOTS, "06-aparecium-midway.png") });
      await traditions.evaluate((el) => {
        el.style.removeProperty("animation");
        el.style.removeProperty("--ink");
      });
      const card = guest.getByTestId("gallery-card").first();
      await card.scrollIntoViewIfNeeded();
      await card.hover();
      await guest.waitForTimeout(300);
      const lifted = await card.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
      assert.ok(lifted <= -4, `card should float up on hover (translateY ${lifted})`);
      // The hovered card floats gently (Leviosa), so skip Playwright's "stable" wait.
      await card.locator("button").first().click({ force: true });
      const panel = guest.getByRole("dialog").locator("> div");
      await panel.waitFor();
      assert.match(await panel.getAttribute("class"), /portkey-in/);
      const origin = await panel.evaluate((el) => el.style.transformOrigin);
      assert.match(origin, /px .*px/, "panel zooms out of the clicked card");
      await guest.waitForTimeout(450);
      const box = await panel.boundingBox();
      const vp = guest.viewportSize();
      assert.ok(box.y >= 0 && box.y + Math.min(box.height, vp.height) <= vp.height + 1, `lightbox must sit inside the viewport (y=${box.y})`);
      await guest.screenshot({ path: join(SHOTS, "05-portkey-lightbox.png") });
      await guest.keyboard.press("Escape");
    });

    await step("Elder Wand cursor active on desktop; click targets unaffected", async () => {
      assert.equal(await guest.evaluate(() => document.documentElement.classList.contains("wand-cursor")), true);
      const cursor = await guest.evaluate(() => getComputedStyle(document.body).cursor);
      assert.match(cursor, /elder-wand\.svg/);
      const buttonCursor = await guest.locator("button").first().evaluate((el) => getComputedStyle(el).cursor);
      assert.match(buttonCursor, /elder-wand-active\.svg/);
      await guest.mouse.move(400, 400);
      await guest.mouse.move(460, 430, { steps: 6 });
      assert.equal(await guest.locator("canvas.wand-trail").count(), 1);
      assert.equal(await guest.locator("canvas.wand-trail").evaluate((el) => getComputedStyle(el).pointerEvents), "none");
    });

    await step("Lumos: patronus runs, site turns light; Nox returns to dark", async () => {
      await guest.evaluate(() => window.scrollTo(0, 0));
      const lumos = guest.getByRole("button", { name: /lumos: switch to light mode/i });
      await lumos.click();
      await guest.getByTestId("patronus").waitFor();
      await guest.waitForTimeout(900);
      await guest.screenshot({ path: join(SHOTS, "08-patronus.png") });
      await guest.waitForFunction(() => document.documentElement.classList.contains("lumos"), null, { timeout: 4000 });
      await guest.getByTestId("patronus").waitFor({ state: "detached", timeout: 4000 });
      const bg = await guest.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const [r, g, b] = bg.match(/\d+/g).map(Number);
      // Cream / golden parchment, never plain white.
      assert.ok(r > 225 && g > 200 && b < 205 && r - b > 30, `cream/golden background expected, got ${bg}`);
      assert.equal(await guest.evaluate(() => localStorage.getItem("wedding_lumos")), "on");
      for (const [id, name] of [["home", "09-light-hero"], ["ceremonies", "10-light-events"], ["gallery", "11-light-gallery"], ["feast", "12-light-feast"], ["explore", "13-light-explore"], ["fun-and-joy", "14-light-games"]]) {
        await guest.locator(`#${id}`).scrollIntoViewIfNeeded();
        await guest.waitForTimeout(700);
        await guest.screenshot({ path: join(SHOTS, `${name}.png`) });
      }
      // Survives a refresh without a dark flash.
      await guest.reload();
      await guest.locator("#gallery").waitFor({ timeout: 20000 });
      assert.equal(await guest.evaluate(() => document.documentElement.classList.contains("lumos")), true);
      await guest.evaluate(() => window.scrollTo(0, 0));
      await guest.getByRole("button", { name: /nox: switch to dark mode/i }).click();
      await guest.waitForFunction(() => !document.documentElement.classList.contains("lumos"), null, { timeout: 4000 });
      assert.equal(await guest.evaluate(() => localStorage.getItem("wedding_lumos")), "off");
    });

    await step("guest cannot write protected data even via the SDK", async () => {
      // Use the guest's real ID token (from the SDK's IndexedDB persistence) against the REST API.
      const token = await guest.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const open = indexedDB.open("firebaseLocalStorageDb");
            open.onerror = () => reject(open.error);
            open.onsuccess = () => {
              const tx = open.result.transaction("firebaseLocalStorage", "readonly");
              const all = tx.objectStore("firebaseLocalStorage").getAll();
              all.onsuccess = () => resolve(all.result.find((r) => r.value?.stsTokenManager)?.value.stsTokenManager.accessToken);
            };
          })
      );
      assert.ok(token, "guest ID token found");
      const base = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/${DATABASE}/documents`;
      const write = await fetch(`${base}/site/details`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ fields: { couple: { stringValue: "hacked" } } })
      });
      const read = await fetch(`${base}/invitees`, { headers: { Authorization: `Bearer ${token}` } });
      const outcome = write.status === 403 && read.status === 403 ? "permission-denied" : `write ${write.status} / read ${read.status}`;
      assert.equal(outcome, "permission-denied");
    });

    await step("admin deletes the photo; guest view updates in real time", async () => {
      await showCategory(admin, "Pre Wedding");
      admin.once("dialog", (d) => d.accept());
      const card = admin.getByTestId("gallery-card").filter({ hasText: photoTitle });
      await card.getByRole("button", { name: /remove/i }).click();
      await admin.getByText(/photo removed/i).waitFor({ timeout: 20000 });
      // Evanesco: dismissing the toast dissolves it before removal.
      const toast = admin.locator(".toast-slot").filter({ hasText: /photo removed/i });
      await toast.getByRole("button", { name: "Dismiss" }).click();
      assert.match(await toast.getAttribute("class"), /is-leaving/);
      await toast.waitFor({ state: "detached", timeout: 2000 });
      await guest.getByRole("heading", { name: photoTitle }).waitFor({ state: "detached", timeout: 20000 });
      const gone = await fetch(downloadHref);
      assert.ok([403, 404].includes(gone.status), `deleted file must no longer be served (got ${gone.status})`);
    });

    const mobileCtx = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
    const mobile = await mobileCtx.newPage();
    watch(mobile, "mobile");

    await step("mobile: no custom cursor, no page overflow, bottom nav without RSVP", async () => {
      await signIn(mobile, GUEST.username, GUEST.password);
      await mobile.locator("#gallery").waitFor({ timeout: 20000 });
      assert.equal(await mobile.evaluate(() => document.documentElement.classList.contains("wand-cursor")), false);
      // Reduced motion: spells downgrade to plain cross-fades.
      assert.equal(await mobile.evaluate(() => document.documentElement.classList.contains("reveal-reduced")), true);
      const h2 = mobile.locator("#gallery h2");
      await h2.scrollIntoViewIfNeeded();
      assert.equal(await h2.evaluate((el) => getComputedStyle(el).animationName), "none");
      assert.equal(await h2.evaluate((el) => getComputedStyle(el).maskImage), "none");
      const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 1, `mobile page overflows by ${overflow}px`);
      const nav = mobile.getByRole("navigation", { name: /mobile section navigation/i });
      assert.equal(await nav.getByText(/rsvp/i).count(), 0);
      await nav.getByText("Memories").click();
      await mobile.waitForTimeout(800);
      const track = mobile.getByRole("region", { name: "Wedding events" });
      await track.scrollIntoViewIfNeeded();
      await track.evaluate((el) => el.scrollBy({ left: 300 }));
      await mobile.waitForTimeout(300);
      assert.ok((await track.evaluate((el) => el.scrollLeft)) > 0, "events rail scrolls on mobile");
      assert.equal(await mobile.getByRole("button", { name: /scroll wedding events right/i }).isVisible(), false, "no arrow buttons on mobile");
      await mobile.screenshot({ path: join(SHOTS, "04-guest-mobile.png") });
      // Royal Pangath on a phone: artwork on top, text below, nothing overlapping.
      await mobile.locator("#feast h2").evaluate((el) => el.scrollIntoView({ block: "start" }));
      await mobile.waitForTimeout(500);
      await mobile.screenshot({ path: join(SHOTS, "04b-pangath-mobile.png") });
      // Points live on the home card (not the top bar, where they covered the couple's name).
      assert.equal(await mobile.locator("header").getByTestId("my-points").count(), 0);
      await mobile.getByTestId("my-points").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await mobile.waitForTimeout(400);
      assert.match(await mobile.getByTestId("my-points").textContent(), /your points: \d+/i);
      await mobile.screenshot({ path: join(SHOTS, "04d-points-mobile.png") });
    });

    await step("accessibility audit (axe-core, WCAG 2 A/AA): no critical issues", async () => {
      await guest.bringToFront();
      await guest.evaluate(() => window.scrollTo(0, 0));
      await runAxe(guest, "guest portal (dark)");
      await guest.evaluate(() => document.documentElement.classList.add("lumos"));
      await guest.waitForTimeout(800); // let colour transitions settle
      await runAxe(guest, "guest portal (light)");
      await guest.evaluate(() => document.documentElement.classList.remove("lumos"));
      await admin.getByRole("button", { name: /admin suite/i }).click();
      await admin.getByRole("heading", { name: /admin command suite/i }).waitFor();
      await runAxe(admin, "admin suite");
      writeFileSync(join(SHOTS, "a11y.json"), JSON.stringify(axeReport, null, 2));
      const critical = axeReport.flatMap((r) => r.violations.filter((v) => v.impact === "critical").map((v) => `${r.page}: ${v.id}`));
      assert.deepEqual(critical, []);
    });

    await step("offline resilience: banner while offline, recovers when back online", async () => {
      await guestCtx.setOffline(true);
      await guest.evaluate(() => window.dispatchEvent(new Event("offline")));
      await guest.getByText(/you're offline/i).waitFor({ timeout: 5000 });
      // The portal stays usable from what is already loaded.
      await guest.locator("#gallery").waitFor();
      await guestCtx.setOffline(false);
      await guest.evaluate(() => window.dispatchEvent(new Event("online")));
      await guest.getByText(/you're offline/i).waitFor({ state: "detached", timeout: 10000 });
    });

    await step("phone-width top bar: the Admin Suite button never covers the couple's name", async () => {
      await admin.setViewportSize({ width: 390, height: 844 });
      await admin.evaluate(() => window.scrollTo(0, 0));
      await admin.waitForTimeout(300);
      const btn = await admin.getByRole("button", { name: /^(admin suite|view portal)$/i }).boundingBox();
      const name = await admin.locator("header a").first().boundingBox();
      assert.ok(name.x + name.width <= btn.x + 1, `name (${Math.round(name.x + name.width)}) runs under the button (${Math.round(btn.x)})`);
      await admin.screenshot({ path: join(SHOTS, "04c-admin-header-mobile.png"), clip: { x: 0, y: 0, width: 390, height: 140 } });
      await admin.setViewportSize({ width: 1280, height: 860 });
    });

    await step("no runtime errors in the browser console", async () => {
      assert.deepEqual(consoleErrors, []);
    });
  } finally {
    await browser.close();
    writeFileSync(join(SHOTS, "results.json"), JSON.stringify(results, null, 2));
    const failed = results.filter((r) => !r.ok).length;
    console.log(`\nE2E: ${results.length - failed} passed, ${failed} failed`);
  }
};

main().catch(() => process.exit(1));
