"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";

interface GeneralDocument {
  id: number;
  name: string;
  filePath: string;
  originalFilename: string;
  uploadedBy: number;
  uploadedAt: string;
  uploader: { id: number; name: string };
}

// ─── File Preview Modal ─────────────────────────────────────────────────────
function FilePreviewModal({ url, filename, onClose }: { url: string; filename: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(100);
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  const isPdf = ext === "pdf";
  const isImage = ["png", "jpg", "jpeg", "gif", "bmp", "webp"].includes(ext);
  const canPreview = isPdf || isImage;

  return (
    <div className="fixed inset-0 z-[100] bg-black/85 flex flex-col" onClick={onClose}>
      <div
        className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white shrink-0 select-none"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-sm font-medium flex-1 truncate">{filename}</span>
        {canPreview && (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setZoom((z) => Math.max(30, z - 20))}
              className="w-7 h-7 flex items-center justify-center rounded hover:bg-slate-700 text-base font-bold transition"
            >&minus;</button>
            <span className="text-xs w-12 text-center tabular-nums">{zoom}%</span>
            <button
              onClick={() => setZoom((z) => Math.min(300, z + 20))}
              className="w-7 h-7 flex items-center justify-center rounded hover:bg-slate-700 text-base font-bold transition"
            >+</button>
            <button
              onClick={() => setZoom(100)}
              className="text-xs px-2 py-1 rounded hover:bg-slate-700 transition"
              title="Reset zoom"
            >Reset</button>
          </div>
        )}
        <a
          href={url}
          download
          className="text-xs px-2.5 py-1 bg-slate-700 hover:bg-slate-600 rounded transition ml-1"
          onClick={(e) => e.stopPropagation()}
        >Download</a>
        <button onClick={onClose} className="text-slate-400 hover:text-white text-xl leading-none ml-1 font-bold">&times;</button>
      </div>
      <div
        className="flex-1 overflow-auto bg-slate-800 flex items-start justify-center p-4"
        onClick={(e) => e.stopPropagation()}
      >
        {!canPreview ? (
          <div className="text-center text-slate-400 py-20">
            <div className="mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-14 h-14 mb-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
              </svg>
            </div>
            <p className="text-sm">Preview not available for <span className="uppercase font-semibold">.{ext}</span> files</p>
            <a href={url} download className="mt-4 inline-block text-blue-400 hover:text-blue-300 text-sm underline">Download to view</a>
          </div>
        ) : isImage ? (
          <img src={url} alt={filename} style={{ width: `${zoom}%`, maxWidth: "none" }} className="shadow-2xl rounded" />
        ) : (
          <div style={{ width: `${zoom}%`, minWidth: 320 }}>
            <embed src={url} type="application/pdf" style={{ width: "100%", height: "calc(100vh - 100px)", minHeight: 400 }} />
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Icon helpers ────────────────────────────────────────────────────────────
const IconEye = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
  </svg>
);
const IconDownload = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
  </svg>
);
const IconTrash = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
  </svg>
);
const IconUpload = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
  </svg>
);

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) + " " +
    d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function extBadgeColor(ext: string) {
  const map: Record<string, string> = {
    pdf: "bg-red-100 text-red-700",
    png: "bg-fuchsia-100 text-fuchsia-700",
    jpg: "bg-fuchsia-100 text-fuchsia-700",
    jpeg: "bg-fuchsia-100 text-fuchsia-700",
    gif: "bg-fuchsia-100 text-fuchsia-700",
    webp: "bg-fuchsia-100 text-fuchsia-700",
    doc: "bg-blue-100 text-blue-700",
    docx: "bg-blue-100 text-blue-700",
    xls: "bg-green-100 text-green-700",
    xlsx: "bg-green-100 text-green-700",
    txt: "bg-slate-100 text-slate-600",
    csv: "bg-teal-100 text-teal-700",
    zip: "bg-yellow-100 text-yellow-700",
    dwg: "bg-orange-100 text-orange-700",
  };
  return map[ext] ?? "bg-slate-100 text-slate-600";
}

