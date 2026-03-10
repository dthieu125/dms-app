"use client";

import { useState } from "react";
import { toast } from "@/components/Toast";

interface SubmitFormProps {
  projectId: number;
  onSuccess?: () => void;
  onCancel?: () => void;
}

type OptionType = "elevation" | "marking_plan" | "panel" | "column" | "connection_detail";

const OPTION_LABELS: Record<OptionType, string> = {
  elevation: "Elevation",
  marking_plan: "Marking Plan",
  panel: "Panel",
  column: "Column",
  connection_detail: "Connection Detail",
};

const OPTION_TYPES = Object.keys(OPTION_LABELS) as OptionType[];

// Auto-generate drawing name based on option + level
function buildDrawingName(optionType: OptionType, level: string): string {
  if (optionType === "elevation") {
    return `${OPTION_LABELS[optionType]}`;
  }
  return level ? `${OPTION_LABELS[optionType]}-${level}` : OPTION_LABELS[optionType];
}

export function SubmitForm({ projectId, onSuccess, onCancel }: SubmitFormProps) {
  const [optionType, setOptionType] = useState<OptionType>("panel");
  const [drawingName, setDrawingName] = useState("");
  const [nameManual, setNameManual] = useState(false); // true = user has manually edited name
  const [revision, setRevision] = useState("");
  const [level, setLevel] = useState("");
  const [status, setStatus] = useState<"IFA" | "IFC">("IFA");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const isElevation = optionType === "elevation";

  // Auto-fill drawing name when option/level changes, unless user edited it
  const handleOptionChange = (opt: OptionType) => {
    setOptionType(opt);
    if (!nameManual) {
      setDrawingName(buildDrawingName(opt, level));
    }
  };

  const handleLevelChange = (lv: string) => {
    setLevel(lv);
    if (!nameManual) {
      setDrawingName(buildDrawingName(optionType, lv));
    }
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!drawingName.trim()) errs.drawingName = "Drawing name is required";
    if (!revision.trim()) errs.revision = "Revision is required";
    if (!isElevation && !level.trim()) errs.level = "Level is required";
    if (!file) errs.file = "Please select a PDF file";
    else if (!file.name.toLowerCase().endsWith(".pdf")) errs.file = "Only PDF files are allowed";
    return errs;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    setSubmitting(true);

    const fd = new FormData();
    fd.append("drawingName", drawingName.trim());
    fd.append("optionType", optionType);
    fd.append("revision", revision.trim().toUpperCase());
    if (!isElevation) fd.append("level", level.trim());
    fd.append("status", status);
    fd.append("file", file!);

    try {
      const res = await fetch(`/api/projects/${projectId}/drawings/submit`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? "Submission failed");

      toast("Drawing submitted successfully!", "success");
      onSuccess?.();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Submission failed", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const fieldError = (key: string) =>
    errors[key] ? <p className="text-red-500 text-xs mt-1">{errors[key]}</p> : null;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Option Type */}
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">
          Drawing Type <span className="text-red-500">*</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {OPTION_TYPES.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => handleOptionChange(opt)}
              className={`px-3 py-2 rounded-lg text-sm border transition ${
                optionType === opt
                  ? "bg-blue-600 text-white border-blue-600 font-medium"
                  : "bg-white text-slate-700 border-slate-300 hover:border-blue-400"
              }`}
            >
              {OPTION_LABELS[opt]}
            </button>
          ))}
        </div>
      </div>

      {/* Level — hidden for Elevation */}
      {!isElevation && (
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Level <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={level}
            onChange={(e) => handleLevelChange(e.target.value)}
            placeholder="e.g. L1, B1, Roof"
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {fieldError("level")}
        </div>
      )}

      {/* Drawing Name — auto-filled */}
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">
          Drawing Name <span className="text-red-500">*</span>
          <span className="ml-2 text-xs text-slate-400 font-normal">(auto-filled)</span>
        </label>
        <input
          type="text"
          value={drawingName}
          onChange={(e) => { setDrawingName(e.target.value); setNameManual(true); }}
          placeholder="Drawing name"
          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        {fieldError("drawingName")}
      </div>

      {/* Revision + Status row */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Revision <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={revision}
            onChange={(e) => setRevision(e.target.value)}
            placeholder="e.g. A, B, 1, 2"
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 uppercase"
          />
          {fieldError("revision")}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Status <span className="text-red-500">*</span>
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as "IFA" | "IFC")}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="IFA">IFA — Issued for Approval</option>
            <option value="IFC">IFC — Issued for Construction</option>
          </select>
        </div>
      </div>

      {/* File upload */}
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">
          PDF File <span className="text-red-500">*</span>
        </label>
        <div
          className={`border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition ${
            file ? "border-blue-400 bg-blue-50" : "border-slate-300 hover:border-blue-400"
          }`}
          onClick={() => document.getElementById("pdf-upload")?.click()}
        >
          {file ? (
            <div className="flex items-center justify-center gap-2 text-sm text-blue-700">
              <span>📄</span>
              <span className="font-medium">{file.name}</span>
              <span className="text-slate-400">({(file.size / 1024).toFixed(0)} KB)</span>
            </div>
          ) : (
            <div className="text-slate-500 text-sm">
              <span>Click to select PDF file</span>
            </div>
          )}
          <input
            id="pdf-upload"
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
        {fieldError("file")}
      </div>

      {/* Storage preview */}
      {drawingName && revision && (
        <div className="bg-slate-50 rounded-lg px-4 py-3 text-xs text-slate-500">
          <span className="font-medium text-slate-600">Will be saved to: </span>
          <code>
            Internal/Shop Drawing/{OPTION_LABELS[optionType]}
            {!isElevation && level ? `/${level}` : ""}/{drawingName}_Rev{revision.toUpperCase()}_{status}.pdf
          </code>
        </div>
      )}

      {/* Actions */}
      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-medium rounded-lg transition"
        >
          {submitting ? "Submitting…" : "Submit Drawing"}
        </button>
      </div>
    </form>
  );
}
