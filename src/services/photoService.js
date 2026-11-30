// Photo storage: Firebase Storage for binaries, Firestore for metadata,
// plus normalisation of Google Drive / external image links.
import { collection, doc, getDocs, query, where, limit, setDoc, deleteDoc, serverTimestamp } from "firebase/firestore";
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from "firebase/storage";
import { COL, sanitize } from "./weddingData";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // keep in sync with storage.rules
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/avif"
];

export const PHOTO_CATEGORIES = [
  "Card",
  "Childhood Memories",
  "Pre Wedding",
  "Haldi",
  "Phool Muddi",
  "Marriage",
  "Lovely Memories"
];

export const validateImageFile = (file) => {
  if (!file) return "Please choose a photo to upload.";
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return `"${file.name}" is not a supported image (JPEG, PNG, WebP, GIF, HEIC or AVIF).`;
  }
  if (file.size <= 0) return `"${file.name}" is empty.`;
  if (file.size > MAX_UPLOAD_BYTES) {
    return `"${file.name}" is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${MAX_UPLOAD_BYTES / 1048576} MB.`;
  }
  return null;
};

const toHex = (buffer) =>
  Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

// SHA-256 of the file contents, used to stop the same photo being uploaded twice.
export const hashFile = async (file) => {
  try {
    const data = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", data);
    return toHex(digest);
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
    super(`This photo is already in the gallery as "${existing.title || "Untitled"}".`);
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
  { file, title, category, caption, uploadedBy, uploaderName },
  { onProgress, onTask } = {}
) => {
  const problem = validateImageFile(file);
  if (problem) throw new Error(problem);

  const contentHash = await hashFile(file);
  const duplicate = await findDuplicateByHash(db, contentHash);
  if (duplicate) throw new DuplicatePhotoError(duplicate);

  const photoRef = doc(collection(db, COL.photos));
  const fileName = safeFileName(file.name);
  const storagePath = `gallery/${photoRef.id}/${fileName}`;
  const objectRef = ref(storage, storagePath);

  const task = uploadBytesResumable(objectRef, file, {
    contentType: file.type,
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
      caption: String(caption || "").trim().slice(0, 500),
      source: "storage",
      url,
      storagePath,
      contentHash,
      contentType: file.type,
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
export const buildLinkPhoto = ({ url, title, category, caption }) => {
  const trimmed = String(url || "").trim();
  if (!isSafeHttpUrl(trimmed)) throw new Error("Please enter a valid http(s) image or Google Drive link.");
  const drive = parseDriveLink(trimmed);
  const base = {
    title: String(title || "").trim().slice(0, 140) || "Untitled memory",
    category: category || "Lovely Memories",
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
