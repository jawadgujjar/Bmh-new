// Browser helpers shared by the client portal and the admin "Files" tab.

/** Upload one file with progress (fetch can't report upload progress). */
export function uploadWithProgress(url, file, { note, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append("file", file);
    if (note) form.append("note", note);

    xhr.open("POST", url);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let json = {};
      try {
        json = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && json.success) resolve(json.data);
      else if (xhr.status === 413) reject(new Error(`"${file.name}" is too large for the server.`));
      else reject(new Error(json.error || `Could not upload "${file.name}".`));
    };
    xhr.onerror = () => reject(new Error(`Network error while uploading "${file.name}".`));
    xhr.send(form);
  });
}

/** Check a file before sending it. Returns an error message or "". */
export function fileProblem(file, limits) {
  const ext = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";
  if (limits?.extensions && !limits.extensions.includes(ext)) return `"${file.name}": this file type isn't allowed.`;
  if (limits?.maxMb && file.size > limits.maxMb * 1024 * 1024) return `"${file.name}" is larger than ${limits.maxMb} MB.`;
  if (!file.size) return `"${file.name}" is empty.`;
  return "";
}

export function formatBytes(n) {
  if (!n) return "0 B";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export const PREVIEWABLE = ["pdf", "jpg", "jpeg", "png", "gif", "webp"];

/** Rough category, used to pick an icon. */
export function fileKind(ext) {
  if (["jpg", "jpeg", "png", "gif", "webp", "heic", "psd", "ai", "eps", "fig"].includes(ext)) return "image";
  if (["pdf"].includes(ext)) return "pdf";
  if (["xls", "xlsx", "csv", "ods"].includes(ext)) return "sheet";
  if (["zip", "rar", "7z"].includes(ext)) return "archive";
  if (["mp4", "mov", "mp3"].includes(ext)) return "media";
  return "doc";
}
