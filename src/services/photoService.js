// Photo storage: Firebase Storage for binaries, Firestore for metadata,
// plus normalisation of Google Drive / external image links.
import { collection, doc, getDocs, query, where, limit, setDoc, deleteDoc, serverTimestamp } from "firebase/firestore";
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from "firebase/storage";
import { COL, sanitize } from "./weddingData";

// Size limits per kind of file – keep in sync with storage.rules / firestore.rules.
const MB = 1024 * 1024;
export const MEDIA_LIMITS = { image: 50 * MB, video: 3 * 1024 * MB, audio: 500 * MB };
export const MAX_UPLOAD_BYTES = MEDIA_LIMITS.image; // photos
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/avif"
];
export const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/3gpp", "video/x-m4v", "video/x-matroska"];
export const ALLOWED_AUDIO_TYPES = [
  "audio/mpeg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/aac",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/webm",
  "audio/flac",
  "audio/opus",
  "audio/amr",
  "audio/3gpp"
];
// Phones and some browsers leave file.type empty (or generic) for these.
const TYPE_BY_EXTENSION = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
  heic: "image/heic", heif: "image/heif", avif: "image/avif",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", "3gp": "video/3gpp", m4v: "video/x-m4v", mkv: "video/x-matroska",
  mp3: "audio/mpeg", m4a: "audio/x-m4a", aac: "audio/aac", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg",
  opus: "audio/opus", flac: "audio/flac", amr: "audio/amr"
};
export const ACCEPTED_FILE_INPUT = [
  "image/*",
  "video/*",
  "audio/*",
  ...Object.keys(TYPE_BY_EXTENSION).map((ext) => `.${ext}`)
].join(",");

const formatBytes = (bytes) => (bytes >= 1024 * MB ? `${(bytes / (1024 * MB)).toFixed(1)} GB` : `${(bytes / MB).toFixed(1)} MB`);
const formatLimit = (bytes) => (bytes >= 1024 * MB ? `${bytes / (1024 * MB)} GB` : `${bytes / MB} MB`);

/** Works out what kind of media a file is: { kind: "image" | "video" | "audio", type } or null. */
export const mediaInfo = (file) => {
  const ext = String(file?.name || "").split(".").pop().toLowerCase();
  const declared = String(file?.type || "").toLowerCase();
  const candidates = [declared, TYPE_BY_EXTENSION[ext]].filter(Boolean);
  for (const type of candidates) {
    if (ALLOWED_IMAGE_TYPES.includes(type)) return { kind: "image", type };
    if (ALLOWED_VIDEO_TYPES.includes(type)) return { kind: "video", type };
    if (ALLOWED_AUDIO_TYPES.includes(type)) return { kind: "audio", type };
  }
  return null;
};

/** Kind of a stored gallery item, for display. */
export const mediaKindOf = (photo) => {
  if (photo?.mediaType === "video" || String(photo?.contentType || "").startsWith("video/")) return "video";
  if (photo?.mediaType === "audio" || String(photo?.contentType || "").startsWith("audio/")) return "audio";
  return "image";
};

export const PHOTO_CATEGORIES = [
  "Card",
  "Childhood Memories",
  "Pre Wedding",
  "Mehendi",
  "Haldi",
  "Phool Muddi",
  "Marriage",
  "The Grand Reception",
  "Lovely Memories"
];

// Gallery categories in display order. The ceremony ones are tied to an event
// and always show that event's current name from Admin Suite → Event Details
// (e.g. "Mehendi Ceremony", "Grand Wedding Reception"); `fallback` is the name
// used before the event exists, and older photos filed under it still match.
export const GALLERY_CATEGORY_SLOTS = [
  { key: "Card" },
  { key: "Childhood Memories" },
  { key: "Pre Wedding" },
  { key: "evt-mehendi", eventId: "evt-mehendi", fallback: "Mehendi" },
  { key: "Haldi" },
  { key: "Phool Muddi" },
  { key: "Marriage" },
  { key: "evt-reception", eventId: "evt-reception", fallback: "The Grand Reception" },
  { key: "Lovely Memories" }
];

/** [{ key, label, eventId?, aliases }] using the live event names. */
export const galleryCategories = (events = []) =>
  GALLERY_CATEGORY_SLOTS.map((slot) => {
    if (!slot.eventId) return { key: slot.key, label: slot.key, aliases: [] };
    const name = String(events.find((e) => e.id === slot.eventId)?.name || "").trim();
    return { key: slot.key, eventId: slot.eventId, label: name || slot.fallback, aliases: [slot.fallback] };
  });

