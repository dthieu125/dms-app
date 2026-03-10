"use client";

import { useEffect, useState } from "react";
import { toast } from "@/components/Toast";

// ─── Types ────────────────────────────────────────────────────────
export interface SlotContext {
  optionType: "elevation" | "marking_plan" | "panel" | "column" | "connection_detail" | "beam";
  level?: string;
  label: string; // e.g. "Panel Level 1", "Elevation"
}

interface Submission {
  id: number;
  drawingName: string;
  optionType: string;
  revision: string;
  level: string | null;
  status: "IFA" | "IFC";
  filePath: string;
  projectId: number;
  submittedAt: string;
  submitter: { id: number; name: string };
}

interface SubmitDrawerProps {
  projectId: number;
  slot: SlotContext;
  onClose: () => void;
  onSuccess: () => void;
}

const STATUS_COLORS = {
  IFA: "bg-yellow-100 text-yellow-700 border-yellow-300",
  IFC: "bg-green-100 text-green-700 border-green-300",
};

// ─── Drawing name auto-builder ────────────────────────────────────
function buildDrawingName(optionType: string, level?: string): string {
  const LABELS: Record<string, string> = {
    elevation: "Elevation",
    marking_plan: "Marking Plan",
    panel: "Panel",
    column: "Column",
    connection_detail: "Connection Detail",
    beam: "Beam",
  };
  const base = LABELS[optionType] ?? optionType;
  return level ? `${base} ${level}` : base;
}

// ─── Submission history card ──────────────────────────────────────
function SubmissionCard({
  title,
  submission,
  projectId,
}: {
  title: string;
  submission: Submission;
  projectId: number;
}) {
  const fileUrl = `/api/files/${projectId}/${submission.filePath.replace(/\\/g, "/")}`;
  const isPdf = submission.filePath.toLowerCase().endsWith(".pdf");

  return (
    <div className="border border-slate-200 rounded-xl p-4 bg-white">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{title}</span>
        <span
          className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${
            STATUS_COLORS[submission.status] ?? ""
          }`}
        >
          {submission.status}
        </span>
      </div>
      <p className="font-medium text-slate-800 text-sm mb-1">{submission.drawingName}</p>
      <div className="text-xs text-slate-500 space-y-0.5">
        <div>Rev: <span className="font-medium text-slate-700">{submission.revision}</span></div>
        <div>
          Submitted by <span className="font-medium text-slate-700">{submission.submitter.name}</span>
          {" · "}
          {new Date(submission.submittedAt).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })}
        </div>
      </div>
      <div className="flex gap-2 mt-3">
        <a
          href={fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          </svg>
          Preview
        </a>
        {isPdf && (
          <a
            href={fileUrl}
            download
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 font-medium"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Download
          </a>
        )}
      </div>
    </div>
  );
}

// ─── Inline Submit Form ────────────────────────────────────────────
function InlineSubmitForm({
  projectId,
  drawingName,
  optionType,
  level,
  onSuccess,
  onCancel,
}: {
  projectId: number;
  drawingName: string;
  optionType: string;
  level?: string;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [revision, setRevision] = useState("");
  const [status, setStatus] = useState<"IFA" | "IFC">("IFA");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revision.trim()) { toast("Revision is required", "error"); return; }
    if (!file) { toast("Please select a file", "error"); return; }

    setSubmitting(true);
    const fd = new FormData();
    fd.append("drawingName", drawingName);
    fd.append("optionType", optionType);
    fd.append("revision", revision.trim().toUpperCase());
    if (level) fd.append("level", level);
    fd.append("status", status);
    fd.append("file", file);

    try {
      const res = await fetch(`/api/projects/${projectId}/drawings/submit`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? "Submission failed");
      toast("Drawing submitted!", "success");
      onSuccess();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Submission failed", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 border border-slate-200 rounded-xl p-4 bg-slate-50">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold text-slate-700 text-sm">New Submission</h4>
        <button
          type="button"
          onClick={onCancel}
          className="text-slate-400 hover:text-slate-600 text-xs"
        >
          Cancel
        </button>
      </div>

      {/* Drawing name (locked) */}
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">Drawing Name</label>
        <div className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white text-slate-500">
          {drawingName}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {/* Revision */}
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Revision <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            required
            value={revision}
            onChange={(e) => setRevision(e.target.value)}
            maxLength={10}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g. A, B, 01"
          />
        </div>

        {/* Status */}
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
          <div className="flex gap-2 mt-1">
            {(["IFA", "IFC"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatus(s)}
                className={`flex-1 py-1.5 text-sm font-medium rounded-lg border transition ${
                  status === s
                    ? s === "IFA"
                      ? "bg-yellow-500 border-yellow-500 text-white"
                      : "bg-green-500 border-green-500 text-white"
                    : "bg-white border-slate-300 text-slate-600 hover:border-slate-400"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* File upload */}
      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">
          File <span className="text-red-500">*</span>
        </label>
        <div
          className={`relative border-2 border-dashed rounded-lg p-4 text-center transition ${
            dragOver ? "border-blue-400 bg-blue-50" : "border-slate-300 bg-white"
          }`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files[0];
            if (f) setFile(f);
          }}
        >
          <input
            type="file"
            accept=".pdf,.dwg,.dxf"
            onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])}
            className="absolute inset-0 opacity-0 cursor-pointer"
          />
          {file ? (
            <div className="text-sm text-slate-700">
              <svg className="w-5 h-5 text-green-500 mx-auto mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              {file.name}
              <p className="text-xs text-slate-400 mt-0.5">{(file.size / 1024).toFixed(1)} KB</p>
            </div>
          ) : (
            <div className="text-slate-400 text-xs">
              <svg className="w-6 h-6 mx-auto mb-1 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              Drop file here or click to select
              <p className="mt-0.5">PDF, DWG, DXF</p>
            </div>
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium text-sm rounded-lg transition"
      >
        {submitting ? "Submitting…" : "Submit Drawing"}
      </button>
    </form>
  );
}

