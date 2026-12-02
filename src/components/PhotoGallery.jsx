import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWedding } from "../context/WeddingContext";
import {
  Plus,
  X,
  Trash2,
  Maximize2,
  Download,
  UploadCloud,
  Link2,
  ImageOff,
  FolderOpen,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Images,
  ArrowRight,
  Play,
  Music
} from "lucide-react";
import { HorizontalScroller } from "./HorizontalScroller";
import { track } from "../services/telemetry";
import { INITIAL_PHOTOS } from "../data/mockData";
import { castProtego, evanesco, portkeyTug, usePortkey } from "./magic/spells";
import {
  galleryCategories,
  categoryKeyOf,
  MEDIA_LIMITS,
  ACCEPTED_FILE_INPUT,
  mediaKindOf,
  validateImageFile,
  mediaInfo,
  photoDisplayUrl,
  photoDownloadUrl,
  refreshStorageUrl,
  parseDriveLink,
  DuplicatePhotoError
} from "../services/photoService";


const REPARO_TILES = Array.from({ length: 9 }, (_, i) => ({
  x: `${((i * 37) % 30) - 15}px`,
  y: `${((i * 53) % 30) - 15}px`,
  r: `${((i * 71) % 40) - 20}deg`
}));

// Gallery media with graceful fallback: retries a fresh Storage URL once, then
// shows a placeholder. Photos render as images; videos as a still frame on the
// card and a player when opened (`controls`); audio as a card with a player.
const GalleryImage = ({ photo, className, alt, eager = false, controls = false, badge = true }) => {
  const { firebase } = useWedding();
  const [src, setSrc] = useState(() => photoDisplayUrl(photo));
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const retried = useRef(false);

  useEffect(() => {
    setSrc(photoDisplayUrl(photo));
    setFailed(false);
    setLoaded(false);
    retried.current = false;
  }, [photo]);

  const onError = async () => {
    if (!retried.current && photo.storagePath && firebase?.storage) {
      retried.current = true;
      const fresh = await refreshStorageUrl(firebase.storage, photo);
      if (fresh && fresh !== src) {
        setSrc(fresh);
        return;
      }
    }
    setFailed(true);
  };

  if (photo.source === "drive-folder") {
    return (
      <div className={`${className} flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0F4C81]/40 to-[#2E6F40]/40 text-amber-200`}>
        <FolderOpen className="w-10 h-10" />
        <span className="text-xs font-semibold">Google Drive album</span>
      </div>
    );
  }

  const kind = mediaKindOf(photo);

  if (failed || !src) {
    return (
      <div className={`${className} flex flex-col items-center justify-center gap-2 bg-slate-950 text-slate-400 text-center px-4`} role="img" aria-label={`${alt} (unavailable)`}>
        <ImageOff className="w-8 h-8" />
        <span className="text-[11px]">
          {photo.source === "drive"
            ? "This Google Drive photo isn't shared publicly, or the link is invalid."
            : `This ${kind === "image" ? "photo" : kind === "video" ? "video" : "recording"} is currently unavailable.`}
        </span>
      </div>
    );
  }

  if (kind === "video") {
    return controls ? (
      <video src={src} controls playsInline preload="metadata" onError={onError} onPlay={() => track("media_play", { media_type: "video" })} className={className} aria-label={alt} data-testid="gallery-video" />
    ) : (
      <>
        {/* #t= shows a frame from half a second in as the card's still */}
        <video src={`${src}#t=0.5`} muted playsInline preload="metadata" onError={onError} className={className} aria-hidden="true" tabIndex={-1} data-testid="gallery-video" />
        {badge && <span className="absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden="true">
          <span className="p-3.5 rounded-full bg-slate-950/70 border border-amber-400/60 text-amber-200 shadow-[0_0_24px_rgba(212,175,55,0.35)]">
            <Play className="w-6 h-6 translate-x-0.5" fill="currentColor" />
          </span>
        </span>}
      </>
    );
  }

  if (kind === "audio") {
    return (
      <div className={`${controls ? "w-full p-8" : className} flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#0F4C81]/50 via-slate-950 to-[#2E6F40]/50 text-amber-200`}>
        <span className="p-4 rounded-full border border-amber-400/50 bg-slate-950/60">
          <Music className="w-8 h-8" />
        </span>
        <span className="audio-bars" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} style={{ animationDelay: `${(i * 97) % 600}ms` }} />
          ))}
        </span>
        {controls && <audio src={src} controls preload="metadata" onError={onError} onPlay={() => track("media_play", { media_type: "audio" })} className="w-full max-w-md" aria-label={alt} data-testid="gallery-audio" />}
      </div>
    );
  }

  return (
    <>
      <img
        src={src}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={onError}
        onLoad={() => setLoaded(true)}
        className={className}
      />
      {/* Reparo: tiles snap together while the photo loads */}
      <div className={`reparo-tiles ${loaded ? "is-done" : ""}`} aria-hidden="true">
        {REPARO_TILES.map((t, i) => (
          <span key={i} style={{ "--rx": t.x, "--ry": t.y, "--rr": t.r, animationDelay: `${i * 35}ms, ${520 + i * 35}ms` }} />
        ))}
      </div>
    </>
  );
};