/** Which category a gallery item belongs to (a key from galleryCategories, or its own label). */
export const categoryKeyOf = (photo, categories) => {
  if (photo?.categoryKey && categories.some((c) => c.key === photo.categoryKey)) return photo.categoryKey;
  const label = photo?.category || "Lovely Memories";
  const hit = categories.find((c) => c.label === label || c.aliases.includes(label));
  return hit ? hit.key : label;
};

export const validateMediaFile = (file) => {
  if (!file) return "Please choose a photo, video or audio file to upload.";
  const info = mediaInfo(file);
  if (!info) {
    return `"${file.name}" is not a supported file. Photos: JPEG, PNG, WebP, GIF, HEIC, AVIF. Videos: MP4, MOV, WebM, 3GP, MKV. Audio: MP3, M4A, AAC, WAV, OGG, FLAC, Opus.`;
  }
  if (file.size <= 0) return `"${file.name}" is empty.`;
  const limit = MEDIA_LIMITS[info.kind];
  if (file.size > limit) {
    const what = info.kind === "image" ? "photos" : info.kind === "video" ? "videos" : "audio files";
    return `"${file.name}" is ${formatBytes(file.size)}. The limit for ${what} is ${formatLimit(limit)}.`;
  }
  return null;
};
// Kept for existing callers.
export const validateImageFile = validateMediaFile;

const toHex = (buffer) =>
  Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

// Fingerprint used to stop the same file being uploaded twice. Files up to
// 64 MB are hashed whole; larger ones (videos) are hashed from their size and
// samples of the start, middle and end, so a 3 GB video is never read into memory.
const FULL_HASH_LIMIT = 64 * MB;
const SAMPLE = 4 * MB;
export const hashFile = async (file) => {
  try {
    if (file.size <= FULL_HASH_LIMIT) {
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      return toHex(digest);
    }
    const mid = Math.floor(file.size / 2 - SAMPLE / 2);
    const parts = [file.slice(0, SAMPLE), file.slice(mid, mid + SAMPLE), file.slice(file.size - SAMPLE)];
    const header = new TextEncoder().encode(`size:${file.size};`);
    const bytes = new Uint8Array(await new Blob([header, ...parts]).arrayBuffer());
    return `s1-${toHex(await crypto.subtle.digest("SHA-256", bytes))}`;
  } catch {
    return `meta-${file.name}-${file.size}-${file.lastModified || 0}`;
  }
};

export const safeFileName = (name) => {
  const cleaned = String(name || "photo")
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/-*\.-*/g, ".")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(-80);
  return cleaned || "photo";
};

export const findDuplicateByHash = async (db, contentHash) => {
  const snap = await getDocs(query(collection(db, COL.photos), where("contentHash", "==", contentHash), limit(1)));
  return snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() };
};

export class DuplicatePhotoError extends Error {
  constructor(existing) {
    super(`This file is already in the gallery as "${existing.title || "Untitled"}".`);
    this.name = "DuplicatePhotoError";
    this.existing = existing;
  }
}

/**
 * Uploads a file to Storage and records its metadata in Firestore.
 * The uploaded object is removed again if the metadata write fails, so no
 * orphaned files are left behind.
 */
export const uploadPhoto = async (
  { db, storage },
  { file, title, category, categoryKey, caption, uploadedBy, uploaderName },
  { onProgress, onTask } = {}
) => {
  const problem = validateMediaFile(file);
  if (problem) throw new Error(problem);
  const info = mediaInfo(file);

  const contentHash = await hashFile(file);
  const duplicate = await findDuplicateByHash(db, contentHash);
  if (duplicate) throw new DuplicatePhotoError(duplicate);

  const photoRef = doc(collection(db, COL.photos));
  const fileName = safeFileName(file.name);
  const storagePath = `gallery/${photoRef.id}/${fileName}`;
  const objectRef = ref(storage, storagePath);

  const task = uploadBytesResumable(objectRef, file, {
    contentType: info.type,
    // Lets the "Download" button save the file instead of navigating to it.
    contentDisposition: `attachment; filename="${fileName}"`,
    cacheControl: "public, max-age=31536000, immutable",
    // uploadedBy lets Storage rules allow guests to delete only their own files.
    customMetadata: { photoId: photoRef.id, contentHash, uploadedBy: uploadedBy || "" }
  });
  onTask?.(task);

  await new Promise((resolve, reject) => {
    task.on(
      "state_changed",
      (snap) => onProgress?.(snap.totalBytes ? snap.bytesTransferred / snap.totalBytes : 0),
      reject,
      resolve
    );
  });

  try {
    const url = await getDownloadURL(objectRef);
    const photo = sanitize({
      title: String(title || file.name.replace(/\.[^.]+$/, "")).trim().slice(0, 140),
      category: category || "Lovely Memories",
      ...(categoryKey ? { categoryKey: String(categoryKey).slice(0, 80) } : {}),
      caption: String(caption || "").trim().slice(0, 500),
      source: "storage",
      url,
      storagePath,
      contentHash,
      contentType: info.type,
      mediaType: info.kind,
      size: file.size,
      fileName,
      uploadedBy: uploadedBy || null,
      uploaderName: String(uploaderName || "").slice(0, 120)
    });
    await setDoc(photoRef, { ...photo, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    return { id: photoRef.id, ...photo };
  } catch (error) {
    await deleteObject(objectRef).catch(() => {});
    throw error;
  }
};

// ---------- Google Drive / external links ----------
const DRIVE_FILE_PATTERNS = [
  /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/,
  /drive\.google\.com\/(?:open|uc|thumbnail)\?(?:.*&)?id=([a-zA-Z0-9_-]{10,})/,
  /docs\.google\.com\/uc\?(?:.*&)?id=([a-zA-Z0-9_-]{10,})/,
  /lh\d\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/
];

export const parseDriveLink = (rawUrl) => {
  let url;
  try {
    url = new URL(String(rawUrl || "").trim());
  } catch {
    return null;
  }
  const href = url.href;
  if (!/(^|\.)google(usercontent)?\.com$/.test(url.hostname)) return null;
  const folder = href.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]{10,})/);
  if (folder) return { kind: "folder", id: folder[1] };
  for (const pattern of DRIVE_FILE_PATTERNS) {
    const match = href.match(pattern);
    if (match) return { kind: "file", id: match[1] };
  }
  return null;
};