// ─── Main SubmitDrawer ─────────────────────────────────────────────
export function SubmitDrawer({ projectId, slot, onClose, onSuccess }: SubmitDrawerProps) {
  const [history, setHistory] = useState<Submission[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const drawingName = buildDrawingName(slot.optionType, slot.level);

  useEffect(() => {
    const fetchHistory = async () => {
      setHistoryLoading(true);
      try {
        const res = await fetch(
          `/api/projects/${projectId}/drawings/${encodeURIComponent(drawingName)}/history`
        );
        const json = await res.json();
        if (res.ok) setHistory(json.data.history ?? []);
      } catch {
        // ignore — just show empty
      } finally {
        setHistoryLoading(false);
      }
    };
    fetchHistory();
  }, [projectId, drawingName]);

  // At most 2 most-recent submissions
  const current = history[0] ?? null;
  const previous = history[1] ?? null;

  const handleSuccess = () => {
    onSuccess();
    onClose();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 z-40"
        onClick={onClose}
      />

      {/* Drawer panel */}
      <div className="fixed top-0 right-0 h-full w-full max-w-md bg-white shadow-2xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h3 className="font-semibold text-slate-800">Submit Drawing</h3>
            <p className="text-xs text-slate-500 mt-0.5">{slot.label}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {historyLoading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
            </div>
          ) : (
            <>
              {/* History section: show last 2 submissions */}
              {previous && (
                <SubmissionCard title="Previous" submission={previous} projectId={projectId} />
              )}
              {current && (
                <SubmissionCard title="Current" submission={current} projectId={projectId} />
              )}
              {!current && (
                <div className="text-center py-6 text-slate-400 text-sm border border-dashed border-slate-200 rounded-xl">
                  No submissions yet for <strong className="text-slate-600">{drawingName}</strong>
                </div>
              )}

              {/* New Submit */}
              {showForm ? (
                <InlineSubmitForm
                  projectId={projectId}
                  drawingName={drawingName}
                  optionType={slot.optionType}
                  level={slot.level}
                  onSuccess={handleSuccess}
                  onCancel={() => setShowForm(false)}
                />
              ) : (
                <button
                  onClick={() => setShowForm(true)}
                  className="w-full py-2.5 border-2 border-dashed border-blue-300 text-blue-600 hover:bg-blue-50 text-sm font-medium rounded-xl transition"
                >
                  + New Submit
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