const DownloadButton = ({ photo, className = "" }) => {
  const href = photoDownloadUrl(photo);
  if (!href) return null;
  const isFolder = photo.source === "drive-folder";
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      download={photo.source === "url" && href.startsWith("/") ? "" : undefined}
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 ${className}`}
    >
      {isFolder ? <FolderOpen className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
      <span>{isFolder ? "Open album" : "Download"}</span>
    </a>
  );
};

// ---------------- Add photos (any signed-in guest or admin) ----------------
const AddPhotosModal = ({ onClose, origin }) => {
  const { uploadPhoto, addPhoto, notify } = useWedding();
  const panelRef = usePortkey(origin);
  const [mode, setMode] = useState("upload");
  const { events } = useWedding();
  const categoryOptions = useMemo(() => galleryCategories(events), [events]);
  const [category, setCategory] = useState("Pre Wedding"); // a category key
  // What is stored with the photo: the category's current label, plus the event
  // it belongs to for ceremony categories (so later renames still match).
  const chosen = categoryOptions.find((c) => c.key === category) || { key: category, label: category };
  const categoryFields = { category: chosen.label, ...(chosen.eventId ? { categoryKey: chosen.key } : {}) };
  const [caption, setCaption] = useState("");
  const [title, setTitle] = useState("");
  const [link, setLink] = useState("");
  const [queue, setQueue] = useState([]); // {key,file,status,progress,error,task}
  const [busy, setBusy] = useState(false);
  const [linkError, setLinkError] = useState("");

  const updateItem = (key, patch) => setQueue((q) => q.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const addFiles = (fileList) => {
    const files = Array.from(fileList || []);
    setQueue((q) => [
      ...q,
      ...files.map((file) => {
        const error = validateImageFile(file);
        if (error) requestAnimationFrame(() => castProtego(panelRef.current));
        return { key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`, file, status: error ? "invalid" : "ready", progress: 0, error };
      })
    ]);
  };

  const startUploads = async () => {
    setBusy(true);
    let ok = 0;
    for (const item of queue) {
      if (item.status !== "ready" && item.status !== "failed") continue;
      updateItem(item.key, { status: "uploading", progress: 0, error: null });
      try {
        await uploadPhoto(
          item.file,
          { title: queue.length === 1 && title ? title : undefined, ...categoryFields, caption },
          {
            onProgress: (p) => updateItem(item.key, { progress: p }),
            onTask: (task) => updateItem(item.key, { task })
          }
        );
        updateItem(item.key, { status: "done", progress: 1, task: null });
        track("memory_upload", { media_type: mediaInfo(item.file)?.kind || "unknown", size_mb: Math.round(item.file.size / 1048576) });
        ok += 1;
      } catch (error) {
        const cancelled = error?.code === "storage/canceled";
        updateItem(item.key, {
          status: error instanceof DuplicatePhotoError ? "duplicate" : cancelled ? "cancelled" : "failed",
          error: cancelled ? "Upload cancelled." : error?.code === "storage/unauthorized" ? "Upload rejected: please sign in again. Photos can be up to 50 MB, videos up to 3 GB and audio up to 500 MB." : error.message,
          task: null
        });
      }
    }
    setBusy(false);
    if (ok) notify(`${ok} file${ok > 1 ? "s" : ""} uploaded – visible to every guest.`, "success");
  };

  const submitLink = async (e) => {
    e.preventDefault();
    setLinkError("");
    setBusy(true);
    try {
      await addPhoto({ url: link, title, ...categoryFields, caption });
      onClose();
    } catch (error) {
      setLinkError(error.message);
      castProtego(panelRef.current);
    } finally {
      setBusy(false);
    }
  };

  const drive = parseDriveLink(link);
  const pending = queue.some((i) => i.status === "ready" || i.status === "failed");

  return (
    <div className="veil-in fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Add photos to gallery">
      <div ref={panelRef} className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-slate-900 border border-[#D4AF37]/40 rounded-3xl p-6 shadow-2xl space-y-4 custom-scrollbar">
        <div className="flex items-center justify-between">
          <h3 className="font-playfair text-xl font-bold text-white">Add to Visual Memories</h3>
          <button type="button" aria-label="Close" onClick={onClose} disabled={busy} className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white disabled:opacity-50">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs" role="tablist">
          {[
            ["upload", "Upload files", UploadCloud],
            ["link", "Image / Drive link", Link2]
          ].map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              onClick={() => setMode(id)}
              className={`py-2 rounded-xl flex items-center justify-center gap-1.5 font-semibold border ${mode === id ? "bg-gradient-to-r from-[#0F4C81] to-[#2E6F40] text-white border-[#D4AF37]/60" : "bg-slate-950 text-slate-400 border-slate-800"}`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="block">
            <span className="block text-slate-300 font-semibold mb-1">Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white focus:border-amber-400 focus:outline-none">
              {categoryOptions.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="block text-slate-300 font-semibold mb-1">Title {mode === "upload" && "(single file)"}</span>
            <input type="text" maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Maravanthe Golden Sunset" className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white focus:border-amber-400 focus:outline-none" />
          </label>
          <label className="block sm:col-span-2">
            <span className="block text-slate-300 font-semibold mb-1">Caption</span>
            <textarea rows="2" maxLength={500} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="A short memory or description..." className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white focus:border-amber-400 focus:outline-none resize-none" />
          </label>
        </div>

        {mode === "upload" ? (
          <div className="space-y-3 text-xs">
            <label
              className="flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border-2 border-dashed border-amber-500/40 bg-slate-950/70 text-slate-300 cursor-pointer hover:border-amber-400"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                addFiles(e.dataTransfer.files);
              }}
            >
              <UploadCloud className="w-7 h-7 text-amber-300" />
              <span className="font-semibold">Choose photos, videos or audio, or drop them here</span>
              <span className="text-[10px] text-slate-500 text-center">Photos up to {MEDIA_LIMITS.image / 1048576} MB • videos up to {MEDIA_LIMITS.video / 1073741824} GB • audio up to {MEDIA_LIMITS.audio / 1048576} MB</span>
              <input type="file" multiple accept={ACCEPTED_FILE_INPUT} className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} data-testid="photo-file-input" />
            </label>

            {queue.length > 0 && (
              <ul className="space-y-2" aria-label="Upload queue">
                {queue.map((item) => (
                  <li key={item.key} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-slate-200">{item.file.name}</span>
                      <span className="flex items-center gap-2 flex-shrink-0">
                        {item.status === "done" && <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-label="Uploaded" />}
                        {["invalid", "failed", "duplicate", "cancelled"].includes(item.status) && <AlertTriangle className="w-4 h-4 text-amber-400" />}
                        {item.status === "uploading" && item.task && (
                          <button type="button" onClick={() => item.task.cancel()} className="text-[10px] text-red-300 hover:underline">Cancel</button>
                        )}
                        {!["uploading", "done"].includes(item.status) && (
                          <button type="button" aria-label={`Remove ${item.file.name}`} onClick={() => setQueue((q) => q.filter((i) => i.key !== item.key))} className="text-slate-500 hover:text-white"><X className="w-3.5 h-3.5" /></button>
                        )}
                      </span>
                    </div>
                    {(item.status === "uploading" || item.status === "done") && (
                      <div className="mt-2 h-1.5 rounded-full bg-slate-800 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(item.progress * 100)}>
                        <div className="h-full bg-gradient-to-r from-[#0F4C81] via-[#D4AF37] to-[#2E6F40] transition-[width] duration-200" style={{ width: `${Math.round(item.progress * 100)}%` }} />
                      </div>
                    )}
                    {item.error && <p className="mt-1 text-[10px] text-amber-300">{item.error}</p>}
                  </li>
                ))}
              </ul>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} disabled={busy} className="py-2 px-4 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-50">Close</button>
              <button type="button" onClick={startUploads} disabled={busy || !pending} className="py-2 px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-600 text-slate-950 font-bold disabled:opacity-50 flex items-center gap-1.5">
                {busy && <RefreshCw className="w-3.5 h-3.5 animate-spin" />} {busy ? "Uploading…" : "Upload"}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submitLink} className="space-y-3 text-xs">
            <label className="block">
              <span className="block text-slate-300 font-semibold mb-1">Image URL or Google Drive link *</span>
              <input type="url" required value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://drive.google.com/file/d/…/view" className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white focus:border-amber-400 focus:outline-none" />
            </label>
            {drive && (
              <p className="text-[11px] text-cyan-200 bg-blue-950/50 border border-blue-800/50 rounded-xl p-2.5">
                {drive.kind === "folder"
                  ? "Google Drive folder detected – guests will see an “Open album” card."
                  : "Google Drive file detected."}{" "}
                The file or folder must be shared as “Anyone with the link can view”, otherwise guests will see an
                “unavailable” placeholder. Nothing in your Drive is made public automatically.
              </p>
            )}
            {linkError && <p role="alert" className="text-red-300">{linkError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} className="py-2 px-4 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700">Cancel</button>
              <button type="submit" disabled={busy} className="py-2 px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-600 text-slate-950 font-bold disabled:opacity-50">Add Photo</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

// ---------------- Gallery ----------------

// Cover for a category box: its newest photo, else a video frame, else whatever is there.
const categoryCover = (items) =>
  items.find((p) => mediaKindOf(p) === "image" && p.source !== "drive-folder") ||
  items.find((p) => mediaKindOf(p) === "video") ||
  items[0] ||
  null;

const countLabel = (items) => {
  const n = { image: 0, video: 0, audio: 0 };
  items.forEach((p) => {
    n[mediaKindOf(p)] += 1;
  });
  const parts = [];
  if (n.image) parts.push(`${n.image} photo${n.image > 1 ? "s" : ""}`);
  if (n.video) parts.push(`${n.video} video${n.video > 1 ? "s" : ""}`);
  if (n.audio) parts.push(`${n.audio} recording${n.audio > 1 ? "s" : ""}`);
  return parts.join(" · ");
};
export const PhotoGallery = () => {
  const { photos: storedPhotos, events, deletePhoto, currentUser } = useWedding();
  const isAdmin = currentUser?.role === "admin";
  // Everyone signed in may share photos; guests may remove only their own.
  const canRemove = (photo) => !photo.fromCeremony && (isAdmin || (photo.uploadedBy && photo.uploadedBy === currentUser?.uid));
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [activePhoto, setActivePhoto] = useState(null);
  const [lightboxOrigin, setLightboxOrigin] = useState(null);
  const [addModalOrigin, setAddModalOrigin] = useState(null);
  const isAddModalOpen = Boolean(addModalOrigin);
  const lightboxRef = usePortkey(lightboxOrigin);
  const [deletingId, setDeletingId] = useState(null);

  // "All Memories" shows one box per category: the category as its heading and
  // its newest photo as the cover (photos arrive newest first). Choosing a
  // category – or clicking its box – shows everything in it.
  // Ceremony categories (Mehendi, Reception) take their names from the events.
  const baseCategories = useMemo(() => galleryCategories(events), [events]);
  const keyOf = (photo) => categoryKeyOf(photo, baseCategories);
  // Every category always shows the artwork it was set up with (the default
  // gallery content), even if that stored copy is missing or was removed. For
  // the Mehendi and Reception categories it is the event's own picture from the
  // Ceremonies section. These defaults are read-only; anything people add is
  // shown alongside them, and a stored copy of the same picture is not repeated.
  const photos = useMemo(() => {
    const defaults = INITIAL_PHOTOS.flatMap((d) => {
      const key = categoryKeyOf(d, baseCategories);
      const cat = baseCategories.find((c) => c.key === key);
      const event = cat?.eventId ? events.find((e) => e.id === cat.eventId) : null;
      const url = event?.coverImage || d.url;
      const already = storedPhotos.some((p) => p.id === d.id || (categoryKeyOf(p, baseCategories) === key && p.url === url));
      if (already || !url) return [];
      return [
        {
          ...d,
          id: `default-${d.id}`,
          title: event?.name || d.title,
          category: cat?.label || d.category,
          categoryKey: key,
          url,
          source: "url",
          fromCeremony: true
        }
      ];
    });
    return [...storedPhotos, ...defaults];
  }, [storedPhotos, events, baseCategories]);
  const extraCategories = [...new Set(photos.map(keyOf))]
    .filter((k) => !baseCategories.some((c) => c.key === k))
    .map((k) => ({ key: k, label: k, aliases: [] }));
  const allCategories = [...baseCategories, ...extraCategories];
  const labelOf = (key) => allCategories.find((c) => c.key === key)?.label || key;
  const categoryBoxes = allCategories.map(({ key, label }) => {
    const items = photos.filter((p) => keyOf(p) === key);
    return { key, name: label, items, cover: categoryCover(items) };
  });
  const filteredPhotos = selectedCategory === "all" ? [] : photos.filter((p) => keyOf(p) === selectedCategory);
  const openCategory = (name) => {
    track("gallery_category", { category: labelOf(name) });
    setSelectedCategory(name);
    requestAnimationFrame(() => document.getElementById("gallery")?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  const closeLightbox = useCallback(() => setActivePhoto(null), []);
  useEffect(() => {
    if (!activePhoto) return undefined;
    const onKey = (event) => event.key === "Escape" && closeLightbox();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activePhoto, closeLightbox]);

  // Keep the lightbox in sync if the photo is deleted elsewhere.
  useEffect(() => {
    if (activePhoto && !photos.some((p) => p.id === activePhoto.id)) setActivePhoto(null);
  }, [photos, activePhoto]);

  const handleDelete = async (photo, cardEl) => {
    if (!window.confirm(`Remove "${photo.title}" from the gallery for everyone?`)) return;
    setDeletingId(photo.id);
    const vanish = await evanesco(cardEl);
    const ok = await deletePhoto(photo);
    // If the delete failed, bring the card back.
    if (!ok && cardEl?.isConnected) vanish?.cancel?.();
    setDeletingId(null);
  };

  return (
    <section id="gallery" className="scroll-mt-32 py-10 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-6">
      <div className="text-center max-w-2xl mx-auto">
        <h2 className="font-playfair text-2xl sm:text-3xl font-bold text-white tracking-wide">Visual Memories</h2>
        <div className="w-16 h-0.5 bg-[#D4AF37] mx-auto mt-2 opacity-70"></div>
      </div>

      {currentUser && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={(e) => portkeyTug(e, setAddModalOrigin)}
            className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-600 hover:opacity-95 text-slate-950 font-bold text-xs shadow flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add photos</span>
          </button>
        </div>
      )}

      <div className="flex space-x-2 overflow-x-auto pb-4 custom-scrollbar" role="tablist" aria-label="Photo categories">
        {[{ key: "all", label: "All Memories" }, ...allCategories].map(({ key: cat, label }) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={selectedCategory === cat}
            onClick={() => {
              setSelectedCategory(cat);
              track("gallery_category", { category: label });
            }}
            className={`flex-shrink-0 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              selectedCategory === cat
                ? "bg-gradient-to-r from-[#0F4C81] to-[#2E6F40] text-white shadow-md border border-[#D4AF37]"
                : "bg-slate-900/80 text-slate-400 hover:text-white border border-slate-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {selectedCategory === "all" ? (
        <HorizontalScroller label="Visual memories gallery">
          {categoryBoxes.map(({ key, name, items, cover }) => (
            <button
              key={key}
              type="button"
              data-testid="category-box"
              onClick={() => openCategory(key)}
              aria-label={`Open ${name}${items.length ? `, ${countLabel(items)}` : ", no memories yet"}`}
              className="leviosa flex-shrink-0 w-[min(300px,80vw)] sm:w-[340px] snap-start group relative rounded-3xl overflow-hidden bg-slate-900 border border-slate-800 hover:border-[#D4AF37]/50 shadow-xl transition-all duration-300 flex flex-col text-left"
            >
              <div className="relative aspect-4/3 overflow-hidden w-full">
                {cover ? (
                  <GalleryImage
                    photo={cover}
                    alt=""
                    badge={false}
                    className={`${mediaKindOf(cover) === "image" ? "watercolor-memory " : ""}w-full h-full object-cover group-hover:scale-105 transition-transform duration-500`}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0F4C81]/45 via-slate-950 to-[#2E6F40]/45 text-amber-200/80">
                    <Images className="w-10 h-10" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent opacity-60 group-hover:opacity-80 transition-opacity pointer-events-none" />
              </div>
              <div className="p-4 bg-slate-900/95 flex-1 flex flex-col justify-between w-full">
                <div>
                  <h4 className="font-playfair text-lg font-bold text-white group-hover:text-amber-300 transition-colors">{name}</h4>
                  <p className="text-xs text-slate-400 mt-1">{items.length ? countLabel(items) : "No memories yet – be the first to add one"}</p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-800 flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <span>{items.length ? "View all" : "Open"}</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </button>
          ))}
        </HorizontalScroller>
      ) : filteredPhotos.length === 0 ? (
        <div className="text-center py-12 rounded-3xl border border-dashed border-slate-700 text-slate-400 text-sm">
          {photos.length === 0 ? "No memories have been added yet." : "No photos in this category yet."}
        </div>
      ) : (
        <HorizontalScroller label="Visual memories gallery">
          {filteredPhotos.map((photo) => (
            <div
              key={photo.id}
              data-testid="gallery-card"
              className="leviosa flex-shrink-0 w-[min(300px,80vw)] sm:w-[340px] snap-start group relative rounded-3xl overflow-hidden bg-slate-900 border border-slate-800 hover:border-[#D4AF37]/50 shadow-xl transition-all duration-300 flex flex-col"
            >
              <button
                type="button"
                className="relative aspect-4/3 overflow-hidden text-left"
                onClick={(e) => {
                  if (photo.source === "drive-folder") {
                    window.open(photo.url, "_blank", "noopener");
                    return;
                  }
                  portkeyTug(e, (origin) => {
                    setLightboxOrigin(origin);
                    setActivePhoto(photo);
                  });
                }}
                aria-label={`${mediaKindOf(photo) === "video" ? "Play" : mediaKindOf(photo) === "audio" ? "Listen to" : "Open"} ${photo.title}`}
              >
                <GalleryImage
                  photo={photo}
                  alt={photo.title}
                  className={`${mediaKindOf(photo) === "image" ? "watercolor-memory " : ""}w-full h-full object-cover group-hover:scale-105 transition-transform duration-500`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent opacity-60 group-hover:opacity-80 transition-opacity pointer-events-none" />
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-slate-950/80 backdrop-blur-md text-[10px] font-bold text-amber-300 border border-amber-500/30">
                  {labelOf(keyOf(photo))}
                </div>
                <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity p-2 rounded-xl bg-slate-950/80 text-white">
                  <Maximize2 className="w-4 h-4" />
                </div>
              </button>

              <div className="p-4 bg-slate-900/95 flex-1 flex flex-col justify-between">
                <div>
                  <h4 className="font-playfair text-base font-bold text-white group-hover:text-amber-300 transition-colors">{photo.title}</h4>
                  {photo.caption && <p className="text-xs text-slate-400 mt-1 leading-relaxed line-clamp-3">{photo.caption}</p>}
                  {photo.uploaderName && (
                    <p className="text-[10px] text-amber-300/80 mt-1.5">
                      Shared by {photo.uploadedBy === currentUser?.uid ? "you" : photo.uploaderName}
                    </p>
                  )}
                </div>
                <div className="mt-3 pt-2 border-t border-slate-800 flex items-center justify-between">
                  <DownloadButton photo={photo} />
                  {canRemove(photo) && (
                    <button
                      type="button"
                      onClick={(e) => handleDelete(photo, e.currentTarget.closest("[data-testid='gallery-card']"))}
                      disabled={deletingId === photo.id}
                      className="text-slate-500 hover:text-red-400 text-xs flex items-center gap-1 transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{deletingId === photo.id ? "Removing…" : "Remove"}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </HorizontalScroller>
      )}

      {activePhoto && (
        <div className="veil-in fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-lg" role="dialog" aria-modal="true" aria-label={activePhoto.title} onClick={closeLightbox}>
          <div ref={lightboxRef} className="relative max-w-4xl w-full bg-slate-900 rounded-3xl overflow-hidden border border-slate-800 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <button type="button" autoFocus aria-label="Close" onClick={closeLightbox} className="absolute top-4 right-4 z-10 p-2 rounded-full bg-slate-950/80 text-white hover:bg-slate-800">
              <X className="w-5 h-5" />
            </button>
            <div className="relative max-h-[70vh] overflow-hidden bg-black flex items-center justify-center min-h-[200px]">
              <GalleryImage photo={activePhoto} alt={activePhoto.title} eager controls className={mediaKindOf(activePhoto) === "image" ? "watercolor-memory max-h-[70vh] w-auto object-contain" : "max-h-[70vh] w-full object-contain bg-black"} />
            </div>
            <div className="p-6 bg-slate-900 text-center space-y-2">
              <span className="text-[10px] uppercase font-bold text-amber-400 tracking-wider">{labelOf(keyOf(activePhoto))}</span>
              <h3 className="font-playfair text-2xl font-bold text-white">{activePhoto.title}</h3>
              {activePhoto.caption && <p className="text-xs text-slate-300 max-w-lg mx-auto">{activePhoto.caption}</p>}
              <DownloadButton photo={activePhoto} className="justify-center px-4 py-2 rounded-xl border border-amber-500/40 bg-slate-950" />
            </div>
          </div>
        </div>
      )}

      {isAddModalOpen && <AddPhotosModal origin={addModalOrigin} onClose={() => setAddModalOrigin(null)} />}
    </section>
  );
};