export const driveImageUrl = (id, width = 1600) =>
  `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${width}`;
export const driveDownloadUrl = (id) =>
  `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;
export const driveOpenUrl = (kind, id) =>
  kind === "folder"
    ? `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`
    : `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;

export const isSafeHttpUrl = (value) => {
  const text = String(value || "").trim();
  if (!text) return false;
  if (text.startsWith("/") && !text.startsWith("//")) return true; // site-relative asset
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
};

// Builds the Firestore record for a photo that is referenced by link.
export const buildLinkPhoto = ({ url, title, category, categoryKey, caption }) => {
  const trimmed = String(url || "").trim();
  if (!isSafeHttpUrl(trimmed)) throw new Error("Please enter a valid http(s) image or Google Drive link.");
  const drive = parseDriveLink(trimmed);
  const base = {
    title: String(title || "").trim().slice(0, 140) || "Untitled memory",
    category: category || "Lovely Memories",
    ...(categoryKey ? { categoryKey: String(categoryKey).slice(0, 80) } : {}),
    caption: String(caption || "").trim().slice(0, 500)
  };
  if (drive) {
    return {
      ...base,
      source: drive.kind === "folder" ? "drive-folder" : "drive",
      driveId: drive.id,
      url: drive.kind === "folder" ? driveOpenUrl("folder", drive.id) : driveImageUrl(drive.id),
      originalUrl: trimmed
    };
  }
  return { ...base, source: "url", url: trimmed };
};

export const addLinkPhoto = async (db, input, uploadedBy, uploaderName = "") => {
  const photo = buildLinkPhoto(input);
  const photoRef = doc(collection(db, COL.photos));
  await setDoc(photoRef, sanitize({ ...photo, uploadedBy: uploadedBy || null, uploaderName: String(uploaderName).slice(0, 120), createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  return { id: photoRef.id, ...photo };
};

// What <img src> should use for a photo record (legacy records only have `url`).
export const photoDisplayUrl = (photo) => {
  if (!photo) return "";
  if (photo.source === "drive" && photo.driveId) return driveImageUrl(photo.driveId);
  if (photo.source === "drive-folder") return "";
  const drive = !photo.source ? parseDriveLink(photo.url) : null;
  if (drive?.kind === "file") return driveImageUrl(drive.id);
  return photo.url || "";
};

export const photoDownloadUrl = (photo) => {
  if (!photo) return "";
  if (photo.source === "drive" && photo.driveId) return driveDownloadUrl(photo.driveId);
  if (photo.source === "drive-folder") return photo.url;
  return photo.url || "";
};

// Re-resolves a Storage download URL (e.g. after a token was revoked).
export const refreshStorageUrl = async (storage, photo) => {
  if (!photo?.storagePath) return null;
  try {
    return await getDownloadURL(ref(storage, photo.storagePath));
  } catch {
    return null;
  }
};

/**
 * Deletes a photo: Storage object first (missing objects are fine), then the
 * metadata. If the Storage delete fails the metadata is kept so the admin can retry.
 */
export const deletePhotoRecord = async ({ db, storage }, photo) => {
  if (photo.storagePath) {
    try {
      await deleteObject(ref(storage, photo.storagePath));
    } catch (error) {
      if (error?.code !== "storage/object-not-found") throw error;
    }
  }
  await deleteDoc(doc(db, COL.photos, photo.id));
};
