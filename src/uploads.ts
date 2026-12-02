import { UPLOAD_DIR_PATH } from "./db";

// Batas: 10 MB untuk SEMUA jenis file (gambar, PDF, Word).
export const MAX_BYTES = 10 * 1024 * 1024;

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/svg+xml": ".svg",
  "application/pdf": ".pdf",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
};

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export const ALLOWED_LABEL = "gambar (JPG/PNG/GIF/WebP/SVG), PDF, dan Word (.doc/.docx)";

function extFromName(name: string): string {
  const base = String(name || "").split(/[\\/]/).pop() || "";
  const i = base.lastIndexOf(".");
  if (i <= 0) return "";
  const ext = base.slice(i).toLowerCase();
  return MIME_BY_EXT[ext] ? ext : "";
}

/** Nama asli dibersihkan untuk ditampilkan / dipakai sebagai nama unduhan. */
export function cleanFileName(name: string): string {
  const base = String(name || "").split(/[\\/]/).pop() || "";
  // Buang karakter kontrol + karakter yang bermasalah di header/URL, sisakan yang aman dibaca.
  const cleaned = base.replace(/[\u0000-\u001f\u007f"<>|?*]/g, "").trim().slice(0, 200);
  return cleaned || "file";
}

export function contentTypeForExt(ext: string): string {
  return MIME_BY_EXT[ext.toLowerCase()] || "application/octet-stream";
}

export function isInlineExt(ext: string): boolean {
  // Gambar + PDF boleh dibuka langsung di tab browser (pratinjau).
  // Word (.doc/.docx) tidak bisa dipratinjau browser -> selalu diunduh.
  const mime = MIME_BY_EXT[ext.toLowerCase()];
  return ext.toLowerCase() === ".pdf" || (mime?.startsWith("image/") ?? false);
}

export interface UploadResult {
  ok: true;
  url: string;
  file_name: string;
  file_size: number;
  file_type: string;
}

export async function saveUpload(
  file: File
): Promise<UploadResult | { ok: false; error: string }> {
  if (!file || typeof file.size !== "number") return { ok: false, error: "Tidak ada file." };
  if (file.size === 0) return { ok: false, error: "File kosong." };
  if (file.size > MAX_BYTES) return { ok: false, error: "Ukuran file melebihi 10 MB." };

  const mime = String(file.type || "").toLowerCase().trim();
  const extByMime = mime ? EXT_BY_MIME[mime] : "";
  const extByName = extFromName(file.name);

  // MIME kosong (mis. paste dari beberapa aplikasi / Word lama) -> andalkan ekstensi nama.
  // MIME dan ekstensi sama-sama ada tapi tidak cocok -> tolak (kemungkinan file disamarkan).
  let ext = "";
  if (extByMime && extByName && extByMime !== extByName && !(extByMime === ".jpg" && extByName === ".jpeg")) {
    return { ok: false, error: "Jenis file tidak cocok dengan nama file." };
  }
  ext = extByMime || extByName;
  if (!ext) {
    return { ok: false, error: `Hanya ${ALLOWED_LABEL} yang boleh diunggah.` };
  }

  const fileName = cleanFileName(file.name);
  const finalName = fileName.includes(".") ? fileName : fileName + ext;
  // Nama tersimpan di disk TETAP UUID acak — nama asli tidak pernah dipakai sebagai nama file.
  const name = crypto.randomUUID().replace(/-/g, "") + ext;
  await Bun.write(UPLOAD_DIR_PATH + "/" + name, file);
  return {
    ok: true,
    url: "/uploads/" + name,
    file_name: finalName,
    file_size: file.size,
    file_type: mime || MIME_BY_EXT[ext],
  };
}
