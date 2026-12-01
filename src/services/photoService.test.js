import { describe, expect, it } from "vitest";
import {
  validateImageFile,
  parseDriveLink,
  buildLinkPhoto,
  photoDisplayUrl,
  photoDownloadUrl,
  safeFileName,
  hashFile,
  MAX_UPLOAD_BYTES
} from "./photoService";

const file = (name, type, size) => {
  const f = new File([new Uint8Array(Math.min(size, 16))], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};

describe("validateImageFile", () => {
  it("accepts supported images within the limit", () => {
    expect(validateImageFile(file("a.jpg", "image/jpeg", 1000))).toBeNull();
    expect(validateImageFile(file("a.heic", "image/heic", MAX_UPLOAD_BYTES))).toBeNull();
  });
  it("rejects other types, empty and oversized files", () => {
    expect(validateImageFile(file("a.svg", "image/svg+xml", 10))).toMatch(/not a supported image/);
    expect(validateImageFile(file("a.html", "text/html", 10))).toMatch(/not a supported image/);
    expect(validateImageFile(file("a.png", "image/png", 0))).toMatch(/empty/);
    expect(validateImageFile(file("a.png", "image/png", MAX_UPLOAD_BYTES + 1))).toMatch(/limit is 50 MB/);
    expect(validateImageFile(null)).toMatch(/choose a photo/);
  });
});

describe("Google Drive links", () => {
  it("recognises file and folder links in their common forms", () => {
    expect(parseDriveLink("https://drive.google.com/file/d/1AbCdEfGhIjKl/view?usp=sharing")).toEqual({ kind: "file", id: "1AbCdEfGhIjKl" });
    expect(parseDriveLink("https://drive.google.com/open?id=1AbCdEfGhIjKl")).toEqual({ kind: "file", id: "1AbCdEfGhIjKl" });
    expect(parseDriveLink("https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKl")).toEqual({ kind: "file", id: "1AbCdEfGhIjKl" });
    expect(parseDriveLink("https://drive.google.com/drive/u/0/folders/1FolderIdXyz123")).toEqual({ kind: "folder", id: "1FolderIdXyz123" });
  });
  it("ignores non-Drive and look-alike hosts", () => {
    expect(parseDriveLink("https://example.com/file/d/1AbCdEfGhIjKl")).toBeNull();
    expect(parseDriveLink("https://drive.google.com.evil.example/file/d/1AbCdEfGhIjKl/view")).toBeNull();
    expect(parseDriveLink("not a url")).toBeNull();
  });
  it("builds display and download URLs for Drive photos", () => {
    const photo = buildLinkPhoto({ url: "https://drive.google.com/file/d/1AbCdEfGhIjKl/view", title: "T" });
    expect(photo.source).toBe("drive");
    expect(photoDisplayUrl(photo)).toContain("drive.google.com/thumbnail?id=1AbCdEfGhIjKl");
    expect(photoDownloadUrl(photo)).toContain("uc?export=download&id=1AbCdEfGhIjKl");
  });
  it("handles legacy records that only have a Drive url", () => {
    expect(photoDisplayUrl({ url: "https://drive.google.com/file/d/1AbCdEfGhIjKl/view" })).toContain("thumbnail?id=1AbCdEfGhIjKl");
  });
});

describe("buildLinkPhoto", () => {
  it("rejects javascript: and malformed URLs", () => {
    expect(() => buildLinkPhoto({ url: "javascript:alert(1)" })).toThrow(/valid http/);
    expect(() => buildLinkPhoto({ url: "" })).toThrow();
  });
  it("keeps plain image links and defaults", () => {
    expect(buildLinkPhoto({ url: "https://example.com/a.jpg" })).toMatchObject({ source: "url", title: "Untitled memory", category: "Lovely Memories" });
  });
});

describe("helpers", () => {
  it("sanitises file names for Storage paths", () => {
    expect(safeFileName("../../My Photo (1).JPG")).toBe("My-Photo-1.JPG");
    expect(safeFileName("a/b\\c.png")).toBe("a-b-c.png");
    expect(safeFileName("")).toBe("photo");
  });
  it("hashes identical content identically", async () => {
    const a = new File(["same"], "a.png", { type: "image/png" });
    const b = new File(["same"], "b.png", { type: "image/png" });
    const c = new File(["diff"], "c.png", { type: "image/png" });
    expect(await hashFile(a)).toBe(await hashFile(b));
    expect(await hashFile(a)).not.toBe(await hashFile(c));
  });
});
