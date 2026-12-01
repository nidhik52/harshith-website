import { describe, expect, it, vi } from "vitest";
import {
  validateImageFile,
  parseDriveLink,
  buildLinkPhoto,
  photoDisplayUrl,
  photoDownloadUrl,
  safeFileName,
  hashFile,
  MAX_UPLOAD_BYTES,
  MEDIA_LIMITS,
  mediaInfo,
  mediaKindOf,
  galleryCategories,
  categoryKeyOf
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
    expect(validateImageFile(file("a.svg", "image/svg+xml", 10))).toMatch(/not a supported file/);
    expect(validateImageFile(file("a.html", "text/html", 10))).toMatch(/not a supported file/);
    expect(validateImageFile(file("a.png", "image/png", 0))).toMatch(/empty/);
    expect(validateImageFile(file("a.png", "image/png", MAX_UPLOAD_BYTES + 1))).toMatch(/limit for photos is 50 MB/);
    expect(validateImageFile(null)).toMatch(/choose a photo, video or audio/);
  });
});

describe("videos and audio", () => {
  it("accepts videos up to 3 GB and audio up to 500 MB", () => {
    expect(validateImageFile(file("clip.mp4", "video/mp4", MEDIA_LIMITS.video))).toBeNull();
    expect(validateImageFile(file("clip.mov", "video/quicktime", 2 * 1024 ** 3))).toBeNull();
    expect(validateImageFile(file("song.mp3", "audio/mpeg", MEDIA_LIMITS.audio))).toBeNull();
    expect(validateImageFile(file("clip.mp4", "video/mp4", MEDIA_LIMITS.video + 1))).toMatch(/limit for videos is 3 GB/);
    expect(validateImageFile(file("song.wav", "audio/wav", MEDIA_LIMITS.audio + 1))).toMatch(/limit for audio files is 500 MB/);
    expect(MEDIA_LIMITS.video).toBe(3 * 1024 ** 3);
  });
  it("works out the type from the extension when the browser gives none", () => {
    expect(mediaInfo(file("IMG_1234.MOV", "", 10))).toEqual({ kind: "video", type: "video/quicktime" });
    expect(mediaInfo(file("voice.m4a", "", 10))).toEqual({ kind: "audio", type: "audio/x-m4a" });
    expect(mediaInfo(file("photo.HEIC", "", 10))).toEqual({ kind: "image", type: "image/heic" });
    expect(mediaInfo(file("movie.avi", "video/x-msvideo", 10))).toBeNull();
  });
  it("labels stored items by kind", () => {
    expect(mediaKindOf({ mediaType: "video" })).toBe("video");
    expect(mediaKindOf({ contentType: "audio/mpeg" })).toBe("audio");
    expect(mediaKindOf({ url: "https://x/y.jpg" })).toBe("image");
  });
  it("fingerprints large files from samples instead of reading them whole", async () => {
    const big = new File([new Uint8Array(70 * 1024 * 1024)], "big.mp4", { type: "video/mp4" });
    const spy = vi.spyOn(big, "arrayBuffer");
    const hash = await hashFile(big);
    expect(hash).toMatch(/^s1-[0-9a-f]{64}$/);
    expect(spy).not.toHaveBeenCalled();
    expect(await hashFile(big)).toBe(hash);
  });
});

describe("gallery categories", () => {
  const events = [
    { id: "evt-mehendi", name: "Mehendi Ceremony" },
    { id: "evt-reception", name: "Grand Wedding Reception" }
  ];
  it("names the ceremony categories exactly like the events, in order", () => {
    expect(galleryCategories(events).map((c) => c.label)).toEqual([
      "Card", "Childhood Memories", "Pre Wedding", "Mehendi Ceremony", "Haldi", "Phool Muddi", "Marriage", "Grand Wedding Reception", "Lovely Memories"
    ]);
    // Before the events exist, a sensible fallback name is used.
    expect(galleryCategories([]).map((c) => c.label)).toContain("Mehendi");
  });
  it("follows an event rename and still finds older photos", () => {
    const renamed = galleryCategories([{ id: "evt-reception", name: "Reception Lunch" }]);
    expect(categoryKeyOf({ category: "Grand Wedding Reception", categoryKey: "evt-reception" }, renamed)).toBe("evt-reception");
    expect(categoryKeyOf({ category: "The Grand Reception" }, renamed)).toBe("evt-reception");
    expect(categoryKeyOf({ category: "Haldi" }, renamed)).toBe("Haldi");
    expect(categoryKeyOf({}, renamed)).toBe("Lovely Memories");
    expect(categoryKeyOf({ category: "Something Else" }, renamed)).toBe("Something Else");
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