// ─── Main page ───────────────────────────────────────────────────────────────
function DocumentsContent() {
  const { user } = useAuth();

  const [docs, setDocs] = useState<GeneralDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState("");
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [search, setSearch] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const fetchDocs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/documents");
      const json = await res.json();
      if (res.ok) setDocs(json.data ?? json);
      else showToast(json.message ?? "Failed to load", false);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { fetchDocs(); }, [fetchDocs]);

  const uploadFiles = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    setUploading(true);
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append("file", f));
      const res = await fetch("/api/documents", { method: "POST", body: fd });
      const json = await res.json();
      if (res.ok) {
        showToast(`Uploaded ${files.length} file(s) successfully`);
        fetchDocs();
      } else {
        showToast(json.message ?? "Upload failed", false);
      }
    } finally {
      setUploading(false);
    }
  }, [fetchDocs, showToast]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    uploadFiles(files);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    uploadFiles(files);
  };

  const deleteDoc = async (doc: GeneralDocument) => {
    if (!confirm(`Delete "${doc.originalFilename}"? This cannot be undone.`)) return;
    const res = await fetch(`/api/documents/${doc.id}`, { method: "DELETE" });
    const json = await res.json();
    if (res.ok) {
      showToast("Document deleted");
      setDocs((prev) => prev.filter((d) => d.id !== doc.id));
    } else {
      showToast(json.message ?? "Delete failed", false);
    }
  };

  const filteredDocs = docs.filter((d) =>
    search === "" ||
    d.originalFilename.toLowerCase().includes(search.toLowerCase()) ||
    d.uploader.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium text-white transition-all ${toast.ok ? "bg-emerald-600" : "bg-red-600"}`}>
          {toast.msg}
        </div>
      )}

      {/* Preview modal */}
      {previewUrl && (
        <FilePreviewModal url={previewUrl} filename={previewName} onClose={() => setPreviewUrl(null)} />
      )}

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800">Shared Documents</h1>
        <p className="text-sm text-slate-500 mt-1">Upload and manage general documents accessible to all team members</p>
      </div>

      {/* Upload zone */}
      <div
        className={`border-2 border-dashed rounded-xl p-8 text-center mb-6 transition-colors cursor-pointer ${dragOver ? "border-blue-400 bg-blue-50" : "border-slate-300 bg-slate-50 hover:border-blue-300 hover:bg-blue-50/40"}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFileInput} />
        {uploading ? (
          <div className="flex flex-col items-center gap-2 text-blue-600">
            <svg className="animate-spin w-8 h-8" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
            </svg>
            <span className="text-sm font-medium">Uploading…</span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 text-slate-500">
            <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center mb-1">
              <IconUpload />
            </div>
            <span className="text-sm font-medium text-slate-700">Drop files here or click to upload</span>
            <span className="text-xs text-slate-400">PDF, images, Office documents, DWG, and more</span>
          </div>
        )}
      </div>

      {/* Search + count bar */}
      <div className="flex items-center gap-3 mb-4">
        <div className="relative flex-1">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by filename or uploader…"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
        </div>
        <span className="text-xs text-slate-500 whitespace-nowrap">{filteredDocs.length} document{filteredDocs.length !== 1 ? "s" : ""}</span>
      </div>

      {/* Document table */}
      {loading ? (
        <div className="text-center py-20 text-slate-400 text-sm">Loading documents…</div>
      ) : filteredDocs.length === 0 ? (
        <div className="text-center py-20 text-slate-400">
          <svg className="w-12 h-12 mx-auto mb-3 text-slate-300" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/>
          </svg>
          <p className="text-sm">{search ? "No documents match your search" : "No documents uploaded yet"}</p>
          {!search && <p className="text-xs mt-1 text-slate-400">Upload files using the zone above</p>}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wide">File</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wide">Uploaded by</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wide">Date</th>
                <th className="px-4 py-3 text-right font-semibold text-slate-600 text-xs uppercase tracking-wide">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDocs.map((doc) => {
                const ext = doc.originalFilename.toLowerCase().split(".").pop() ?? "";
                const fileUrl = `/api/documents/${doc.id}/file`;
                const canOwn = user?.userId === doc.uploadedBy;
                return (
                  <tr key={doc.id} className="hover:bg-slate-50 transition-colors group">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold uppercase ${extBadgeColor(ext)}`}>{ext || "?"}</span>
                        <span className="text-slate-800 font-medium truncate max-w-xs" title={doc.originalFilename}>{doc.originalFilename}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{doc.uploader.name}</td>
                    <td className="px-4 py-3 text-slate-400 text-xs whitespace-nowrap">{formatDate(doc.uploadedAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => { setPreviewUrl(fileUrl); setPreviewName(doc.originalFilename); }}
                          className="flex items-center gap-1 px-2 py-1 rounded text-xs bg-sky-50 text-sky-700 hover:bg-sky-100 transition"
                          title="Preview"
                        >
                          <IconEye /><span className="hidden sm:inline">Preview</span>
                        </button>
                        <a
                          href={fileUrl}
                          download={doc.originalFilename}
                          className="flex items-center gap-1 px-2 py-1 rounded text-xs bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition"
                          title="Download"
                        >
                          <IconDownload /><span className="hidden sm:inline">Download</span>
                        </a>
                        {canOwn && (
                          <button
                            onClick={() => deleteDoc(doc)}
                            className="flex items-center gap-1 px-2 py-1 rounded text-xs bg-red-50 text-red-600 hover:bg-red-100 transition"
                            title="Delete"
                          >
                            <IconTrash /><span className="hidden sm:inline">Delete</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function DocumentsPage() {
  return (
    <ProtectedRoute>
      <DocumentsContent />
    </ProtectedRoute>
  );
}

// suppress TS warning for unused formatBytes
void formatBytes;
