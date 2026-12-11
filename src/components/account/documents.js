"use client";

import { useMemo, useRef, useState } from "react";
import { App, Input, Select, Spin } from "antd";
import { FiUploadCloud, FiDownload, FiTrash2, FiFileText, FiImage, FiArchive, FiFilm, FiFile, FiGrid, FiEye, FiPaperclip } from "react-icons/fi";
import { formatDate } from "./status";
import { uploadWithProgress, fileProblem, formatBytes, PREVIEWABLE, fileKind } from "@/lib/fileUpload";
import styles from "../../styles/account/account.module.css";

const ICONS = { image: FiImage, pdf: FiFileText, sheet: FiGrid, archive: FiArchive, media: FiFilm, doc: FiFile };
const seriesKey = (o) => String(o.seriesId || o._id);
const WHO = [
  { key: "all", label: "All files" },
  { key: "team", label: "From our team" },
  { key: "client", label: "Shared by you" },
];

function FileRow({ f, showProject, compact, onDelete, deleting }) {
  const Icon = ICONS[fileKind(f.ext)] || FiFile;
  const href = `/api/client/files/${f._id}`;
  const canPreview = PREVIEWABLE.includes(f.ext);
  const fromTeam = f.uploadedBy === "team";
  return (
    <div className={`${styles.fileItem} ${compact ? styles.fileItemCompact : ""}`}>
      <div className={`${styles.fileIcon} ${fromTeam ? styles.fileIconTeam : ""}`}>
        <Icon size={18} />
        <span>{f.ext}</span>
      </div>
      <div className={styles.fileInfo}>
        <a className={styles.fileName} href={canPreview ? `${href}?inline=1` : href} target={canPreview ? "_blank" : undefined} rel="noopener noreferrer" title={f.name}>
          {f.name}
        </a>
        <p>
          {formatBytes(f.size)} · {formatDate(f.createdAt)}
          {showProject && f.order?.title ? ` · ${f.order.title}` : ""}
          {compact ? ` · ${fromTeam ? "From our team" : "You"}` : ""}
        </p>
        {f.note && <p className={styles.fileNote}>{f.note}</p>}
      </div>
      {!compact && <span className={`${styles.fileBy} ${fromTeam ? styles.fileByTeam : ""}`}>{fromTeam ? "Brand Marketing Hub" : "You"}</span>}
      <div className={styles.fileActions}>
        {canPreview && (
          <a className={styles.iconBtn} href={`${href}?inline=1`} target="_blank" rel="noopener noreferrer" title="Open">
            <FiEye />
          </a>
        )}
        <a className={styles.iconBtn} href={href} download title="Download">
          <FiDownload />
        </a>
        {f.uploadedBy === "client" && (
          <button className={`${styles.iconBtn} ${styles.iconBtnDanger}`} onClick={() => onDelete(f)} disabled={deleting} title="Remove">
            {deleting ? <Spin size="small" /> : <FiTrash2 />}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Files shared on the client's projects.
 * `project` (optional) locks the view to one project, as inside the project drawer.
 */
export default function Documents({ orders, files, limits, loading, onChanged, project }) {
  const { message, modal } = App.useApp();
  const inputRef = useRef(null);
  const [selected, setSelected] = useState(project ? seriesKey(project) : "all");
  const [who, setWho] = useState("all");
  const [target, setTarget] = useState(null);
  const [note, setNote] = useState("");
  const [queue, setQueue] = useState([]);
  const [drag, setDrag] = useState(false);
  const [deleting, setDeleting] = useState(null);

  // One entry per project: its latest month / round
  const projects = useMemo(() => {
    const map = {};
    for (const o of orders) {
      const k = seriesKey(o);
      if (!map[k] || (o.cycle || 1) > (map[k].cycle || 1)) map[k] = o;
    }
    return Object.values(map).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [orders]);

  const counts = useMemo(() => {
    const c = {};
    for (const f of files) c[f.seriesKey] = (c[f.seriesKey] || 0) + 1;
    return c;
  }, [files]);

  const scope = project ? seriesKey(project) : selected;
  const uploadKey = scope !== "all" ? scope : target || (projects.length === 1 ? seriesKey(projects[0]) : null);
  const uploadOrder = project || projects.find((p) => seriesKey(p) === uploadKey);
  const visible = files.filter((f) => (scope === "all" || f.seriesKey === scope) && (who === "all" || f.uploadedBy === who));
  const busy = queue.some((q) => !q.error);

  const handleFiles = async (list) => {
    const picked = Array.from(list || []);
    if (!picked.length) return;
    if (!uploadOrder) {
      message.warning("Choose the project these files are for first.");
      return;
    }
    const ok = [];
    for (const file of picked) {
      const problem = fileProblem(file, limits);
      if (problem) message.error(problem, 5);
      else ok.push(file);
    }
    if (!ok.length) return;

    const items = ok.map((file, i) => ({ id: `${Date.now()}-${i}`, name: file.name, pct: 0, file }));
    setQueue((q) => [...q, ...items]);
    let done = 0;
    for (const item of items) {
      try {
        await uploadWithProgress(`/api/client/orders/${uploadOrder._id}/files`, item.file, {
          note: note.trim(),
          onProgress: (pct) => setQueue((q) => q.map((x) => (x.id === item.id ? { ...x, pct } : x))),
        });
        done += 1;
        setQueue((q) => q.filter((x) => x.id !== item.id));
      } catch (err) {
        setQueue((q) => q.map((x) => (x.id === item.id ? { ...x, error: err.message } : x)));
      }
    }
    if (done) {
      message.success(done === 1 ? "File uploaded. Our team has been notified." : `${done} files uploaded. Our team has been notified.`);
      setNote("");
      await onChanged?.();
    }
  };

  const remove = (f) =>
    modal.confirm({
      title: "Remove this file?",
      content: `"${f.name}" will be removed for you and for our team. This can't be undone.`,
      okText: "Remove",
      okButtonProps: { danger: true },
      zIndex: 10070,
      rootClassName: styles.portalVars,
      onOk: async () => {
        setDeleting(f._id);
        try {
          const res = await fetch(`/api/client/files/${f._id}`, { method: "DELETE" });
          const json = await res.json();
          if (!json.success) throw new Error(json.error || "Could not remove the file");
          message.success("File removed");
          await onChanged?.();
        } catch (err) {
          message.error(err.message);
        } finally {
          setDeleting(null);
        }
      },
    });

  const accept = limits?.extensions?.map((e) => `.${e}`).join(",");

  return (
    <div>
      {!project && (
        <div className={styles.filesHead}>
          <div>
            <h3 className={styles.panelTitle}>Files & documents</h3>
            <p className={styles.panelSub} style={{ marginBottom: 0 }}>
              Share briefs, logos, contracts and other documents with our team. Everything stays saved on your project.
            </p>
          </div>
        </div>
      )}

      {!project && projects.length > 1 && (
        <div className={styles.filterBar}>
          <button className={`${styles.chip} ${selected === "all" ? styles.chipActive : ""}`} onClick={() => setSelected("all")}>
            All projects <span className={styles.chipCount}>{files.length}</span>
          </button>
          {projects.map((p) => (
            <button
              key={seriesKey(p)}
              className={`${styles.chip} ${selected === seriesKey(p) ? styles.chipActive : ""}`}
              onClick={() => setSelected(seriesKey(p))}
            >
              {p.title} <span className={styles.chipCount}>{counts[seriesKey(p)] || 0}</span>
            </button>
          ))}
        </div>
      )}

      {projects.length === 0 && !project ? (
        <div className={`${styles.panel} ${styles.empty}`}>
          <div className={styles.emptyIcon}>
            <FiPaperclip size={30} />
          </div>
          <h3>No projects yet</h3>
          <p>Start a project first. Then you can share files and documents with our team here.</p>
        </div>
      ) : (
        <>
          <div className={`${styles.uploadBox} ${project ? styles.uploadBoxFlat : ""}`}>
            {scope === "all" && projects.length > 1 && (
              <Select
                value={target}
                onChange={setTarget}
                placeholder="Upload to which project?"
                style={{ width: "100%", marginBottom: 12 }}
                options={projects.map((p) => ({ value: seriesKey(p), label: `${p.title} · ${p.orderNumber}` }))}
              />
            )}
            <div
              className={`${styles.dropZone} ${drag ? styles.dropZoneActive : ""} ${!uploadOrder ? styles.dropZoneOff : ""}`}
              role="button"
              tabIndex={0}
              onClick={() => (uploadOrder ? inputRef.current?.click() : message.warning("Choose the project these files are for first."))}
              onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                handleFiles(e.dataTransfer.files);
              }}
            >
              <FiUploadCloud size={26} />
              <strong>{busy ? "Uploading…" : "Drop files here or click to browse"}</strong>
              <small>
                PDF, Word, Excel, PowerPoint, images, design files, ZIP · up to {limits?.maxMb || 4} MB each
              </small>
              <input
                ref={inputRef}
                type="file"
                multiple
                hidden
                accept={accept}
                onChange={(e) => {
                  handleFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              placeholder="Add a note for our team (optional), e.g. Final logo in all formats"
              style={{ marginTop: 12 }}
            />
            {queue.length > 0 && (
              <div className={styles.uploadQueue}>
                {queue.map((q) => (
                  <div key={q.id} className={styles.queueItem}>
                    <span title={q.name}>{q.name}</span>
                    {q.error ? (
                      <em>
                        {q.error}{" "}
                        <button onClick={() => setQueue((all) => all.filter((x) => x.id !== q.id))}>Dismiss</button>
                      </em>
                    ) : (
                      <div className={styles.queueBar}>
                        <div style={{ width: `${q.pct}%` }} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={styles.filterBar} style={{ marginTop: 20, marginBottom: 12 }}>
            {WHO.map((w) => (
              <button key={w.key} className={`${styles.chip} ${who === w.key ? styles.chipActive : ""}`} onClick={() => setWho(w.key)}>
                {w.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className={styles.loadingScreen} style={{ minHeight: 120 }}>
              <Spin />
            </div>
          ) : visible.length === 0 ? (
            <p className={styles.filesEmpty}>
              {who === "team" ? "Our team hasn't shared any files here yet." : who === "client" ? "You haven't shared any files here yet." : "No files yet. Upload your first document above."}
            </p>
          ) : (
            <div className={styles.fileList}>
              {visible.map((f) => (
                <FileRow key={f._id} f={f} showProject={!project && scope === "all"} compact={!!project} onDelete={remove} deleting={deleting === f._id} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
