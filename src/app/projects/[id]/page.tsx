"use client";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { toast } from "@/components/Toast";
import { useAuth } from "@/context/AuthContext";
import { fileUrl } from "@/lib/clientUtils";

// â”€â”€â”€ Types â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
interface ProjectLevel {
  id: number;
  name: string;
  panelCount: number;
  columnCount: number;
  order: number;
  pourZone?: string | null;
}

interface Member {
  userId: number;
  role: string;
  user: { id: number; name: string; email: string };
}

interface Project {
  id: number;
  name: string;
  description?: string | null;
  projectNumber?: string | null;
  customer?: { id: number; name: string; contactEmail?: string | null } | null;
  members: Member[];
  levels: ProjectLevel[];
}

interface Submission {
  id: number;
  drawingName: string;
  optionType: string;
  revision: string;
  level: string | null;
  zone?: string | null;
  status: "IFA" | "IFC";
  filePath: string;
  originalFilename?: string;
  projectId: number;
  submittedAt: string;
  submittedBy: number;
  submitter: { id: number; name: string; email: string };
}

interface ExternalDoc {
  id: number;
  category: string;
  subType: string;
  name: string;
  revision?: string | null;
  filePath: string;
  originalFilename: string;
  uploadedAt: string;
  uploader: { id: number; name: string };
}

interface Stats {
  progress: number;
  ifcCount: number;
  ifaCount: number;
  totalExpected: number;
  submittedCount: number;
  lastSubmission?: {
    drawingName: string;
    submittedAt: string;
    submitter: { name: string };
  } | null;
  memberCount: number;
  byType?: {
    panel?:  { submitted: number; total: number; ifc: number; ifa: number };
    column?: { submitted: number; total: number; ifc: number; ifa: number };
  };
  slotInfo?: { type: string; level: string | null; submitted: boolean; status: string | null }[];
  levelStats?: {
    level: string;
    order: number;
    panelCount: number;
    columnCount: number;
    ifaPanel: number;
    ifcPanel: number;
    ifaColumn: number;
    ifcColumn: number;
  }[];
}

type Tab = "dashboard" | "info" | "internal" | "external" | "submit" | "compare" | "members";

// â”€â”€â”€ External doc subtypes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const EXT_STRUCTURE: Record<string, { label: string; subtypes: { key: string; label: string }[] }> = {
  architecture: {
    label: "Architecture",
    subtypes: [
      { key: "footing", label: "Footing" },
      { key: "section", label: "Section" },
      { key: "concrete_setout", label: "Concrete Setout" },
      { key: "precast_elevation", label: "Precast Elevation" },
      { key: "wall_setout", label: "Wall Setout" },
    ],
  },
  structure: {
    label: "Structure",
    subtypes: [
      { key: "marking_plan", label: "Marking Plan" },
      { key: "precast_elevation", label: "Precast Elevation" },
      { key: "connection_detail", label: "Connection Detail" },
      { key: "footing", label: "Footing" },
    ],
  },
  precast: {
    label: "Precast",
    subtypes: [
      { key: "requirement", label: "Requirement" },
      { key: "markup", label: "Markup" },
    ],
  },
};

// â”€â”€â”€ Internal folder slot builder â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
interface SlotItem {
  optionType: string;
  level?: string;
  label: string;
}

function buildDrawingName(optionType: string, level?: string): string {
  const LABELS: Record<string, string> = {
    elevation: "Elevation",
    marking_plan: "Marking Plan",
    panel: "Panel",
    column: "Column",
    connection_detail: "Connection Detail",
    beam: "Beam",
  };
  return level ? `${LABELS[optionType] ?? optionType} ${level}` : (LABELS[optionType] ?? optionType);
}

function buildInternalSlots(levels: ProjectLevel[]): SlotItem[] {
  const slots: SlotItem[] = [
    { optionType: "elevation", label: "Elevation" },
    { optionType: "connection_detail", label: "Connection Detail" },
  ];

  const sorted = [...levels].sort(
    (a, b) => a.order - b.order || a.name.localeCompare(b.name)
  );

  for (const l of sorted) {
    if (l.panelCount > 0)
      slots.push({ optionType: "panel", level: l.name, label: `Panel ${l.name}` });
    if (l.columnCount > 0)
      slots.push({ optionType: "column", level: l.name, label: `Column ${l.name}` });
  }

  return slots;
}

// â”€â”€â”€ Shared constants â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const STATUS_COLORS_SHARED: Record<string, string> = {
  IFA: "bg-red-100 text-red-700",
  IFC: "bg-green-100 text-green-700",
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

const OPTION_LABELS_SHARED: Record<string, string> = {
  elevation: "Elevation",
  marking_plan: "Marking Plan",
  panel: "Panel",
  column: "Column",
  connection_detail: "Connection Detail",
  beam: "Beam",
};

// â”€â”€â”€ File Preview Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function FilePreviewModal({ url, filename, onClose }: { url: string; filename: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(100);
  const ext = (filename.toLowerCase().split(".").pop() ?? "");
  const isPdf = ext === "pdf";
  const isImage = ["png", "jpg", "jpeg", "gif", "bmp", "webp"].includes(ext);
  const canPreview = isPdf || isImage;

  return (
    <div className="fixed inset-0 z-[100] bg-black/85 flex flex-col" onClick={onClose}>
      {/* Toolbar */}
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

      {/* Content */}
      <div
        className="flex-1 overflow-auto bg-slate-800 flex items-start justify-center p-4"
        onClick={(e) => e.stopPropagation()}
      >
        {!canPreview ? (
          <div className="text-center text-slate-400 py-20">
            <div className="mb-4"><svg xmlns="http://www.w3.org/2000/svg" className="w-14 h-14 mb-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div>
            <p className="text-sm">Preview not available for <span className="uppercase font-semibold">.{ext}</span> files</p>
            <a href={url} download className="mt-4 inline-block text-blue-400 hover:text-blue-300 text-sm underline">
              Download to view
            </a>
          </div>
        ) : isImage ? (
          <img
            src={url}
            alt={filename}
            style={{ width: `${zoom}%`, maxWidth: "none" }}
            className="shadow-2xl rounded"
          />
        ) : (
          <div style={{ width: `${zoom}%`, minWidth: 320 }}>
            <embed
              src={url}
              type="application/pdf"
              style={{ width: "100%", height: "calc(100vh - 100px)", minHeight: 400 }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

// â”€â”€â”€ SVG Icon helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
const IconPencil = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
);
const IconTrash = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
  </svg>
);
const IconCompare = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4"/><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="9" y1="12" x2="15" y2="12"/>
  </svg>
);
const IconHistory = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.5"/><polyline points="12 7 12 12 15 15"/>
  </svg>
);
const IconChevronRight = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9 18 15 12 9 6"/>
  </svg>
);
const IconChevronDown = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 12 15 18 9"/>
  </svg>
);
const IconFolder = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-blue-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
  </svg>
);
const IconCopy = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
  </svg>
);
const IconCheck = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);
const IconX = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);
const IconTabDashboard = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>
  </svg>
);
const IconTabInfo = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
  </svg>
);
const IconTabInternal = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
  </svg>
);
const IconTabExternal = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
  </svg>
);
const IconTabSubmit = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
  </svg>
);
const IconTabCompare = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4"/><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="9" y1="12" x2="15" y2="12"/>
  </svg>
);
const IconTabMembers = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
  </svg>
);
const IconUpload = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
  </svg>
);
const IconUndo = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>
  </svg>
);
const IconUserMinus = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 11H22"/><path d="M21 21v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1"/><circle cx="12" cy="7" r="4"/>
  </svg>
);
const IconLink = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
  </svg>
);
const IconPlus = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
  </svg>
);
const IconSend = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
  </svg>
);
const IconChevronUp = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="18 15 12 9 6 15"/>
  </svg>
);

// â”€â”€â”€ Inline PDF Diff Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function PDFDiffModal({
  urlA,
  urlB,
  labelA,
  labelB,
  onClose,
}: {
  urlA: string;
  urlB: string;
  labelA: string;
  labelB: string;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [diffStatus, setDiffStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [sensitivity, setSensitivity] = useState(30);
  const [diffCount, setDiffCount] = useState(0);

  const runCompare = useCallback(async (pg: number, sens: number) => {
    if (!urlA || !urlB) return;
    setDiffStatus("loading");
    try {
      const pdfjsLib = await import("pdfjs-dist");
      pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const [docA, docB] = await Promise.all([
        pdfjsLib.getDocument({ url: urlA, withCredentials: true }).promise,
        pdfjsLib.getDocument({ url: urlB, withCredentials: true }).promise,
      ]);
      setTotalPages(Math.min(docA.numPages, docB.numPages));
      const pageA = await docA.getPage(pg);
      const pageB = await docB.getPage(pg);
      const viewport = pageA.getViewport({ scale: 1.5 });
      const W = viewport.width, H = viewport.height;
      const renderToCanvas = async (pdfPage: Awaited<ReturnType<typeof docA.getPage>>) => {
        const cvs = document.createElement("canvas");
        cvs.width = W; cvs.height = H;
        const ctx = cvs.getContext("2d")!;
        await pdfPage.render({ canvasContext: ctx as unknown as CanvasRenderingContext2D, canvas: cvs, viewport } as Parameters<typeof pdfPage.render>[0]).promise;
        return ctx.getImageData(0, 0, W, H);
      };
      const [dataA, dataB] = await Promise.all([renderToCanvas(pageA), renderToCanvas(pageB)]);
      const canvas = canvasRef.current!;
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext("2d")!;
      const off = document.createElement("canvas");
      off.width = W; off.height = H;
      const offCtx = off.getContext("2d")!;
      offCtx.putImageData(dataA, 0, 0);
      ctx.globalAlpha = 0.6;
      ctx.drawImage(off, 0, 0);
      ctx.globalAlpha = 1;
      const diffData = ctx.createImageData(W, H);
      let diffs = 0;
      for (let i = 0; i < dataA.data.length; i += 4) {
        const d = Math.abs(dataA.data[i] - dataB.data[i]) + Math.abs(dataA.data[i+1] - dataB.data[i+1]) + Math.abs(dataA.data[i+2] - dataB.data[i+2]);
        if (d > sens) { diffData.data[i] = 255; diffData.data[i+1] = 50; diffData.data[i+2] = 50; diffData.data[i+3] = 200; diffs++; }
      }
      const dc = document.createElement("canvas");
      dc.width = W; dc.height = H;
      dc.getContext("2d")!.putImageData(diffData, 0, 0);
      ctx.drawImage(dc, 0, 0);
      setDiffCount(diffs);
      setDiffStatus("done");
    } catch (e) {
      console.error(e);
      setDiffStatus("error");
    }
  }, [urlA, urlB]);

  useEffect(() => { runCompare(1, 30); }, [runCompare]);

  return (
    <div className="fixed inset-0 z-[60] bg-black/90 flex flex-col">
      <div className="flex items-center gap-3 px-4 py-2.5 bg-slate-900 text-white shrink-0 flex-wrap select-none">
        <div className="flex-1 min-w-0 text-xs">
          <span className="text-blue-400 font-medium">{labelA}</span>
          <span className="mx-1.5 text-slate-500">vs</span>
          <span className="text-amber-400 font-medium">{labelB}</span>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Sensitivity:</span>
          <input type="range" min={5} max={150} value={sensitivity}
            onChange={(e) => setSensitivity(Number(e.target.value))} className="w-20" />
          <span className="font-mono w-7">{sensitivity}</span>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-400">Page:</span>
            <select value={page} onChange={(e) => setPage(Number(e.target.value))}
              className="bg-slate-800 border border-slate-700 rounded px-1.5 py-0.5 text-xs">
              {Array.from({ length: totalPages }, (_, i) => (
                <option key={i+1} value={i+1}>Page {i+1}</option>
              ))}
            </select>
          </div>
        )}
        <button onClick={() => runCompare(page, sensitivity)} disabled={diffStatus === "loading"}
          className="inline-flex items-center gap-1.5 text-xs bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white px-3 py-1.5 rounded-lg transition cursor-pointer">
          <IconCompare />
          {diffStatus === "loading" ? "Comparing..." : "Re-compare"}
        </button>
        {diffStatus === "done" && (
          <span className="text-xs text-slate-400">
            <span className="text-red-400 font-bold">{diffCount.toLocaleString()}</span> diff px
          </span>
        )}
        {diffStatus === "error" && <span className="text-xs text-red-400">Failed to compare PDFs</span>}
        <button onClick={onClose} className="text-slate-400 hover:text-white text-xl font-bold leading-none">&times;</button>
      </div>
      <div className="flex-1 overflow-auto bg-slate-800 flex items-start justify-center p-4">
        {diffStatus === "loading" && (
          <div className="flex flex-col items-center py-24 gap-3">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-400" />
            <p className="text-slate-400 text-sm">Rendering PDF comparisonâ...</p>
          </div>
        )}
        {diffStatus === "error" && (
          <div className="text-center text-slate-400 py-24">
            <p className="text-red-400 font-medium mb-2">Comparison failed</p>
            <p className="text-sm">Make sure both files are valid PDF documents.</p>
          </div>
        )}
        <canvas ref={canvasRef} className={diffStatus === "done" ? "shadow-2xl rounded" : "hidden"}
          style={{ maxWidth: "100%", height: "auto" }} />
      </div>
    </div>
  );
}

// â”€â”€â”€ External Tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function ExternalTab({ projectId, canEdit }: { projectId: number; canEdit: boolean }) {
  const [docs, setDocs] = useState<ExternalDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState("");
  const [expandedSubtypes, setExpandedSubtypes] = useState<Set<string>>(new Set());
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  const fetchDocs = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const res = await fetch(`/api/projects/${projectId}/external`);
    const json = await res.json();
    if (res.ok) setDocs(json.data);
    if (!silent) setLoading(false);
  }, [projectId]);

  useEffect(() => {
    fetchDocs();
    const interval = setInterval(() => fetchDocs(true), 30000);
    return () => clearInterval(interval);
  }, [fetchDocs]);

  const docsFor = (category: string, subType: string) => {
    const q = search.toLowerCase().trim();
    return docs.filter(
      (d) => d.category === category && d.subType === subType &&
        (!q || d.name.toLowerCase().includes(q) || d.originalFilename.toLowerCase().includes(q))
    );
  };

  const toggleSubtype = (key: string) =>
    setExpandedSubtypes((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  const handleFilesSelected = async (files: FileList, category: string, subType: string) => {
    const key = `${category}:${subType}`;
    setUploading(key);
    let successCount = 0, failCount = 0;
    for (const file of Array.from(files)) {
      const fd = new FormData();
      fd.append("category", category);
      fd.append("subType", subType);
      fd.append("file", file);
      const res = await fetch(`/api/projects/${projectId}/external`, { method: "POST", body: fd });
      if (res.ok) successCount++;
      else failCount++;
    }
    setUploading(null);
    const input = fileInputsRef.current[key];
    if (input) input.value = "";
    if (successCount > 0) { toast(`${successCount} file(s) uploaded`, "success"); fetchDocs(); }
    if (failCount > 0) toast(`${failCount} upload(s) failed`, "error");
  };

  const deleteDoc = async (docId: number) => {
    if (!confirm("Delete this file? This cannot be undone.")) return;
    try {
      const res = await fetch(`/api/projects/${projectId}/external/${docId}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? "Delete failed");
      toast("File deleted", "success");
      fetchDocs();
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : "Error", "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative max-w-xs">
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input
          type="text"
          placeholder="Search drawings…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-[#2563EB] transition"
        />
      </div>

      <div className="space-y-6">
        {Object.entries(EXT_STRUCTURE).map(([catKey, cat]) => (
          <div key={catKey}>
            <h3 className="font-semibold text-slate-700 text-base mb-3 flex items-center gap-2">
              <span className="w-1 h-5 bg-blue-400 rounded-full inline-block" />
              {cat.label}
            </h3>
            <div className="space-y-2 pl-3">
              {cat.subtypes.map((sub) => {
                const slotKey = `${catKey}:${sub.key}`;
                const subDocs = docsFor(catKey, sub.key);
                const isUploading = uploading === slotKey;
                const isExpanded = expandedSubtypes.has(slotKey);
                return (
                  <div key={sub.key} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    {/* Header — always visible, click to expand/collapse */}
                    <div
                      className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-slate-50 transition select-none"
                      onClick={() => toggleSubtype(slotKey)}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400 flex items-center">
                          {isExpanded ? <IconChevronDown /> : <IconChevronRight />}
                        </span>
                        <IconFolder />
                        <span className="font-medium text-slate-700 text-sm">{sub.label}</span>
                        <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${subDocs.length > 0 ? "bg-blue-100 text-blue-700" : "text-slate-400 bg-slate-100"}`}>
                          {subDocs.length}
                        </span>
                      </div>
                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        {canEdit && (
                          <>
                            <input
                              type="file"
                              multiple
                              ref={(el) => { fileInputsRef.current[slotKey] = el; }}
                              className="hidden"
                              onChange={(e) => e.target.files && handleFilesSelected(e.target.files, catKey, sub.key)}
                            />
                            <button
                              onClick={() => fileInputsRef.current[slotKey]?.click()}
                              disabled={isUploading}
                              className="p-1.5 text-blue-600 border border-blue-200 hover:bg-blue-50 rounded-lg transition cursor-pointer disabled:opacity-50"
                              title="Upload files"
                            >
                              {isUploading ? (
                                <div className="w-3.5 h-3.5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                              ) : (
                                <IconUpload />
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {/* Collapsible content */}
                    {isExpanded && (
                      loading && subDocs.length === 0 ? (
                        <div className="px-4 py-3 text-xs text-slate-400 border-t border-slate-100">Loadingâ...</div>
                      ) : subDocs.length > 0 ? (
                        <div className="border-t border-slate-100">
                          {/* Unified table header */}
                          <div className="grid grid-cols-[minmax(0,1fr)_48px_56px_minmax(0,130px)_auto] px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase tracking-wider select-none">
                            <span>File Name</span>
                            <span className="text-center">Status</span>
                            <span className="text-center">Revision</span>
                            <span>Uploaded by · Date</span>
                            <span />
                          </div>
                          {subDocs.map((doc) => {
                            const docUrl = fileUrl(projectId, doc.filePath);
                            const docFilename = doc.originalFilename ?? doc.name;
                            return (
                              <div key={doc.id} className="grid grid-cols-[minmax(0,1fr)_48px_56px_minmax(0,130px)_auto] items-center px-3 py-1.5 hover:bg-slate-50 border-t border-slate-100 text-xs">
                                <span className="font-medium text-slate-700 truncate pr-2" title={docFilename}>{docFilename}</span>
                                <span className="text-slate-400 text-center">—</span>
                                <span className="text-slate-500 text-center font-mono">{doc.revision ? `Rev ${doc.revision}` : "—"}</span>
                                <span className="text-slate-400 truncate">{doc.uploader.name} · {new Date(doc.uploadedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</span>
                                <div className="flex items-center gap-1 shrink-0 justify-end">
                                  <button
                                    onClick={() => { setPreviewUrl(docUrl); setPreviewName(docFilename); }}
                                    className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition" title="Preview"
                                  >
                                    <IconEye />
                                  </button>
                                  <a href={docUrl} download={docFilename}
                                    className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg transition" title="Download">
                                    <IconDownload />
                                  </a>
                                  {canEdit && (
                                    <button onClick={() => deleteDoc(doc.id)}
                                      className="p-1.5 text-red-400 hover:bg-red-50 hover:text-red-600 rounded-lg transition" title="Delete">
                                      <IconTrash />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="px-4 py-4 text-sm text-slate-400 text-center border-t border-slate-100">No files yet</div>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {previewUrl && (
        <FilePreviewModal url={previewUrl} filename={previewName} onClose={() => setPreviewUrl(null)} />
      )}
    </div>

  );
}

// â”€â”€â”€ Internal Upload Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function InternalUploadModal({
  projectId,
  slot,
  onClose,
  onSuccess,
}: {
  projectId: number;
  slot: SlotItem;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [revision, setRevision] = useState("");
  const [status, setStatus] = useState<"IFA" | "IFC">("IFA");
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setFiles((prev) => [...prev, ...Array.from(list)]);
  };
  const removeFile = (idx: number) => setFiles((prev) => prev.filter((_, i) => i !== idx));

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(false); };
  const handleDrop = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(false); addFiles(e.dataTransfer.files); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revision.trim()) { toast("Revision is required", "error"); return; }
    if (files.length === 0) { toast("Please select at least one file", "error"); return; }
    setUploading(true);
    let ok = 0, fail = 0;
    for (const file of files) {
      const drawName = file.name.replace(/\.[^.]+$/, "");
      const rev = revision.trim().toUpperCase();
      const buildFd = (overwrite: boolean) => {
        const fd = new FormData();
        fd.append("drawingName", drawName);
        fd.append("optionType", slot.optionType);
        fd.append("revision", rev);
        if (slot.level) fd.append("level", slot.level);
        fd.append("status", status);
        fd.append("file", file);
        if (overwrite) fd.append("overwrite", "true");
        return fd;
      };
      try {
        let res = await fetch(`/api/projects/${projectId}/drawings/submit`, { method: "POST", body: buildFd(false) });
        if (res.status === 409) {
          const confirmed = window.confirm(`"${drawName}" Rev ${rev} already exists.\n\nOverwrite?`);
          if (!confirmed) { fail++; continue; }
          res = await fetch(`/api/projects/${projectId}/drawings/submit`, { method: "POST", body: buildFd(true) });
        }
        if (res.ok) ok++; else fail++;
      } catch { fail++; }
    }
    setUploading(false);
    if (ok > 0) { toast(`${ok} file(s) uploaded!`, "success"); onSuccess(); onClose(); }
    if (fail > 0) toast(`${fail} upload(s) failed`, "error");
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6">
        <h3 className="font-semibold text-slate-800 mb-1">Upload Drawing(s)</h3>
        <p className="text-xs text-slate-500 mb-4">
          {slot.label}{slot.level ? ` — Level ${slot.level}` : ""}
          <span className="ml-2 text-slate-400">Each file's name (without extension) becomes the drawing name.</span>
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Revision <span className="text-red-500">*</span></label>
              <input type="text" required value={revision} onChange={(e) => setRevision(e.target.value)} maxLength={10}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="e.g. A, B, 01" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <div className="flex gap-2">
                {(["IFA", "IFC"] as const).map((s) => (
                  <button key={s} type="button" onClick={() => setStatus(s)}
                    className={`flex-1 py-2 text-sm font-medium rounded-lg border transition ${status === s ? (s === "IFA" ? "bg-yellow-500 border-yellow-500 text-white" : "bg-green-500 border-green-500 text-white") : "bg-white border-slate-300 text-slate-600"}`}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div>
            <div className="text-sm font-medium text-slate-700 mb-2 flex items-center justify-between">
              <span>Files (PDF / DWG / DXF) <span className="text-red-500">*</span></span>
              <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs text-blue-600 border border-blue-200 hover:bg-blue-50 px-2.5 py-1 rounded-lg transition">
                <IconPlus /><span>Add Files</span>
                <input type="file" accept=".pdf,.dwg,.dxf" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
              </label>
            </div>
            {files.length === 0 ? (
              <div
                onDragOver={handleDragOver}
                onDragEnter={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`relative flex flex-col items-center justify-center w-full h-24 border-2 border-dashed rounded-xl transition ${isDragging ? "border-blue-500 bg-blue-50/60" : "border-slate-300 hover:border-blue-400 hover:bg-blue-50/30"}`}
              >
                <span className="text-slate-400 text-sm pointer-events-none">{isDragging ? "Drop files here" : "Click to choose files, or drag & drop"}</span>
                <span className="text-xs text-slate-400 mt-1 pointer-events-none">.pdf, .dwg, .dxf</span>
                <label className="absolute inset-0 cursor-pointer opacity-0">
                  <input type="file" accept=".pdf,.dwg,.dxf" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
                </label>
              </div>
            ) : (
              <div
                onDragOver={handleDragOver}
                onDragEnter={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border rounded-lg overflow-hidden relative transition ${isDragging ? "border-blue-400 ring-2 ring-blue-200" : "border-slate-200"}`}
              >
                {isDragging && (
                  <div className="absolute inset-0 bg-blue-50/80 flex items-center justify-center z-10 pointer-events-none rounded-lg">
                    <span className="text-sm font-medium text-blue-600">Drop to add files</span>
                  </div>
                )}
                {files.map((f, i) => (
                  <div key={i} className="flex items-center justify-between px-3 py-2 border-b border-slate-100 last:border-b-0 hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-slate-700 font-medium truncate">{f.name}</p>
                      <p className="text-xs text-slate-400">Drawing name: {f.name.replace(/\.[^.]+$/, "")}</p>
                    </div>
                    <button type="button" onClick={() => removeFile(i)}
                      className="ml-2 p-1 text-red-400 hover:bg-red-50 hover:text-red-600 rounded transition shrink-0">
                      <IconTrash />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition">Cancel</button>
            <button type="submit" disabled={uploading || files.length === 0} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition">
              {uploading ? "Uploading..." : `Upload ${files.length > 0 ? `${files.length} ` : ""}File(s)`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// â”€â”€â”€ Internal Rename Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function InternalRenameModal({
  projectId,
  submission,
  onClose,
  onSuccess,
}: {
  projectId: number;
  submission: Submission;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [newName, setNewName] = useState(submission.drawingName);
  const [saving, setSaving] = useState(false);

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/submissions/${submission.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ drawingName: newName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? "Rename failed");
      toast("Renamed!", "success");
      onSuccess();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Error", "error");
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
        <h3 className="font-semibold text-slate-800 mb-4">Rename Drawing</h3>
        <form onSubmit={handleRename}>
          <input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition">
              {saving ? "Saving..." : "Rename"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// â”€â”€â”€ Internal Tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function ExportConfigModal({ optionType: _ot, title, sampleNames, onClose, onExport }: {
  optionType: string; title: string; sampleNames: string[];
  onClose: () => void; onExport: (config: ExportConfig) => void;
}) {
  const [stripPrefix, setStripPrefix] = useState("");
  const [stripSuffix, setStripSuffix] = useState("");
  const applyRule = (name: string) => {
    let r = name;
    if (stripPrefix && r.includes(stripPrefix)) r = r.slice(r.indexOf(stripPrefix) + stripPrefix.length);
    if (stripSuffix && r.includes(stripSuffix)) r = r.slice(0, r.indexOf(stripSuffix));
    return r || name;
  };
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
        <h3 className="font-semibold text-slate-800 mb-4">Export CSV — {title}</h3>
        <div className="space-y-3 mb-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Strip prefix (remove up to and including):</label>
            <input value={stripPrefix} onChange={(e) => setStripPrefix(e.target.value)} placeholder='e.g. "P123-"'
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Strip suffix (remove from this text onwards):</label>
            <input value={stripSuffix} onChange={(e) => setStripSuffix(e.target.value)} placeholder='e.g. "_Rev"'
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
        </div>
        {sampleNames.length > 0 && (
          <div className="bg-slate-50 rounded-lg p-3 mb-4">
            <p className="text-xs font-medium text-slate-500 mb-2">Preview (first 4 drawing names):</p>
            <div className="space-y-1">
              {sampleNames.map((n) => (
                <div key={n} className="text-xs flex items-center gap-2">
                  <span className="text-slate-500 truncate max-w-[150px]">{n}</span>
                  <span className="text-slate-400 shrink-0">→</span>
                  <span className="text-blue-700 font-medium truncate max-w-[150px]">{applyRule(n)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition">Cancel</button>
          <button onClick={() => onExport({ stripPrefix, stripSuffix })}
            className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-lg transition">Export CSV</button>
        </div>
      </div>
    </div>
  );
}

function InternalTab({
  projectId,
  levels,
  canEdit,
}: {
  projectId: number;
  levels: ProjectLevel[];
  canEdit: boolean;
}) {
  const [allDrawings, setAllDrawings] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadSlot, setUploadSlot] = useState<SlotItem | null>(null);
  const [renameSubmission, setRenameSubmission] = useState<Submission | null>(null);
  const [expandedHistory, setExpandedHistory] = useState<Set<string>>(new Set());
  // expandedFolders: level sub-folders — key absent = collapsed (default closed)
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  // expandedSections: top-level sections — key absent = collapsed (default closed)
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState("");
  const [search, setSearch] = useState("");
  // PDF diff compare modal
  const [diffModal, setDiffModal] = useState<{ urlA: string; urlB: string; labelA: string; labelB: string } | null>(null);
  const [exportDialog, setExportDialog] = useState<{ optionType: string; title: string } | null>(null);
  const [pendingDeletes, setPendingDeletes] = useState<Set<number>>(new Set());
  const pendingTimers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const res = await fetch(`/api/projects/${projectId}/drawings?all=true`);
    const json = await res.json();
    if (res.ok) setAllDrawings(json.data);
    if (!silent) setLoading(false);
  }, [projectId]);

  useEffect(() => {
    fetchAll();
    const interval = setInterval(() => fetchAll(true), 30000);
    return () => clearInterval(interval);
  }, [fetchAll]);

  const deleteSubmission = useCallback((subId: number) => {
    if (pendingTimers.current.has(subId)) return;
    setPendingDeletes(prev => { const n = new Set(prev); n.add(subId); return n; });
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/submissions/${subId}`, { method: "DELETE" });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message ?? "Delete failed");
        toast("File deleted", "success");
        fetchAll();
      } catch (e: unknown) {
        toast(e instanceof Error ? e.message : "Error", "error");
      } finally {
        setPendingDeletes(prev => { const n = new Set(prev); n.delete(subId); return n; });
        pendingTimers.current.delete(subId);
      }
    }, 5000);
    pendingTimers.current.set(subId, timer);
  }, [projectId, fetchAll]);

  const restoreSubmission = useCallback((subId: number) => {
    const t = pendingTimers.current.get(subId);
    if (t !== undefined) clearTimeout(t);
    pendingTimers.current.delete(subId);
    setPendingDeletes(prev => { const n = new Set(prev); n.delete(subId); return n; });
    toast("Delete cancelled", "success");
  }, []);

  const deleteFolder = useCallback(async (params: { optionType: string; level?: string; zone?: string; label: string }) => {
    const { optionType, level, zone, label } = params;
    if (!confirm(`Delete ALL drawings in "${label}"?\n\nThis will permanently remove all files and cannot be undone.`)) return;
    const sp = new URLSearchParams({ optionType });
    if (level) sp.set("level", level);
    if (zone) sp.set("zone", zone);
    const res = await fetch(`/api/projects/${projectId}/drawings?${sp}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({})) as { deleted?: number; message?: string };
    if (res.ok) {
      toast(`Deleted ${json.deleted ?? "all"} file(s) from "${label}"`, "success");
      fetchAll();
    } else {
      toast(json.message ?? "Delete failed", "error");
    }
  }, [projectId, fetchAll]);

  const toggleHistory = (key: string) =>
    setExpandedHistory((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
  const toggleFolder = (key: string) =>
    setExpandedFolders((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
  const toggleSection = (key: string) =>
    setExpandedSections((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });

  const openCompare = (drawingName: string) => {
    // Only compare PDF files of the same drawing name
    const subs = allDrawings
      .filter((d) => d.drawingName === drawingName && d.filePath.toLowerCase().endsWith(".pdf"))
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
    if (subs.length < 2) { toast("Need at least 2 PDF revisions to compare", "error"); return; }
    setDiffModal({
      urlA: fileUrl(subs[0].projectId, subs[0].filePath),
      urlB: fileUrl(subs[1].projectId, subs[1].filePath),
      labelA: `${subs[0].drawingName} Rev${subs[0].revision} (Latest)`,
      labelB: `${subs[1].drawingName} Rev${subs[1].revision} (Previous)`,
    });
  };

  // Returns a file extension from a path (lower-case, no dot)
  const getFileExt = (path: string) => (path.split(".").pop() ?? "").toLowerCase();
  // Group key: drawingName|ext — files with same name but different format are separate entries
  const fileGroupKey = (d: Submission) => `${d.drawingName}|${getFileExt(d.filePath)}`;

  // zone: undefined = no zone filter; null = only files WITHOUT zone; string = only files WITH that zone
  const groupForSlot = (optionType: string, level?: string, zone?: string | null): Map<string, Submission[]> => {
    const q = search.toLowerCase().trim();
    const relevant = allDrawings.filter((d) => {
      if (d.optionType !== optionType) return false;
      if (level !== undefined && d.level !== level) return false;
      if (zone !== undefined) {
        if (zone === null) { if (d.zone) return false; }
        else { if (d.zone !== zone) return false; }
      }
      if (q && !d.drawingName.toLowerCase().includes(q) && !(d.level ?? "").toLowerCase().includes(q) && !(d.originalFilename ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
    const map = new Map<string, Submission[]>();
    for (const d of relevant) {
      const key = fileGroupKey(d);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(d);
    }
    for (const arr of map.values())
      arr.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
    return map;
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

  // Export CSV with optional name transformation
  const exportExcel = (optionType: string, title: string, config: ExportConfig) => {
    const allRows = allDrawings.filter((d) => d.optionType === optionType);
    if (allRows.length === 0) { toast("No data to export", "error"); return; }
    // Keep only the latest revision per drawing name
    const latestMap = new Map<string, Submission>();
    for (const d of allRows) {
      const existing = latestMap.get(d.drawingName);
      if (!existing || new Date(d.submittedAt) > new Date(existing.submittedAt)) {
        latestMap.set(d.drawingName, d);
      }
    }
    const rows = [...latestMap.values()].sort((a, b) =>
      (a.level ?? "").localeCompare(b.level ?? "") || a.drawingName.localeCompare(b.drawingName)
    );
    const applyRule = (name: string) => {
      let r = name;
      if (config.stripPrefix && r.includes(config.stripPrefix)) r = r.slice(r.indexOf(config.stripPrefix) + config.stripPrefix.length);
      if (config.stripSuffix && r.includes(config.stripSuffix)) r = r.slice(0, r.indexOf(config.stripSuffix));
      return r || name;
    };
    const header = ["No.", "Drawing Name", "Level", "Revision", "Status", "Date"];
    const csvRows = [
      header.join(","),
      ...rows.map((d, i) => [
        i + 1,
        `"${applyRule(d.drawingName).replace(/"/g, '""')}"`,
        `"${(d.level ?? "").replace(/"/g, '""')}"`,
        d.revision, d.status,
        new Date(d.submittedAt).toLocaleDateString("en-GB"),
      ].join(",")),
    ];
        const blob = new Blob(["\uFEFF" + csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `${title.replace(/[^a-z0-9]/gi, "_")}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  };

  // FileRow: renders one submission — grid layout (filename | status | rev | uploader+date | actions)
  // Actions order: compare → backup/history → review → download → edit → delete
  const FileRow = ({ sub, allSubs, isBackup, hasHistory, historyExpanded, onToggleHistory }: {
    sub: Submission; allSubs: Submission[]; isBackup?: boolean;
    hasHistory?: boolean; historyExpanded?: boolean; onToggleHistory?: () => void;
  }) => {
    const url = fileUrl(sub.projectId, sub.filePath);
    const fname = sub.originalFilename ?? sub.drawingName;
    const ext = (sub.filePath.split(".").pop() ?? "").toUpperCase();
    // PDF compare only works for same drawingName + PDF ext
    const pdfSiblings = allSubs.filter((s) => s.filePath.toLowerCase().endsWith(".pdf") && s.drawingName === sub.drawingName);
    const hasPDFHistory = pdfSiblings.length >= 2;
    return (
      <div className={`grid grid-cols-[minmax(0,1fr)_40px_auto] sm:grid-cols-[minmax(0,1fr)_48px_56px_minmax(0,130px)_auto] items-center px-3 py-1.5 border-b border-slate-100 last:border-b-0 transition text-xs ${pendingDeletes.has(sub.id) ? "opacity-50 bg-red-50/30" : "hover:bg-slate-50"} ${isBackup ? "bg-amber-50/30" : ""}`}>
        <span className="font-medium text-slate-700 truncate pr-2" title={fname}>
          {fname}
          {isBackup && <span className="ml-1.5 px-1 py-0.5 bg-amber-100 text-amber-600 rounded font-medium">backup</span>}
          {ext && ext !== fname.split(".").pop()?.toUpperCase() && <span className="ml-1 text-slate-400 font-normal">.{ext.toLowerCase()}</span>}
        </span>
        <span className={`px-1.5 py-0.5 rounded font-medium text-center ${STATUS_COLORS_SHARED[sub.status] ?? ""}`}>{sub.status}</span>
        <span className="hidden sm:block text-slate-500 text-center font-mono">Rev {sub.revision}</span>
        <span className="hidden sm:block text-slate-400 truncate">{sub.submitter.name} · {formatDate(sub.submittedAt)}</span>
        <div className="flex items-center gap-0.5 justify-end">
          {/* 1. Compare */}
          {hasPDFHistory && (
            <button onClick={() => openCompare(sub.drawingName)}
              className="p-1.5 text-purple-600 hover:bg-purple-50 rounded-lg transition" title="Compare revisions"><IconCompare /></button>
          )}
          {/* 2. Backup files / history toggle */}
          {hasHistory && !isBackup && onToggleHistory && (
            <button onClick={onToggleHistory}
              className={`p-1.5 rounded-lg transition ${historyExpanded ? "text-amber-600 bg-amber-50" : "text-amber-500 hover:bg-amber-50"}`}
              title={historyExpanded ? "Hide backup files" : "Show backup files"}>
              <IconHistory />
            </button>
          )}
          {/* 3. Review */}
          <button onClick={() => { setPreviewUrl(url); setPreviewName(fname); }}
            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition" title="Review"><IconEye /></button>
          {/* 4. Download */}
          <a href={url} download
            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg transition inline-flex" title="Download"><IconDownload /></a>
          {/* 5. Share link */}
          {!isBackup && (
            <button
              onClick={async () => {
                try {
                  const res = await fetch(`/api/projects/${sub.projectId}/share`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ submissionId: sub.id }),
                  });
                  if (!res.ok) { toast("Could not generate share link", "error"); return; }
                  const j = await res.json();
                  await navigator.clipboard.writeText(j.data.url);
                  toast("Share link copied! Valid for 7 days.", "success");
                } catch {
                  toast("Could not copy link", "error");
                }
              }}
              className="p-1.5 text-indigo-500 hover:bg-indigo-50 rounded-lg transition" title="Copy share link (no login needed)">
              <IconLink />
            </button>
          )}
          {/* 6. Edit */}
          {canEdit && !isBackup && (
            <button onClick={() => setRenameSubmission(sub)}
              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg transition" title="Edit"><IconPencil /></button>
          )}
          {/* 7. Delete / Restore */}
          {canEdit && (
            pendingDeletes.has(sub.id) ? (
              <button onClick={() => restoreSubmission(sub.id)}
                className="p-1.5 text-emerald-600 bg-emerald-50 rounded-lg animate-undo-fade cursor-pointer" title="Undo delete (5s)">
                <IconUndo />
              </button>
            ) : (
              <button onClick={() => deleteSubmission(sub.id)}
                className="p-1.5 text-red-400 hover:bg-red-50 hover:text-red-600 rounded-lg transition cursor-pointer" title="Delete">
                <IconTrash />
              </button>
            )
          )}
        </div>
      </div>
    );
  };

  // Unified file table header — same columns used everywhere
  const FileTableHeader = () => (
    <div className="grid grid-cols-[minmax(0,1fr)_40px_auto] sm:grid-cols-[minmax(0,1fr)_48px_56px_minmax(0,130px)_auto] px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase tracking-wider select-none">
      <span>File Name</span>
      <span className="text-center">Status</span>
      <span className="hidden sm:block text-center">Revision</span>
      <span className="hidden sm:block">Uploaded by · Date</span>
      <span />
    </div>
  );

  const DrawingSlot = ({ drawingName, subs, histKey }: { drawingName: string; subs: Submission[]; histKey: string }) => {
    const latest = subs[0];
    const history = subs.slice(1);
    const hKey = `${histKey}:${drawingName}`;
    return (
      <div>
        <FileRow
          sub={latest} allSubs={subs}
          hasHistory={history.length > 0}
          historyExpanded={expandedHistory.has(hKey)}
          onToggleHistory={() => toggleHistory(hKey)}
        />
        {history.length > 0 && expandedHistory.has(hKey) && (
          <div className="border-t border-amber-100 bg-amber-50/30">
            {history.map((h) => <FileRow key={h.id} sub={h} allSubs={subs} isBackup />)}
          </div>
        )}
      </div>
    );
  };

  // Non-leveled section (Elevation, Connection Detail) — flat file list
  const renderFlatSection = (title: string, optionType: string) => {
    const sectionKey = optionType;
    const isOpen = expandedSections.has(sectionKey);
    const drawingMap = groupForSlot(optionType);
    const totalFiles = allDrawings.filter((d) => d.optionType === optionType).length;
    return (
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-slate-50 cursor-pointer hover:bg-slate-100 transition select-none"
          onClick={() => toggleSection(sectionKey)}>
          <h3 className="font-semibold text-slate-700 text-sm flex items-center gap-2">
            <span className="text-slate-400 flex items-center">{isOpen ? <IconChevronDown /> : <IconChevronRight />}</span>
            <span className="w-1 h-4 bg-blue-400 rounded-full inline-block" />
            {title}
            <span className="text-xs text-slate-400 font-normal">({totalFiles})</span>
          </h3>
          {canEdit && (
            <button onClick={(e) => { e.stopPropagation(); setUploadSlot({ optionType, label: title }); }}
              className="p-1.5 text-blue-600 border border-blue-200 hover:bg-blue-50 rounded-lg transition cursor-pointer" title="Upload files">
              <IconUpload />
            </button>
          )}
        </div>
        {isOpen && (
          drawingMap.size === 0
            ? <p className="text-sm text-slate-400 px-4 py-5 text-center">No files yet</p>
            : <div>
                <FileTableHeader />
                {[...drawingMap.entries()].map(([name, subs]) =>
              <DrawingSlot key={name} drawingName={name} subs={subs} histKey={optionType} />
            )}</div>
        )}
      </div>
    );
  };

  // Leveled section — collapses at section AND folder level
  const renderLeveledSection = (title: string, optionType: string, exportable = false) => {
    const sectionKey = optionType;
    const isOpen = expandedSections.has(sectionKey);
    const projectLevels = levels.filter((l) => optionType === "panel" ? l.panelCount > 0 : optionType === "column" ? l.columnCount > 0 : true).map((l) => l.name);
    const extraLevels = [...new Set(allDrawings.filter((d) => d.optionType === optionType && d.level).map((d) => d.level as string))].filter((l) => !projectLevels.includes(l));
    const allLevels = [...projectLevels, ...extraLevels];
    const totalFiles = allDrawings.filter((d) => d.optionType === optionType).length;

    return (
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-slate-50 cursor-pointer hover:bg-slate-100 transition select-none"
          onClick={() => toggleSection(sectionKey)}>
          <h3 className="font-semibold text-slate-700 text-sm flex items-center gap-2">
            <span className="text-slate-400 flex items-center">{isOpen ? <IconChevronDown /> : <IconChevronRight />}</span>
            <span className="w-1 h-4 bg-blue-400 rounded-full inline-block" />
            {title}
            <span className="text-xs text-slate-400 font-normal">({totalFiles})</span>
          </h3>
          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            {exportable && (
              <button onClick={() => setExportDialog({ optionType, title })}
                className="text-xs text-green-700 border border-green-200 hover:bg-green-50 px-2 py-0.5 rounded-lg transition">
                CSV
              </button>
            )}
            {canEdit && (
              <button onClick={() => setUploadSlot({ optionType, label: title })}
                className="p-1.5 text-blue-600 border border-blue-200 hover:bg-blue-50 rounded-lg transition cursor-pointer" title="Upload files">
                <IconUpload />
              </button>
            )}
          </div>
        </div>
        {isOpen && (
          allLevels.length === 0
            ? <p className="text-sm text-slate-400 px-4 py-5 text-center">No levels defined — use Upload to add files</p>
            : <div>{allLevels.map((level) => {
              const folderKey = `${optionType}:${level}`;
              const isFolderOpen = expandedFolders.has(folderKey);
              const drawingMap = groupForSlot(optionType, level);
              const folderFileCount = allDrawings.filter((d) => d.optionType === optionType && d.level === level).length;
              return (
                <div key={level} className="border-b border-slate-100 last:border-b-0">
                  <div className="flex items-center justify-between px-4 py-2 bg-blue-50/40 cursor-pointer hover:bg-blue-50/70 transition select-none"
                    onClick={() => toggleFolder(folderKey)}>
                    <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                      <span className="text-slate-500 flex items-center">{isFolderOpen ? <IconChevronDown /> : <IconChevronRight />}</span>
                      <IconFolder />
                      {level}
                      <span className="font-normal text-slate-400 ml-1">({folderFileCount})</span>
                    </span>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <a href={`/api/projects/${projectId}/drawings/zip?optionType=${optionType}&level=${encodeURIComponent(level)}&label=${encodeURIComponent(`${title} ${level}`)}`}
                        download={`${title} ${level}.zip`}
                        className="p-1.5 text-slate-500 border border-slate-200 hover:bg-slate-50 rounded-lg transition cursor-pointer" title="Download all as ZIP">
                        <IconDownload />
                      </a>
                      {canEdit && (
                        <>
                          <button onClick={() => setUploadSlot({ optionType, level, label: `${title} ${level}` })}
                            className="p-1.5 text-blue-600 border border-blue-200 hover:bg-blue-50 rounded-lg transition cursor-pointer" title="Upload to this folder">
                            <IconUpload />
                          </button>
                          <button onClick={() => deleteFolder({ optionType, level, label: `${title} ${level}` })}
                            className="p-1.5 text-red-500 border border-red-200 hover:bg-red-50 rounded-lg transition cursor-pointer"
                            title="Delete all files in this folder">
                            <IconTrash />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {isFolderOpen && (
                    drawingMap.size === 0
                      ? <p className="text-sm text-slate-400 px-4 py-4 text-center">No files yet</p>
                      : <div>
                          <FileTableHeader />
                          {[...drawingMap.entries()].map(([name, subs]) =>
                          <DrawingSlot key={name} drawingName={name} subs={subs} histKey={folderKey} />
                        )}</div>
                  )}
                </div>
              );
            })}</div>
        )}
      </div>
    );
  };

  // Shop Drawing parent — groups Panel, Column, Beam as sub-sections
  const renderMarkingPlanSection = () => {
    const sectionKey = "marking_plan";
    const isOpen = expandedSections.has(sectionKey);
    const projectLevelNames = levels.map((l) => l.name);
    const extraLevels = [...new Set(allDrawings.filter((d) => d.optionType === "marking_plan" && d.level).map((d) => d.level as string))].filter((l) => !projectLevelNames.includes(l));
    const allLevels = [...projectLevelNames, ...extraLevels];
    const totalFiles = allDrawings.filter((d) => d.optionType === "marking_plan").length;
    const MP_SUBFOLDERS = [
      { key: "mp" as const, label: "Marking Plan" },
      { key: "dowel" as const, label: "Dowel Plan" },
      { key: "bracing" as const, label: "Bracing Plan" },
      { key: "halfen" as const, label: "Halfen" },
    ];
    const groupForMPSub = (level: string, subfolder: "mp" | "dowel" | "bracing" | "halfen") => {
      const q = search.toLowerCase().trim();
      const relevant = allDrawings.filter((d) => {
        if (d.optionType !== "marking_plan" || d.level !== level) return false;
        if (q && !d.drawingName.toLowerCase().includes(q) && !(d.originalFilename ?? "").toLowerCase().includes(q)) return false;
        const lower = d.drawingName.toLowerCase();
        if (subfolder === "dowel") return lower.includes("dowel");
        if (subfolder === "bracing") return lower.includes("bracing");
        if (subfolder === "halfen") return lower.includes("halfen");
        return !lower.includes("dowel") && !lower.includes("bracing") && !lower.includes("halfen");
      });
      const map = new Map<string, Submission[]>();
      for (const d of relevant) {
        const key = `${d.drawingName}|${(d.filePath.split(".").pop() ?? "").toLowerCase()}`;
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(d);
      }
      for (const arr of map.values())
        arr.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
      return map;
    };
    return (
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-slate-50 cursor-pointer hover:bg-slate-100 transition select-none"
          onClick={() => toggleSection(sectionKey)}>
          <h3 className="font-semibold text-slate-700 text-sm flex items-center gap-2">
            <span className="text-slate-400 flex items-center">{isOpen ? <IconChevronDown /> : <IconChevronRight />}</span>
            <span className="w-1 h-4 bg-blue-400 rounded-full inline-block" />
            Marking Plan
            <span className="text-xs text-slate-400 font-normal">({totalFiles})</span>
          </h3>
        </div>
        {isOpen && (
          allLevels.length === 0
            ? <p className="text-sm text-slate-400 px-4 py-5 text-center">No levels defined — use Upload to add files</p>
            : <div>{allLevels.map((level) => {
              const folderKey = `marking_plan:${level}`;
              const isFolderOpen = expandedFolders.has(folderKey);
              const folderFileCount = allDrawings.filter((d) => d.optionType === "marking_plan" && d.level === level).length;
              return (
                <div key={level} className="border-b border-slate-100 last:border-b-0">
                  <div className="flex items-center justify-between px-4 py-2 bg-blue-50/40 cursor-pointer hover:bg-blue-50/70 transition select-none"
                    onClick={() => toggleFolder(folderKey)}>
                    <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                      <span className="text-slate-500 flex items-center">{isFolderOpen ? <IconChevronDown /> : <IconChevronRight />}</span>
                      <IconFolder />
                      {level}
                      <span className="font-normal text-slate-400 ml-1">({folderFileCount})</span>
                    </span>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <a href={`/api/projects/${projectId}/drawings/zip?optionType=marking_plan&level=${encodeURIComponent(level)}&label=${encodeURIComponent(`Marking Plan ${level}`)}`}
                        download={`Marking Plan ${level}.zip`}
                        className="p-1.5 text-slate-500 border border-slate-200 hover:bg-slate-50 rounded-lg transition cursor-pointer" title="Download all as ZIP">
                        <IconDownload />
                      </a>
                    </div>
                  </div>
                  {isFolderOpen && (
                    <div className="ml-4">
                      {MP_SUBFOLDERS.map(({ key, label }) => {
                        const subKey = `mp_sub:${level}:${key}`;
                        const isSubOpen = expandedFolders.has(subKey);
                        const subMap = groupForMPSub(level, key);
                        const subCount = [...subMap.values()].reduce((n, a) => n + a.length, 0);
                        return (
                          <div key={key} className="border-b border-slate-100 last:border-b-0">
                            <div className="flex items-center justify-between px-4 py-1.5 bg-slate-50/80 cursor-pointer hover:bg-slate-100/80 transition select-none"
                              onClick={() => toggleFolder(subKey)}>
                              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                                <span className="text-slate-400 flex items-center">{isSubOpen ? <IconChevronDown /> : <IconChevronRight />}</span>
                                <IconFolder />
                                {label}
                                <span className="font-normal text-slate-400 ml-1">({subCount})</span>
                              </span>
                              {canEdit && (
                                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                  <button onClick={() => setUploadSlot({ optionType: "marking_plan", level, label: `Marking Plan ${level}` })}
                                    className="p-1.5 text-blue-600 border border-blue-200 hover:bg-blue-50 rounded-lg transition cursor-pointer" title="Upload to this folder">
                                    <IconUpload />
                                  </button>
                                  <button onClick={() => deleteFolder({ optionType: "marking_plan", level, label: `Marking Plan ${level}` })}
                                    className="p-1.5 text-red-500 border border-red-200 hover:bg-red-50 rounded-lg transition cursor-pointer"
                                    title="Delete all files in this level">
                                    <IconTrash />
                                  </button>
                                </div>
                              )}
                            </div>
                            {isSubOpen && (
                              subMap.size === 0
                                ? <p className="text-xs text-slate-400 px-4 py-3 text-center">No files yet</p>
                                : <div>
                                    <FileTableHeader />
                                    {[...subMap.entries()].map(([name, subs]) =>
                                    <DrawingSlot key={name} drawingName={name} subs={subs} histKey={subKey} />
                                  )}</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}</div>
        )}
      </div>
    );
  };

  // Shop Drawing parent — groups Panel, Column, Beam as sub-sections
  const renderShopDrawingParent = () => {
    const sectionKey = "shop_drawing";
    const isOpen = expandedSections.has(sectionKey);
    const sdTypes = ["panel", "column", "beam"] as const;
    const totalFiles = allDrawings.filter((d) => sdTypes.includes(d.optionType as typeof sdTypes[number])).length;
    const sdLabels: Record<string, string> = { panel: "Panel", column: "Column", beam: "Beam" };
    return (
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-slate-50 cursor-pointer hover:bg-slate-100 transition select-none"
          onClick={() => toggleSection(sectionKey)}>
          <h3 className="font-semibold text-slate-700 text-sm flex items-center gap-2">
            <span className="text-slate-400 flex items-center">{isOpen ? <IconChevronDown /> : <IconChevronRight />}</span>
            <span className="w-1 h-4 bg-purple-400 rounded-full inline-block" />
            Shop Drawing
            <span className="text-xs text-slate-400 font-normal">({totalFiles})</span>
          </h3>
        </div>
        {isOpen && (
          <div className="border-t border-slate-100">
            {sdTypes.map((type) => {
              const subKey = `sd_sub:${type}`;
              const isSubOpen = expandedSections.has(subKey);
              const projectLevels = levels.filter((l) => type === "panel" ? l.panelCount > 0 : type === "column" ? l.columnCount > 0 : false).map((l) => l.name);
              const extraLevels = [...new Set(allDrawings.filter((d) => d.optionType === type && d.level).map((d) => d.level as string))].filter((l) => !projectLevels.includes(l));
              const allLevels = [...projectLevels, ...extraLevels];
              const subCount = allDrawings.filter((d) => d.optionType === type).length;
              return (
                <div key={type} className="border-b border-slate-100 last:border-b-0">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-purple-50/30 cursor-pointer hover:bg-purple-50/60 transition select-none"
                    onClick={() => toggleSection(subKey)}>
                    <span className="text-sm font-semibold text-slate-600 flex items-center gap-2">
                      <span className="text-slate-400 flex items-center">{isSubOpen ? <IconChevronDown /> : <IconChevronRight />}</span>
                      {sdLabels[type]}
                      <span className="text-xs font-normal text-slate-400">({subCount})</span>
                    </span>
                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <button onClick={() => setExportDialog({ optionType: type, title: sdLabels[type] })}
                        className="text-xs text-green-700 border border-green-200 hover:bg-green-50 px-2 py-0.5 rounded-lg transition">
                        CSV
                      </button>
                    </div>
                  </div>
                  {isSubOpen && (
                    allLevels.length === 0
                      ? <p className="text-sm text-slate-400 px-4 py-4 text-center">No levels defined</p>
                      : <div>{allLevels.map((level) => {
                        const folderKey = `${type}:${level}`;
                        const isFolderOpen = expandedFolders.has(folderKey);
                        const folderCount = allDrawings.filter((d) => d.optionType === type && d.level === level).length;
                        return (
                          <div key={level} className="border-b border-slate-100 last:border-b-0 ml-4">
                            <div className="flex items-center justify-between px-4 py-2 bg-blue-50/40 cursor-pointer hover:bg-blue-50/70 transition select-none"
                              onClick={() => toggleFolder(folderKey)}>
                              <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                                <span className="text-slate-500 flex items-center">{isFolderOpen ? <IconChevronDown /> : <IconChevronRight />}</span>
                                <IconFolder />
                                {level}
                                <span className="font-normal text-slate-400 ml-1">({folderCount})</span>
                              </span>
                              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                <a href={`/api/projects/${projectId}/drawings/zip?optionType=${type}&level=${encodeURIComponent(level)}&label=${encodeURIComponent(`${sdLabels[type]} ${level}`)}`}
                                  download={`${sdLabels[type]} ${level}.zip`}
                                  className="p-1.5 text-slate-500 border border-slate-200 hover:bg-slate-50 rounded-lg transition cursor-pointer" title="Download all as ZIP">
                                  <IconDownload />
                                </a>
                                {canEdit && (
                                  <>
                                    <button onClick={() => setUploadSlot({ optionType: type, level, label: `${sdLabels[type]} ${level}` })}
                                      className="p-1.5 text-blue-600 border border-blue-200 hover:bg-blue-50 rounded-lg transition cursor-pointer" title="Upload to this folder">
                                      <IconUpload />
                                    </button>
                                    <button onClick={() => deleteFolder({ optionType: type, level, label: `${sdLabels[type]} ${level}` })}
                                      className="p-1.5 text-red-500 border border-red-200 hover:bg-red-50 rounded-lg transition cursor-pointer"
                                      title="Delete all files in this level">
                                      <IconTrash />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                            {isFolderOpen && (() => {
                              // Check for zones in this level
                              const zonesInLevel = [...new Set(
                                allDrawings
                                  .filter((d) => d.optionType === type && d.level === level && d.zone)
                                  .map((d) => d.zone as string)
                              )].sort();
                              const noZoneMap = groupForSlot(type, level, null); // files without zone
                              return (
                                <div>
                                  {/* Files without zone — directly under level */}
                                  {noZoneMap.size > 0 && (
                                    <div>
                                      <FileTableHeader />
                                      {[...noZoneMap.entries()].map(([name, subs]) =>
                                        <DrawingSlot key={name} drawingName={name} subs={subs} histKey={folderKey} />
                                      )}
                                    </div>
                                  )}
                                  {/* Zone sub-folders */}
                                  {zonesInLevel.map((zone) => {
                                    const zoneKey = `${type}:${level}:zone:${zone}`;
                                    const isZoneOpen = expandedFolders.has(zoneKey);
                                    const zoneMap = groupForSlot(type, level, zone);
                                    const zoneCount = allDrawings.filter((d) => d.optionType === type && d.level === level && d.zone === zone).length;
                                    return (
                                      <div key={zone} className="border-t border-slate-100 ml-4">
                                        <div
                                          className="flex items-center justify-between px-4 py-1.5 bg-indigo-50/40 cursor-pointer hover:bg-indigo-50/70 transition select-none"
                                          onClick={() => toggleFolder(zoneKey)}
                                        >
                                          <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                                            <span className="text-slate-500 flex items-center">{isZoneOpen ? <IconChevronDown /> : <IconChevronRight />}</span>
                                            <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>
                                            {zone}
                                            <span className="font-normal text-slate-400 ml-1">({zoneCount})</span>
                                          </span>
                                          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                            <a href={`/api/projects/${projectId}/drawings/zip?optionType=${type}&level=${encodeURIComponent(level)}&zone=${encodeURIComponent(zone)}&label=${encodeURIComponent(`${sdLabels[type]} ${level} ${zone}`)}`}
                                              download={`${sdLabels[type]} ${level} ${zone}.zip`}
                                              className="p-1.5 text-slate-500 border border-slate-200 hover:bg-slate-50 rounded-lg transition cursor-pointer" title="Download all as ZIP">
                                              <IconDownload />
                                            </a>
                                            {canEdit && (
                                              <>
                                                <button onClick={() => setUploadSlot({ optionType: type, level, label: `${sdLabels[type]} ${level} — ${zone}` })}
                                                  className="p-1.5 text-blue-600 border border-blue-200 hover:bg-blue-50 rounded-lg transition cursor-pointer" title="Upload to this zone">
                                                  <IconUpload />
                                                </button>
                                                <button onClick={() => deleteFolder({ optionType: type, level, zone, label: `${sdLabels[type]} ${level} — ${zone}` })}
                                                  className="p-1.5 text-red-500 border border-red-200 hover:bg-red-50 rounded-lg transition cursor-pointer"
                                                  title="Delete all files in this zone">
                                                  <IconTrash />
                                                </button>
                                              </>
                                            )}
                                          </div>
                                        </div>
                                        {isZoneOpen && (
                                          zoneMap.size === 0
                                            ? <p className="text-xs text-slate-400 px-4 py-3 text-center">No files</p>
                                            : <div>
                                                <FileTableHeader />
                                                {[...zoneMap.entries()].map(([name, subs]) =>
                                                  <DrawingSlot key={name} drawingName={name} subs={subs} histKey={zoneKey} />
                                                )}
                                              </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                  {noZoneMap.size === 0 && zonesInLevel.length === 0 && (
                                    <p className="text-sm text-slate-400 px-4 py-4 text-center">No files yet</p>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        );
                      })}</div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <div className="mb-4 flex items-center gap-3 flex-wrap">
        <div className="relative w-full max-w-xs">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" placeholder="Search drawings…" value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full border border-[#E2E8F0] rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-[#2563EB] transition" />
        </div>
        <span className="text-xs text-slate-400">Click any section or folder to expand</span>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
        </div>
      ) : (
        <div className="space-y-3">
          {renderFlatSection("Elevation", "elevation")}
          {renderMarkingPlanSection()}
          {renderFlatSection("Connection Detail", "connection_detail")}
          {renderShopDrawingParent()}
        </div>
      )}

      {uploadSlot && (
        <InternalUploadModal projectId={projectId} slot={uploadSlot}
          onClose={() => setUploadSlot(null)}
          onSuccess={() => { setUploadSlot(null); fetchAll(); }} />
      )}
      {renameSubmission && (
        <InternalRenameModal projectId={projectId} submission={renameSubmission}
          onClose={() => setRenameSubmission(null)}
          onSuccess={() => { setRenameSubmission(null); fetchAll(); }} />
      )}
      {diffModal && (
        <PDFDiffModal
          urlA={diffModal.urlA} urlB={diffModal.urlB}
          labelA={diffModal.labelA} labelB={diffModal.labelB}
          onClose={() => setDiffModal(null)} />
      )}
      {previewUrl && (
        <FilePreviewModal url={previewUrl} filename={previewName} onClose={() => setPreviewUrl(null)} />
      )}
      {exportDialog && (
        <ExportConfigModal
          optionType={exportDialog.optionType}
          title={exportDialog.title}
          sampleNames={[...new Set(allDrawings.filter((d) => d.optionType === exportDialog.optionType).map((d) => d.drawingName))].slice(0, 4)}
          onClose={() => setExportDialog(null)}
          onExport={(config) => { exportExcel(exportDialog.optionType, exportDialog.title, config); setExportDialog(null); }}
        />
      )}
    </div>
  );
}


// â”€â”€â”€ Submit Tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
interface ExportConfig {
  stripPrefix: string;
  stripSuffix: string;
}

interface SubmitItem {
  id: string;
  optionType: string;
  level: string;
  zone: string;
  revision: string;
  status: "IFA" | "IFC";
  files: { id: string; file: File; drawingName: string }[];
}

const SUBMIT_TYPES = [
  { value: "elevation", label: "Elevation", hasLevel: false, hasZone: false },
  { value: "marking_plan", label: "Marking Plan", hasLevel: true, hasZone: false },
  { value: "connection_detail", label: "Connection Detail", hasLevel: false, hasZone: false },
  { value: "panel", label: "Shop Drawing - Panel", hasLevel: true, hasZone: true },
  { value: "column", label: "Shop Drawing - Column", hasLevel: true, hasZone: true },
  { value: "beam", label: "Shop Drawing - Beam", hasLevel: true, hasZone: true },
];

interface SubmitFileMeta {
  drawingName: string;
  revision: string;
  status: string;
  filename: string;
  overwrite?: boolean;
}

interface SubmitHistoryRecord {
  id: number;
  packageName: string;
  status: "submitted" | "rejected";
  submittedAt: string;
  submittedBy: { id: number; name: string };
  requestedBy: { id: number; name: string } | null;
  filesJson: SubmitFileMeta[];
  submissionIds: number[];
  zipRelPath: string | null;
  rejectMessage?: string | null;
  rejectFilePath?: string | null;
  rejectFilename?: string | null;
}

interface TempSubmitRecord {
  id: number;
  packageName: string;
  requestedAt: string;
  requestedBy: { id: number; name: string; email: string };
  filesJson: (SubmitFileMeta & { optionType: string; level: string; originalFilename: string })[];
  tempFolderPath: string;
}

function SubmitTab({
  projectId,
  isAdmin,
  canEdit,
  onSuccess,
  onSwitchInternal: _onSwitchInternal,
}: {
  projectId: number;
  isAdmin: boolean;
  canEdit: boolean;
  onSuccess: () => void;
  onSwitchInternal: () => void;
}) {
  const mkItem = (): SubmitItem => ({ id: Math.random().toString(36).slice(2), optionType: "elevation", level: "", zone: "", revision: "", status: "IFA", files: [] });
  const [items, setItems] = useState<SubmitItem[]>([mkItem()]);
  const [submitting, setSubmitting] = useState(false);
  const [submitInfo, setSubmitInfo] = useState("");
  const [submitHistory, setSubmitHistory] = useState<SubmitHistoryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [waitList, setWaitList] = useState<TempSubmitRecord[]>([]);
  const [waitListLoading, setWaitListLoading] = useState(false);
  const [expandedPkg, setExpandedPkg] = useState<Set<string>>(new Set());
  const [showSubmitHistory, setShowSubmitHistory] = useState(true);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewBlobName, setPreviewBlobName] = useState("");
  const [viewRequestId, setViewRequestId] = useState<number | null>(null);
  const [previewTempUrl, setPreviewTempUrl]   = useState<string | null>(null);
  const [previewTempName, setPreviewTempName] = useState("");
  // Reject modal state
  const [rejectModalReqId, setRejectModalReqId] = useState<number | null>(null);
  const [rejectMsg, setRejectMsg] = useState("");
  const [rejectFile, setRejectFile] = useState<File | null>(null);
  const [rejectLoading, setRejectLoading] = useState(false);

  // Default package name: mm_dd_yy_Status Type [Level]
  const defaultPackageName = useMemo(() => {
    const first = items[0];
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const yy = String(now.getFullYear()).slice(-2);
    const typeLabel = SUBMIT_TYPES.find((t) => t.value === first.optionType)?.label ?? first.optionType;
    const levelPart = first.level.trim() ? ` ${first.level.trim()}` : "";
    return `${mm}${dd}${yy}_${first.status} ${typeLabel}${levelPart}`;
  }, [items]);

  // Load submit history from API
  const refreshHistory = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/submit-history`);
    if (res.ok) {
      const json = await res.json();
      const data: SubmitHistoryRecord[] = json.data ?? [];
      setSubmitHistory(data);
      setExpandedPkg(new Set());
    }
    setHistoryLoading(false);
  }, [projectId]);

  useEffect(() => { refreshHistory(); }, [refreshHistory]);

  // Load wait list (admin or editor)
  const fetchWaitList = useCallback(async () => {
    if (!isAdmin && !canEdit) return;
    setWaitListLoading(true);
    const res = await fetch(`/api/projects/${projectId}/temp-submit`);
    if (res.ok) {
      const json = await res.json();
      setWaitList(json.data ?? []);
    }
    setWaitListLoading(false);
  }, [isAdmin, canEdit, projectId]);

  useEffect(() => {
    fetchWaitList();
    const histInterval = setInterval(refreshHistory, 30000);
    const waitInterval = setInterval(fetchWaitList, 15000);
    return () => { clearInterval(histInterval); clearInterval(waitInterval); };
  }, [fetchWaitList, refreshHistory]);

  const updateItem = (id: string, upd: Partial<SubmitItem>) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...upd } : it)));

  const addFilesToItem = (itemId: string, fileList: FileList | null) => {
    if (!fileList) return;
    const newEntries = Array.from(fileList).map((f) => ({
      id: Math.random().toString(36).slice(2),
      file: f,
      drawingName: f.name.replace(/\.[^.]+$/, ""),
    }));
    setItems((prev) => prev.map((it) => it.id === itemId ? { ...it, files: [...it.files, ...newEntries] } : it));
  };

  const removeFileFromItem = (itemId: string, fileId: string) => {
    setItems((prev) => prev.map((it) => it.id === itemId ? { ...it, files: it.files.filter((f) => f.id !== fileId) } : it));
  };

  const updateFileInItem = (itemId: string, fileId: string, drawingName: string) => {
    setItems((prev) => prev.map((it) => it.id === itemId ? { ...it, files: it.files.map((f) => f.id === fileId ? { ...f, drawingName } : f) } : it));
  };

  const previewLocal = (file: File) => {
    if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    setPreviewBlobUrl(URL.createObjectURL(file));
    setPreviewBlobName(file.name);
  };

  const getBundleUrl = (ids: number[], name: string) =>
    `/api/projects/${projectId}/drawings/bundle?ids=${ids.join(",")}&name=${encodeURIComponent(name)}`;

  const pkgZipUrl = (zipRelPath: string) =>
    `/api/files/${projectId}/${zipRelPath.replace(`projects/${projectId}/`, "")}`;

  // Validate all items before submit
  const validateItems = (): boolean => {
    for (const it of items) {
      const typeConf = SUBMIT_TYPES.find((t) => t.value === it.optionType);
      if (typeConf?.hasLevel && !it.level.trim()) { toast(`Level is required for "${typeConf.label}"`, "error"); return false; }
      if (!it.revision.trim()) { toast("Fill in revision for all items", "error"); return false; }
      if (it.files.length === 0) { toast("Select at least one file for each row", "error"); return false; }
    }
    return true;
  };

  // Temporary Submit — stages files for admin review
  const tempSubmit = async () => {
    if (!validateItems()) return;
    setSubmitting(true);
    const pkgName = submitInfo.trim() || defaultPackageName;
    const fd = new FormData();
    fd.append("packageName", pkgName);
    let fileIndex = 0;
    for (const it of items) {
      for (const fe of it.files) {
        fd.append(`file_${fileIndex}`, fe.file);
        fd.append(`drawingName_${fileIndex}`, (fe.drawingName.trim()) || fe.file.name.replace(/\.[^.]+$/, ""));
        fd.append(`optionType_${fileIndex}`, it.optionType);
        fd.append(`revision_${fileIndex}`, it.revision.trim().toUpperCase());
        fd.append(`status_${fileIndex}`, it.status);
        if (it.level.trim()) fd.append(`level_${fileIndex}`, it.level.trim());
        if (it.zone.trim()) fd.append(`zone_${fileIndex}`, it.zone.trim());
        fileIndex++;
      }
    }
    fd.append("fileCount", String(fileIndex));
    const res = await fetch(`/api/projects/${projectId}/temp-submit`, { method: "POST", body: fd });
    setSubmitting(false);
    if (res.ok) {
      toast("Files queued for review! An admin will submit them.", "success");
      setItems([mkItem()]);
      setSubmitInfo("");
      fetchWaitList();
    } else {
      const json = await res.json();
      toast(json.message ?? "Failed to queue submission", "error");
    }
  };

  // Direct Admin Submit
  const submitAll = async () => {
    if (!validateItems()) return;
    setSubmitting(true);
    let okCount = 0, fail = 0;
    const pkgFiles: SubmitFileMeta[] = [];
    const submissionIds: number[] = [];
    for (const it of items) {
      for (const fe of it.files) {
        const drawName = (fe.drawingName.trim()) || fe.file.name.replace(/\.[^.]+$/, "");
        const revision = it.revision.trim().toUpperCase();

        const buildFd = (overwrite: boolean) => {
          const fd = new FormData();
          fd.append("drawingName", drawName);
          fd.append("optionType", it.optionType);
          fd.append("revision", revision);
          if (it.level.trim()) fd.append("level", it.level.trim());
          if (it.zone.trim()) fd.append("zone", it.zone.trim());
          fd.append("status", it.status);
          fd.append("file", fe.file);
          if (overwrite) fd.append("overwrite", "true");
          return fd;
        };

        let res = await fetch(`/api/projects/${projectId}/drawings/submit`, { method: "POST", body: buildFd(false) });

        if (res.status === 409) {
          const confirmed = window.confirm(
            `"${drawName}" revision ${revision} already exists.\n\nOverwrite? (Only the most recent backup will be kept)`
          );
          if (!confirmed) { fail++; continue; }
          res = await fetch(`/api/projects/${projectId}/drawings/submit`, { method: "POST", body: buildFd(true) });
        }

        if (res.ok) {
          okCount++;
          const json = await res.json();
          if (json.data?.id) submissionIds.push(json.data.id as number);
          pkgFiles.push({ drawingName: drawName, revision, status: it.status, filename: fe.file.name, overwrite: res.status !== 201 });
        } else {
          fail++;
        }
      }
    }
    if (okCount > 0) {
      const pkgName = submitInfo.trim() || defaultPackageName;
      await fetch(`/api/projects/${projectId}/submit-history`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageName: pkgName, filesJson: pkgFiles, submissionIds }),
      });
      await refreshHistory();
      setSubmitInfo("");
      setItems([mkItem()]);
      toast(`${okCount} file(s) submitted! Check Submit History below.`, "success");
      onSuccess();
      setShowSubmitHistory(true);
    }
    setSubmitting(false);
    if (fail > 0) toast(`${fail} upload(s) failed`, "error");
  };

  // Admin: approve a queued temp submission
  const approveRequest = async (reqId: number) => {
    if (!confirm("Submit this request to Internal?")) return;
    const fd = new FormData();
    fd.append("action", "approve");
    const res = await fetch(`/api/projects/${projectId}/temp-submit/${reqId}`, { method: "PATCH", body: fd });
    if (res.ok) {
      toast("Request submitted successfully!", "success");
      fetchWaitList();
      refreshHistory();
      onSuccess();
    } else {
      const json = await res.json();
      toast(json.message ?? "Operation failed", "error");
    }
  };

  // Admin: confirm reject after modal input
  const confirmReject = async () => {
    if (!rejectModalReqId) return;
    setRejectLoading(true);
    const fd = new FormData();
    fd.append("action", "reject");
    if (rejectMsg.trim()) fd.append("rejectMessage", rejectMsg.trim());
    if (rejectFile) fd.append("rejectFile", rejectFile);
    const res = await fetch(`/api/projects/${projectId}/temp-submit/${rejectModalReqId}`, { method: "PATCH", body: fd });
    setRejectLoading(false);
    if (res.ok) {
      toast("Request rejected (Re-work)", "error");
      setRejectModalReqId(null);
      setRejectMsg("");
      setRejectFile(null);
      fetchWaitList();
      refreshHistory();
    } else {
      const json = await res.json();
      toast(json.message ?? "Operation failed", "error");
    }
  };

  const cancelRequest = async (reqId: number) => {
    if (!confirm("Cancel this queued request?")) return;
    const res = await fetch(`/api/projects/${projectId}/temp-submit/${reqId}`, { method: "DELETE" });
    if (res.ok) { toast("Request cancelled", "success"); fetchWaitList(); }
    else toast("Failed to cancel", "error");
  };

  return (
    <div className={`flex gap-6 items-start`}>
      {/* Left: Form + History */}
      <div className="flex-1 min-w-0">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-lg font-semibold text-slate-800">Submit Drawings</h2>
        <button onClick={() => setItems((prev) => [...prev, mkItem()])}
          className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium border border-blue-200 hover:border-blue-400 px-3 py-1.5 rounded-lg transition cursor-pointer"
          title="Add Row">
          <IconPlus /><span>Add Row</span>
        </button>
      </div>
      <div className="space-y-3">
        {items.map((it) => {
          const typeConf = SUBMIT_TYPES.find((t) => t.value === it.optionType);
          return (
            <div key={it.id} className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="flex flex-wrap gap-3 items-end">
                {/* Type */}
                <div className="flex-1 min-w-[160px]">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Type <span className="text-red-500">*</span></label>
                  <select value={it.optionType} onChange={(e) => updateItem(it.id, { optionType: e.target.value, level: "" })}
                    className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
                    {SUBMIT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                {/* Level — free text, shown only when type requires it */}
                {typeConf?.hasLevel && (
                  <div className="flex-1 min-w-[110px]">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Level <span className="text-red-500">*</span></label>
                    <input type="text" value={it.level} onChange={(e) => updateItem(it.id, { level: e.target.value })}
                      placeholder="e.g. L1, L2..."
                      className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                )}
                {/* Zone/Pour — shown only for panel, column, beam */}
                {typeConf?.hasZone && (
                  <div className="flex-1 min-w-[110px]">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Zone / Pour</label>
                    <input type="text" value={it.zone} onChange={(e) => updateItem(it.id, { zone: e.target.value })}
                      placeholder="e.g. Z1, Pour 2..."
                      className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                )}
                {/* Revision */}
                <div className="flex-1 min-w-[90px] max-w-[110px]">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Revision <span className="text-red-500">*</span></label>
                  <input type="text" value={it.revision} onChange={(e) => updateItem(it.id, { revision: e.target.value })}
                    maxLength={10} placeholder="A, B, 01..."
                    className="w-full border border-slate-300 rounded-lg px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                {/* Status */}
                <div className="flex-1 min-w-[100px] max-w-[120px]">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                  <div className="flex gap-1">
                    {(["IFA", "IFC"] as const).map((s) => (
                      <button key={s} type="button" onClick={() => updateItem(it.id, { status: s })}
                        className={`flex-1 py-2 text-xs font-medium rounded-lg border transition ${it.status === s ? (s === "IFA" ? "bg-yellow-500 border-yellow-500 text-white" : "bg-green-500 border-green-500 text-white") : "bg-white border-slate-300 text-slate-600"}`}>
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Remove row */}
                <button onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))} disabled={items.length === 1}
                  className="px-2 py-2 text-red-400 hover:text-red-600 disabled:opacity-30 text-sm rounded-lg hover:bg-red-50 transition mb-0.5" title="Remove row">
                  &times;
                </button>
              </div>
              {/* File list + add button */}
              <div className="mt-3">
                {it.files.length > 0 && (
                  <div className="border border-slate-200 rounded-lg overflow-hidden mb-2">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-100">
                          <th className="text-left px-3 py-1.5 font-medium text-slate-500">Filename</th>
                          <th className="text-left px-3 py-1.5 font-medium text-slate-500">Drawing Name <span className="font-normal text-slate-400">(editable)</span></th>
                          <th className="px-3 py-1.5 w-16"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {it.files.map((fe) => (
                          <tr key={fe.id} className="border-t border-slate-100 hover:bg-slate-50">
                            <td className="px-3 py-1.5 text-slate-500 max-w-[160px] truncate" title={fe.file.name}>{fe.file.name}</td>
                            <td className="px-3 py-1.5">
                              <input type="text" value={fe.drawingName}
                                onChange={(e) => updateFileInItem(it.id, fe.id, e.target.value)}
                                className="w-full border border-transparent hover:border-slate-300 focus:border-blue-400 rounded px-1 py-0.5 text-xs focus:outline-none bg-transparent" />
                            </td>
                            <td className="px-3 py-1.5">
                              <div className="flex items-center gap-0.5 justify-end">
                                {fe.file.type === "application/pdf" && (
                                  <button type="button" onClick={() => previewLocal(fe.file)}
                                    className="p-1 text-blue-500 hover:bg-blue-50 rounded" title="Preview"><IconEye /></button>
                                )}
                                <button type="button" onClick={() => removeFileFromItem(it.id, fe.id)}
                                  className="p-1 text-red-400 hover:bg-red-50 rounded" title="Remove"><IconTrash /></button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs text-blue-600 border border-blue-200 hover:bg-blue-50 px-2.5 py-1.5 rounded-lg transition">
                  <span className="font-bold text-base leading-none">+</span>
                  <span>{it.files.length > 0 ? "Add more files" : "Choose files..."}</span>
                  <input type="file" accept=".pdf,.dwg,.dxf" multiple className="hidden"
                    onChange={(e) => addFilesToItem(it.id, e.target.files)} />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      {/* Submit Info / Package Name */}
      <div className="mt-4 bg-white border border-slate-200 rounded-xl p-4">
        <label className="block text-sm font-medium text-slate-700 mb-1">Submit Info / Package Name</label>
        <input type="text" value={submitInfo} onChange={(e) => setSubmitInfo(e.target.value)}
          placeholder={defaultPackageName}
          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        <p className="mt-1 text-xs text-slate-400">Leave empty to use: <span className="font-mono">{defaultPackageName}</span></p>
      </div>

      {/* Action buttons */}
      <div className="mt-4 flex flex-wrap justify-end gap-3">
        <button onClick={tempSubmit} disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-semibold text-sm rounded-xl transition cursor-pointer">
          <IconUpload />
          {submitting ? "Processing..." : `Queue Submit (${items.reduce((s, it) => s + it.files.length, 0)} file(s))`}
        </button>
        {isAdmin && (
          <button onClick={submitAll} disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm rounded-xl transition cursor-pointer">
            <IconSend />
            {submitting ? "Submitting..." : `Submit All (${items.reduce((s, it) => s + it.files.length, 0) || 0} file(s))`}
          </button>
        )}
      </div>

      {/* Submit History */}
      <div className="mt-8">
        <div
          className="flex items-center justify-between mb-3 cursor-pointer group"
          onClick={() => setShowSubmitHistory((v) => !v)}
        >
          <h3 className="text-base font-semibold text-slate-700 flex items-center gap-2 select-none">
            Submit History
            {submitHistory.length > 0 && (
              <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full font-normal">
                {submitHistory.length} package{submitHistory.length !== 1 ? "s" : ""}
              </span>
            )}
          </h3>
          <button
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600 border border-slate-200 hover:bg-slate-50 px-2.5 py-1 rounded-lg transition select-none cursor-pointer"
            title={showSubmitHistory ? "Collapse" : "Expand"}
          >
            {showSubmitHistory ? <><IconChevronUp /><span>Collapse</span></> : <><IconChevronDown /><span>Expand</span></>}
          </button>
        </div>
        {showSubmitHistory && (
        historyLoading ? (
          <div className="py-8 text-center text-slate-400 text-sm">Loading history...</div>
        ) : submitHistory.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8 bg-slate-50 rounded-xl border border-slate-100">No submissions yet</p>
        ) : (
          <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
            {submitHistory.map((entry) => {
              const isExpanded = expandedPkg.has(String(entry.id));
              const downloadUrl = entry.zipRelPath
                ? pkgZipUrl(entry.zipRelPath)
                : (entry.submissionIds as number[]).length > 0
                  ? getBundleUrl(entry.submissionIds as number[], entry.packageName)
                  : null;
              return (
                <div key={entry.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-slate-800 text-sm truncate">{entry.packageName}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${entry.status === "submitted" ? "bg-green-100 text-green-700" : "bg-orange-100 text-orange-700"}`}>
                          {entry.status === "submitted" ? "Submit successful" : "Re-work"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {new Date(entry.submittedAt).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                        {entry.requestedBy && entry.status === "rejected"
                          ? <> {" \u00b7 "} Requested by <span className="font-medium text-slate-600">{entry.requestedBy.name}</span></>
                          : <> {" \u00b7 "} by <span className="font-medium text-slate-600">{entry.submittedBy.name}</span></>}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      <button onClick={() => setExpandedPkg((prev) => { const n = new Set(prev); n.has(String(entry.id)) ? n.delete(String(entry.id)) : n.add(String(entry.id)); return n; })}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 border border-slate-200 hover:bg-slate-50 px-2 py-1 rounded-lg transition cursor-pointer"
                        title={isExpanded ? "Hide details" : "Show details"}>
                        {isExpanded ? <><IconChevronUp /><span>Hide</span></> : <><IconChevronDown /><span>Details</span></>}
                      </button>
                      {downloadUrl && (
                        <a href={downloadUrl} download={entry.packageName + ".zip"}
                          className="text-xs text-blue-600 border border-blue-200 hover:bg-blue-50 px-2.5 py-1 rounded-lg transition flex items-center gap-1">
                          <IconDownload /><span>Download ZIP</span>
                        </a>
                      )}
                    </div>
                  </div>
                  {isExpanded && (
                    <div className="border-t border-slate-100">
                      {entry.status === "rejected" && (entry.rejectMessage || entry.rejectFilePath) && (
                        <div className="px-4 py-3 bg-orange-50 border-b border-orange-100 flex flex-wrap items-start gap-4">
                          {entry.rejectMessage && (
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium text-orange-700 mb-0.5">Reject note:</p>
                              <p className="text-xs text-orange-600 whitespace-pre-wrap">{entry.rejectMessage}</p>
                            </div>
                          )}
                          {entry.rejectFilePath && entry.rejectFilename && (
                            <a href={`/api/files/${projectId}/${entry.rejectFilePath.replace(`projects/${projectId}/`, "")}`}
                              download={entry.rejectFilename}
                              className="text-xs text-blue-600 border border-blue-200 hover:bg-blue-50 px-2.5 py-1 rounded-lg transition flex items-center gap-1 shrink-0">
                              <IconDownload /><span>{entry.rejectFilename}</span>
                            </a>
                          )}
                        </div>
                      )}
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-100">
                            <th className="text-left px-4 py-2 text-slate-500 font-medium">Drawing Name</th>
                            <th className="text-left px-4 py-2 text-slate-500 font-medium">File</th>
                            <th className="px-4 py-2 text-slate-500 font-medium">Rev</th>
                            <th className="px-4 py-2 text-slate-500 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(entry.filesJson as SubmitFileMeta[]).map((f, i) => (
                            <tr key={i} className="border-b border-slate-50 last:border-b-0 hover:bg-slate-50">
                              <td className="px-4 py-2 text-slate-700 font-medium max-w-[180px] truncate">{f.drawingName}</td>
                              <td className="px-4 py-2 text-slate-500 max-w-[160px] truncate">{f.filename}</td>
                              <td className="px-4 py-2 text-center font-mono text-slate-600">{f.revision}</td>
                              <td className="px-4 py-2 text-center">
                                <span className={`px-1.5 py-0.5 rounded font-medium ${STATUS_COLORS_SHARED[f.status] ?? "bg-slate-100 text-slate-600"}`}>{f.status}</span>
                                {f.overwrite && <span className="ml-1 px-1 py-0.5 rounded bg-orange-100 text-orange-600">overwrite</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
        )}
      </div>
      </div>{/* end left column */}

      {/* Right: Wait Submit List (admin or editor) */}
      {(isAdmin || canEdit) && (
        <div className="w-80 shrink-0">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden sticky top-6">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
              <h3 className="font-semibold text-slate-700 text-sm flex items-center gap-2">
                Wait Submit List
                {waitList.length > 0 && (
                  <span className="text-xs bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full font-medium">{waitList.length}</span>
                )}
              </h3>
              <button onClick={fetchWaitList} title="Refresh"
                className="text-xs text-slate-400 hover:text-slate-600 transition px-2 py-1 rounded hover:bg-slate-100">
                &#x21BB;
              </button>
            </div>
            {waitListLoading ? (
              <div className="py-8 text-center text-slate-400 text-xs">Loading...</div>
            ) : waitList.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">No pending requests</div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
                {waitList.map((req) => (
                  <div key={req.id} className="px-4 py-3 hover:bg-slate-50 transition cursor-pointer"
                    onClick={() => setViewRequestId(req.id)}>
                    <p className="font-medium text-slate-800 text-xs truncate" title={req.packageName}>{req.packageName}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {req.requestedBy.name}
                      {" \u00b7 "}
                      {new Date(req.requestedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {(req.filesJson as SubmitFileMeta[]).length} file(s) &mdash; <span className="text-blue-500">click to review</span>
                    </p>
                    <div className="flex gap-2 mt-2">
                      {isAdmin && (<>
                        <button onClick={(e) => { e.stopPropagation(); approveRequest(req.id); }}
                          className="flex-1 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium py-1.5 rounded-lg transition">
                          Submit
                        </button>
                        <button onClick={(e) => { e.stopPropagation(); setRejectModalReqId(req.id); setRejectMsg(""); setRejectFile(null); }}
                          className="flex-1 text-xs bg-white border border-red-300 text-red-600 hover:bg-red-50 font-medium py-1.5 rounded-lg transition">
                          Reject
                        </button>
                      </>)}
                      <button onClick={(e) => { e.stopPropagation(); cancelRequest(req.id); }}
                        className="text-xs text-slate-400 hover:text-slate-600 border border-slate-200 hover:bg-slate-50 px-2 py-1.5 rounded-lg transition" title="Cancel">
                        &#x2715;
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModalReqId !== null && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          onClick={() => { if (!rejectLoading) { setRejectModalReqId(null); setRejectMsg(""); setRejectFile(null); } }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-semibold text-slate-800">Reject Request</h2>
              <button onClick={() => { setRejectModalReqId(null); setRejectMsg(""); setRejectFile(null); }}
                className="text-slate-400 hover:text-slate-700 text-xl leading-none">&times;</button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Message to editor <span className="text-slate-400 font-normal">(optional)</span></label>
                <textarea value={rejectMsg} onChange={(e) => setRejectMsg(e.target.value)} rows={3}
                  placeholder="Explain what needs to be corrected..."
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 resize-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Attach file <span className="text-slate-400 font-normal">(optional)</span></label>
                {rejectFile ? (
                  <div className="flex items-center gap-2 text-sm text-slate-600 border border-slate-200 rounded-lg px-3 py-2">
                    <span className="flex-1 truncate">{rejectFile.name}</span>
                    <button onClick={() => setRejectFile(null)} className="text-red-400 hover:text-red-600 shrink-0">&times;</button>
                  </div>
                ) : (
                  <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-blue-600 border border-blue-200 hover:bg-blue-50 px-3 py-2 rounded-lg transition">
                    <span>Choose file...</span>
                    <input type="file" accept=".pdf,.dwg,.dxf,.doc,.docx,.xlsx" className="hidden"
                      onChange={(e) => setRejectFile(e.target.files?.[0] ?? null)} />
                  </label>
                )}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-3 bg-slate-50 rounded-b-2xl">
              <button onClick={() => { setRejectModalReqId(null); setRejectMsg(""); setRejectFile(null); }}
                disabled={rejectLoading}
                className="px-4 py-2 text-sm text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-100 transition disabled:opacity-50">
                Cancel
              </button>
              <button onClick={confirmReject} disabled={rejectLoading}
                className="px-5 py-2 text-sm font-semibold text-white bg-red-500 hover:bg-red-600 rounded-lg transition disabled:opacity-50">
                {rejectLoading ? "Rejecting..." : "Confirm Reject"}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewBlobUrl && (
        <FilePreviewModal url={previewBlobUrl} filename={previewBlobName}
          onClose={() => { URL.revokeObjectURL(previewBlobUrl!); setPreviewBlobUrl(null); }} />
      )}

      {previewTempUrl && (
        <FilePreviewModal url={previewTempUrl} filename={previewTempName}
          onClose={() => setPreviewTempUrl(null)} />
      )}

      {/* Wait Submit — review request modal */}
      {viewRequestId !== null && (() => {
        const req = waitList.find((r) => r.id === viewRequestId);
        if (!req) return null;
        const files = req.filesJson as (SubmitFileMeta & { optionType: string; level: string; originalFilename: string })[];
        return (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
            onClick={() => setViewRequestId(null)}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}>
              {/* Header */}
              <div className="flex items-start justify-between px-6 py-4 border-b border-slate-200">
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-slate-800 truncate">{req.packageName}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Requested by <span className="font-medium text-slate-700">{req.requestedBy.name}</span>
                    {" \u00b7 "}
                    {new Date(req.requestedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
                <button onClick={() => setViewRequestId(null)}
                  className="text-slate-400 hover:text-slate-700 text-xl leading-none ml-4 shrink-0">&times;</button>
              </div>
              {/* File table */}
              <div className="overflow-y-auto flex-1">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide sticky top-0">
                    <tr>
                      <th className="px-4 py-2.5 text-left">#</th>
                      <th className="px-4 py-2.5 text-left">Drawing Name</th>
                      <th className="px-4 py-2.5 text-left">Type</th>
                      <th className="px-4 py-2.5 text-left">Level</th>
                      <th className="px-4 py-2.5 text-center">Rev</th>
                      <th className="px-4 py-2.5 text-center">Status</th>
                      <th className="px-4 py-2.5 text-left">File</th>
                      <th className="px-4 py-2.5 text-center">Preview</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {files.map((f, i) => (
                      <tr key={i} className="hover:bg-slate-50 transition">
                        <td className="px-4 py-2.5 text-slate-400 text-xs">{i + 1}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-800 max-w-[160px] truncate" title={f.drawingName}>{f.drawingName}</td>
                        <td className="px-4 py-2.5 text-slate-500 text-xs">{OPTION_LABELS_SHARED[f.optionType] ?? f.optionType}</td>
                        <td className="px-4 py-2.5 text-slate-500 text-xs">{f.level || "-"}</td>
                        <td className="px-4 py-2.5 text-center font-mono font-semibold text-slate-700">{f.revision}</td>
                        <td className="px-4 py-2.5 text-center">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS_SHARED[f.status] ?? "bg-slate-100 text-slate-600"}`}>
                            {f.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-400 text-xs truncate max-w-[120px]" title={f.originalFilename ?? f.filename}>{f.originalFilename ?? f.filename}</td>
                        <td className="px-4 py-2.5 text-center">
                          <button
                            onClick={() => {
                              setPreviewTempName(f.originalFilename ?? f.filename ?? `file-${i}`);
                              setPreviewTempUrl(`/api/projects/${projectId}/temp-submit/${req.id}/file/${i}`);
                            }}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition" title="Preview"
                          >
                            <IconEye />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Action footer */}
              <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between bg-slate-50 rounded-b-2xl">
                <p className="text-xs text-slate-500">{files.length} file(s) in this package</p>
                <div className="flex gap-3">
                  <button onClick={() => { setViewRequestId(null); cancelRequest(req.id); }}
                    className="text-xs border border-slate-300 text-slate-600 hover:bg-slate-100 font-medium px-4 py-2 rounded-lg transition">
                    Cancel Request
                  </button>
                  {isAdmin && (<>
                    <button onClick={() => { setViewRequestId(null); setRejectModalReqId(req.id); setRejectMsg(""); setRejectFile(null); }}
                      className="text-xs border border-red-300 text-red-600 hover:bg-red-50 font-medium px-4 py-2 rounded-lg transition">
                      Reject (Re-work)
                    </button>
                    <button onClick={() => { setViewRequestId(null); approveRequest(req.id); }}
                      className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2 rounded-lg transition">
                      Submit to Internal
                    </button>
                  </>)}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
// ─── Dashboard Tab ────────────────────────────────────────────────────────────

// Smart sort order for level names: Basement (deepest first) → GF → Level 1, 2, 3...
function smartLevelOrder(name: string): number {
  const n = name.toLowerCase().trim();
  // Basement levels: B2, B3 → deepest (highest number) first
  const bMatch = n.match(/^b(\d+)/);
  if (bMatch) return -(parseInt(bMatch[1]));
  if (n === "basement" || n === "b") return -0.5;
  // Ground floor
  if (n === "gf" || n.includes("ground")) return 0;
  // Level / L numbers
  const numMatch = n.match(/(\d+)/);
  return numMatch ? parseInt(numMatch[1]) : 999;
}

// SVG Donut chart component
function DonutChart({
  title,
  total,
  ifc,
  ifa,
}: {
  title: string;
  total: number;
  ifc: number;
  ifa: number;
}) {
  const r = 45;
  const circumference = 2 * Math.PI * r;
  const onProgress = Math.max(0, total - ifc - ifa);

  const seg = (val: number) => (total > 0 ? (val / total) * circumference : 0);
  const ifcLen = seg(ifc);
  const ifaLen = seg(ifa);
  const opLen  = seg(onProgress);

  const pct = total > 0 ? Math.round((ifc / total) * 100) : 0;

  return (
    <div className="bg-white border border-blue-200 rounded-2xl shadow-sm overflow-hidden flex flex-col items-center">
      <div className="h-1.5 w-full bg-gradient-to-r from-blue-500 to-blue-400" />
      <div className="p-5 flex flex-col items-center w-full">
      <h3 className="text-sm font-semibold text-slate-600 uppercase tracking-wide mb-4">{title}</h3>
      <div className="relative w-28 h-28">
        <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
          {/* Background ring */}
          <circle cx="50" cy="50" r={r} fill="none" stroke="#f1f5f9" strokeWidth="10" />
          {total === 0 ? (
            <circle cx="50" cy="50" r={r} fill="none" stroke="#f1f5f9" strokeWidth="10"
              strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset="0" />
          ) : (
            <>
              {/* IFC — green */}
              <circle cx="50" cy="50" r={r} fill="none" stroke="#22c55e" strokeWidth="10"
                strokeDasharray={`${ifcLen} ${circumference}`} strokeDashoffset="0"
                strokeLinecap="butt" />
              {/* IFA — red */}
              <circle cx="50" cy="50" r={r} fill="none" stroke="#ef4444" strokeWidth="10"
                strokeDasharray={`${ifaLen} ${circumference}`} strokeDashoffset={`${-ifcLen}`}
                strokeLinecap="butt" />
              {/* On-progress — yellow */}
              <circle cx="50" cy="50" r={r} fill="none" stroke="#eab308" strokeWidth="10"
                strokeDasharray={`${opLen} ${circumference}`} strokeDashoffset={`${-(ifcLen + ifaLen)}`}
                strokeLinecap="butt" />
            </>
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-black text-slate-800">{pct}%</span>
          <span className="text-[10px] text-slate-400">IFC</span>
        </div>
      </div>
      <div className="flex gap-3 mt-4 text-xs">
        <div className="flex items-center gap-1">
          <div className="w-2.5 h-2.5 rounded-full bg-green-500" />
          <span className="text-slate-600">IFC <strong>{ifc}</strong></span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
          <span className="text-slate-600">IFA <strong>{ifa}</strong></span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-2.5 h-2.5 rounded-full bg-yellow-400" />
          <span className="text-slate-600">Pending <strong>{onProgress}</strong></span>
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-400">Total: {total}</p>
      </div>{/* end p-5 */}
    </div>
  );
}

// ─── Bar Chart component ──────────────────────────────────────────
function BarChart({
  title,
  bars,
  barMax,
}: {
  title: string;
  bars: { label: string; ifc: number; ifa: number; pending: number }[];
  barMax: number;
}) {
  const maxVal = barMax > 0 ? barMax : 1;
  // Y-axis ticks: 5 evenly spaced from 0 to maxVal
  const rawTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * maxVal));
  const ticks = rawTicks.filter((v, i, arr) => arr.indexOf(v) === i);

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-2">
      <h4 className="text-xs font-semibold text-slate-600 uppercase tracking-wide shrink-0">{title}</h4>
      {/* Y-axis + chart + x-labels row */}
      <div className="flex gap-2 flex-1 min-h-0 items-stretch">
        {/* Y-axis labels — stretches to match chart height */}
        <div className="flex flex-col-reverse justify-between shrink-0 w-8 text-right pr-1 pb-6">
          {ticks.map((t) => (
            <span key={t} className="text-[10px] text-slate-400 leading-none">{t}</span>
          ))}
        </div>
        {/* Chart area + X labels */}
        <div className="flex-1 min-w-0 flex flex-col min-h-0">
          {/* Bars + gridlines — expands to fill space */}
          <div className="flex-1 relative min-h-[120px]">
            {/* Horizontal gridlines at % positions */}
            {ticks.map((t) => (
              <div
                key={t}
                className="absolute left-0 right-0 border-t border-slate-100"
                style={{ bottom: `${(t / maxVal) * 100}%` }}
              />
            ))}
            {/* X baseline */}
            <div className="absolute left-0 right-0 bottom-0 border-t border-slate-300" />
            {/* Bars */}
            <div className="absolute inset-0 flex items-end justify-around gap-1 px-1">
              {bars.map((b) => {
                const ifcPct = maxVal > 0 ? (b.ifc / maxVal) * 100 : 0;
                const ifaPct = maxVal > 0 ? (b.ifa / maxVal) * 100 : 0;
                const pendPct = maxVal > 0 ? (b.pending / maxVal) * 100 : 0;
                const total = b.ifc + b.ifa + b.pending;
                return (
                  <div key={b.label} className="flex-1 h-full relative" style={{ maxWidth: 56 }}>
                    {/* IFC at bottom */}
                    {ifcPct > 0 && (
                      <div
                        className="absolute bottom-0 left-0 right-0 bg-green-500 flex items-center justify-center overflow-visible"
                        style={{ height: `${ifcPct}%` }}
                        title={`IFC: ${b.ifc}`}
                      >
                        {ifcPct >= 14
                          ? <span className="text-[9px] font-bold text-white leading-none">{b.ifc}</span>
                          : <span className="absolute -top-3.5 left-0 right-0 text-center text-[9px] font-bold text-green-700 leading-none">{b.ifc}</span>
                        }
                      </div>
                    )}
                    {/* IFA above IFC */}
                    {ifaPct > 0 && (
                      <div
                        className="absolute left-0 right-0 bg-red-500 flex items-center justify-center overflow-visible"
                        style={{ bottom: `${ifcPct}%`, height: `${ifaPct}%` }}
                        title={`IFA: ${b.ifa}`}
                      >
                        {ifaPct >= 14
                          ? <span className="text-[9px] font-bold text-white leading-none">{b.ifa}</span>
                          : <span className="absolute -top-3.5 left-0 right-0 text-center text-[9px] font-bold text-red-700 leading-none">{b.ifa}</span>
                        }
                      </div>
                    )}
                    {/* Pending at top */}
                    {pendPct > 0 && (
                      <div
                        className="absolute left-0 right-0 bg-yellow-400 flex items-center justify-center overflow-visible"
                        style={{ bottom: `${ifcPct + ifaPct}%`, height: `${pendPct}%` }}
                        title={`Pending: ${b.pending}`}
                      >
                        {pendPct >= 14
                          ? <span className="text-[9px] font-bold text-slate-700 leading-none">{b.pending}</span>
                          : <span className="absolute -top-3.5 left-0 right-0 text-center text-[9px] font-bold text-yellow-700 leading-none">{b.pending}</span>
                        }
                      </div>
                    )}
                    {/* Total above bar */}
                    {total > 0 && (
                      <div
                        className="absolute left-0 right-0 text-center text-[9px] font-semibold text-slate-500 leading-none pointer-events-none"
                        style={{ bottom: `${ifcPct + ifaPct + pendPct}%`, transform: "translateY(-3px)" }}
                      >
                        {total}
                      </div>
                    )}
                    {total === 0 && (
                      <div className="absolute bottom-0 left-0 right-0 bg-slate-100 rounded-t" style={{ height: 3 }} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          {/* X-axis labels */}
          <div className="flex items-center justify-around gap-1 px-1 shrink-0" style={{ height: 24 }}>
            {bars.map((b) => (
              <span key={b.label} className="flex-1 text-center text-[10px] text-slate-600 font-medium truncate" style={{ maxWidth: 56 }}>
                {b.label}
              </span>
            ))}
          </div>
        </div>
      </div>
      {/* Legend */}
      <div className="flex gap-4 text-xs shrink-0 justify-center">
        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-sm bg-green-500" /><span className="text-slate-600">IFC</span></div>
        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-sm bg-red-500" /><span className="text-slate-600">IFA</span></div>
        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-sm bg-yellow-400" /><span className="text-slate-600">Pending</span></div>
      </div>
    </div>
  );
}

function DashboardTab({
  project,
  drawings,
  stats,
}: {
  project: Project;
  drawings: Submission[];
  stats: Stats | null;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [previewUrl, setPreviewUrl]   = useState<string | null>(null);
  const [previewName, setPreviewName] = useState("");
  const [chartMode, setChartMode]     = useState<"both" | "panel" | "column">("both");
  const [submitPackages, setSubmitPackages] = useState<{ packageName: string; submittedAt: string; status: string }[]>([]);

  // Fetch submit packages for timeline
  useEffect(() => {
    fetch(`/api/projects/${project.id}/submit-history`)
      .then((r) => r.ok ? r.json() : null)
      .then((j) => { if (j?.data) setSubmitPackages(j.data); })
      .catch(() => {});
  }, [project.id]);

  // Build monthly timeline data
  const timelineData = useMemo(() => {
    if (submitPackages.length === 0) return [];
    const byMonth = new Map<string, number>();
    for (const pkg of submitPackages) {
      const d = new Date(pkg.submittedAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      byMonth.set(key, (byMonth.get(key) ?? 0) + 1);
    }
    const entries = [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b));
    const maxCount = Math.max(1, ...entries.map(([, v]) => v));
    return entries.map(([key, count]) => {
      const [year, month] = key.split("-");
      const label = new Date(Number(year), Number(month) - 1).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
      return { key, label, count, pct: Math.round((count / maxCount) * 100) };
    });
  }, [submitPackages]);

  const panelData  = stats?.byType?.panel  ?? { total: 0, ifc: 0, ifa: 0, submitted: 0 };
  const columnData = stats?.byType?.column ?? { total: 0, ifc: 0, ifa: 0, submitted: 0 };
  const levelStats = stats?.levelStats ?? [];

  const sortedLevels = useMemo(
    () => [...project.levels].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)),
    [project.levels]
  );

  // Level window navigator: show max 5 levels at a time, arrows to slide
  const allChartLevels = useMemo(() => levelStats.map((l) => l.level), [levelStats]);
  const [levelWindowStart, setLevelWindowStart] = useState(0);
  useEffect(() => {
    setLevelWindowStart((prev) => Math.min(prev, Math.max(0, allChartLevels.length - 5)));
  }, [allChartLevels.length]);
  const selectedLevels = useMemo(
    () => allChartLevels.slice(levelWindowStart, levelWindowStart + 5),
    [allChartLevels, levelWindowStart]
  );

  const visibleLevelStats = useMemo(
    () => [...levelStats]
      .filter((l) => selectedLevels.includes(l.level))
      .sort((a, b) => smartLevelOrder(a.level) - smartLevelOrder(b.level)),
    [levelStats, selectedLevels]
  );

  // Determine barMax across visible levels for both panel and column
  const barMax = Math.max(1, ...visibleLevelStats.map((l) =>
    Math.max(l.panelCount, l.columnCount)
  ));

  const panelBars = visibleLevelStats.map((l) => ({
    label: l.level,
    ifc: l.ifcPanel,
    ifa: l.ifaPanel,
    pending: Math.max(0, l.panelCount - l.ifcPanel - l.ifaPanel),
  }));
  const columnBars = visibleLevelStats.map((l) => ({
    label: l.level,
    ifc: l.ifcColumn,
    ifa: l.ifaColumn,
    pending: Math.max(0, l.columnCount - l.ifcColumn - l.ifaColumn),
  }));

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    return drawings.filter(
      (d) =>
        d.drawingName.toLowerCase().includes(q) ||
        (OPTION_LABELS_SHARED[d.optionType] ?? d.optionType).toLowerCase().includes(q) ||
        (d.level ?? "").toLowerCase().includes(q) ||
        d.revision.toLowerCase().includes(q) ||
        d.status.toLowerCase().includes(q)
    );
  }, [searchQuery, drawings]);

  // Returns IFA/IFC counts for markingplan sub-types per level
  const getMarkingPlanStats = (levelName: string, subfolder: "mp" | "dowel" | "bracing" | "halfen"): { ifa: number; ifc: number } => {
    const matching = drawings.filter((d) => {
      if (d.optionType !== "marking_plan" || d.level !== levelName) return false;
      const lower = d.drawingName.toLowerCase();
      if (subfolder === "dowel") return lower.includes("dowel");
      if (subfolder === "bracing") return lower.includes("bracing");
      if (subfolder === "halfen") return lower.includes("halfen");
      return !lower.includes("dowel") && !lower.includes("bracing") && !lower.includes("halfen");
    });
    return {
      ifa: matching.filter((d) => d.status === "IFA").length,
      ifc: matching.filter((d) => d.status === "IFC").length,
    };
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Search Drawings (at top) */}
      <div className="bg-white border border-blue-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="h-1.5 bg-blue-500" />
        <div className="p-3">
        <div className="flex gap-3 mb-2">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, type, level, revision, status…"
              className="w-full border border-[#E2E8F0] rounded-xl pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100 transition"
            />
          </div>
          {searchQuery && (
            <button onClick={() => setSearchQuery("")} className="text-sm text-slate-400 hover:text-slate-600 px-3 py-2 border border-slate-200 rounded-xl transition">Clear</button>
          )}
        </div>
        {searchQuery.trim() ? (
          searchResults.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-3">No drawings found for &ldquo;{searchQuery}&rdquo;</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500 bg-slate-50 border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Drawing Name</th>
                    <th className="px-4 py-2.5 text-left">Type</th>
                    <th className="px-4 py-2.5 text-left">Level</th>
                    <th className="px-4 py-2.5 text-center">Rev</th>
                    <th className="px-4 py-2.5 text-center">Status</th>
                    <th className="px-4 py-2.5 text-left">Date</th>
                    <th className="px-4 py-2.5 text-left">By</th>
                    <th className="px-4 py-2.5 text-center">Preview</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {searchResults.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50 transition">
                      <td className="px-4 py-2.5 font-medium text-slate-800">{d.drawingName}</td>
                      <td className="px-4 py-2.5 text-slate-500 text-xs">{OPTION_LABELS_SHARED[d.optionType] ?? d.optionType}</td>
                      <td className="px-4 py-2.5 text-slate-500 text-xs">{d.level ?? "—"}</td>
                      <td className="px-4 py-2.5 text-center font-mono font-semibold text-slate-700">{d.revision}</td>
                      <td className="px-4 py-2.5 text-center">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS_SHARED[d.status] ?? "bg-slate-100 text-slate-600"}`}>{d.status}</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 text-xs whitespace-nowrap">
                        {new Date(d.submittedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 text-xs">{d.submitter.name}</td>
                      <td className="px-4 py-2.5 text-center">
                        <button
                          onClick={() => { setPreviewUrl(fileUrl(d.projectId, d.filePath)); setPreviewName(d.originalFilename ?? d.filePath.split("/").pop() ?? d.drawingName); }}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition" title="Preview"
                        >
                          <IconEye />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs text-slate-400 mt-2 px-1">{searchResults.length} drawing{searchResults.length !== 1 ? "s" : ""} found</p>
            </div>
          )
        ) : (
          <p className="text-sm text-slate-400 text-center py-1.5">Type to search for drawings in this project</p>
        )}
        </div>{/* end p-5 */}
      </div>

      {/* Row 2: Donuts + Bar Chart */}
      <div className="grid grid-cols-3 gap-5 items-stretch">
        {/* Left: Donuts */}
        <div className="col-span-1 flex flex-col gap-4">
          <DonutChart title="Panel Drawings" total={panelData.total} ifc={panelData.ifc} ifa={panelData.ifa} />
          <DonutChart title="Column Drawings" total={columnData.total} ifc={columnData.ifc} ifa={columnData.ifa} />
        </div>

        {/* Right: Bar Chart(s) */}
        <div className="col-span-2 bg-white border border-blue-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
          <div className="h-1.5 bg-gradient-to-r from-blue-600 to-blue-400" />
          <div className="p-5 flex flex-col flex-1 min-h-0 gap-4">
          <div className="flex items-center justify-between flex-wrap gap-2 shrink-0">
            <h3 className="text-sm font-semibold text-slate-600 uppercase tracking-wide">Drawing Status by Level</h3>
            {/* Toggle */}
            <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
              {(["panel", "column", "both"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setChartMode(m)}
                  className={`px-3 py-1.5 font-medium transition ${chartMode === m ? "bg-blue-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}
                >
                  {m === "both" ? "Both" : m === "panel" ? "Panel" : "Column"}
                </button>
              ))}
            </div>
          </div>

          {/* Level window navigator (shown if > 5 levels) */}
          {allChartLevels.length > 5 && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setLevelWindowStart((p) => Math.max(0, p - 1))}
                disabled={levelWindowStart === 0}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition font-bold text-base leading-none"
                title="Previous levels"
              >‹</button>
              <div className="flex gap-1.5">
                {selectedLevels.map((lv) => (
                  <span key={lv} className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 border border-blue-200 font-medium whitespace-nowrap">
                    {lv}
                  </span>
                ))}
              </div>
              <button
                onClick={() => setLevelWindowStart((p) => Math.min(p + 1, allChartLevels.length - 5))}
                disabled={levelWindowStart + 5 >= allChartLevels.length}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition font-bold text-base leading-none"
                title="Next levels"
              >›</button>
              <span className="text-xs text-slate-400 ml-1 whitespace-nowrap">
                {levelWindowStart + 1}–{Math.min(levelWindowStart + 5, allChartLevels.length)} / {allChartLevels.length}
              </span>
            </div>
          )}

          {levelStats.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-8">
              <p className="text-sm text-slate-400">No level data yet</p>
            </div>
          ) : (
            <div className={`flex flex-1 min-h-0 ${chartMode === "both" ? "gap-6" : "justify-center"}`}>
              {(chartMode === "panel" || chartMode === "both") && (
                <div className={`flex flex-col ${chartMode === "both" ? "flex-1 min-w-0" : "w-full max-w-sm"}`}>
                  <BarChart title="Panel" bars={panelBars} barMax={barMax} />
                </div>
              )}
              {(chartMode === "column" || chartMode === "both") && (
                <div className={`flex flex-col ${chartMode === "both" ? "flex-1 min-w-0" : "w-full max-w-sm"}`}>
                  <BarChart title="Column" bars={columnBars} barMax={barMax} />
                </div>
              )}
            </div>
          )}
          </div>{/* end p-5 */}
        </div>
      </div>

      {/* Row 3: Submit Package Timeline */}
      {timelineData.length > 0 && (
        <div className="bg-white border border-blue-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-orange-500 to-amber-400" />
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-600 uppercase tracking-wide">Submit Packages — Monthly</h3>
            <span className="text-xs text-slate-400">{submitPackages.length} package{submitPackages.length !== 1 ? "s" : ""} total</span>
          </div>
          <div className="px-5 py-4 space-y-2">
            {timelineData.map(({ key, label, count, pct }) => (
              <div key={key} className="flex items-center gap-3">
                <span className="text-xs text-slate-500 w-14 shrink-0 text-right font-mono">{label}</span>
                <div className="flex-1 bg-slate-100 rounded-full h-5 relative overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-orange-400 to-amber-400 transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-xs font-semibold text-slate-600 w-6 shrink-0">{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Row 4: Detailed Stats Table */}
      {sortedLevels.length > 0 && (
        <div className="bg-white border border-blue-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-blue-600 to-indigo-400" />
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50">
            <h3 className="text-sm font-semibold text-slate-600 uppercase tracking-wide">Drawing Statistics by Level</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="px-4 py-2.5 text-left text-slate-600 font-semibold border-b border-slate-200" rowSpan={2}>Level</th>
                  <th className="px-3 py-2 text-center text-slate-600 font-semibold border-l border-slate-200" colSpan={3}>Panel</th>
                  <th className="px-3 py-2 text-center text-slate-600 font-semibold border-l border-slate-200" colSpan={3}>Column</th>
                  <th className="px-3 py-2 text-center text-slate-600 font-semibold border-l border-slate-200 whitespace-nowrap" colSpan={2}>Dowel Plan</th>
                  <th className="px-3 py-2 text-center text-slate-600 font-semibold border-l border-slate-200 whitespace-nowrap" colSpan={2}>Bracing Plan</th>
                  <th className="px-3 py-2 text-center text-slate-600 font-semibold border-l border-slate-200 whitespace-nowrap" colSpan={2}>Halfen</th>
                  <th className="px-3 py-2 text-center text-slate-600 font-semibold border-l border-slate-200 whitespace-nowrap" colSpan={2}>Marking Plan</th>
                </tr>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="px-3 py-1.5 text-center text-slate-500 font-medium border-l border-slate-200">Total</th>
                  <th className="px-3 py-1.5 text-center text-red-500 font-medium">IFA</th>
                  <th className="px-3 py-1.5 text-center text-green-600 font-medium">IFC</th>
                  <th className="px-3 py-1.5 text-center text-slate-500 font-medium border-l border-slate-200">Total</th>
                  <th className="px-3 py-1.5 text-center text-red-500 font-medium">IFA</th>
                  <th className="px-3 py-1.5 text-center text-green-600 font-medium">IFC</th>
                  {/* Dowel IFA/IFC */}
                  <th className="px-3 py-1.5 text-center text-red-500 font-medium border-l border-slate-200">IFA</th>
                  <th className="px-3 py-1.5 text-center text-green-600 font-medium">IFC</th>
                  {/* Bracing IFA/IFC */}
                  <th className="px-3 py-1.5 text-center text-red-500 font-medium border-l border-slate-200">IFA</th>
                  <th className="px-3 py-1.5 text-center text-green-600 font-medium">IFC</th>
                  {/* Halfen IFA/IFC */}
                  <th className="px-3 py-1.5 text-center text-red-500 font-medium border-l border-slate-200">IFA</th>
                  <th className="px-3 py-1.5 text-center text-green-600 font-medium">IFC</th>
                  {/* MP IFA/IFC */}
                  <th className="px-3 py-1.5 text-center text-red-500 font-medium border-l border-slate-200">IFA</th>
                  <th className="px-3 py-1.5 text-center text-green-600 font-medium">IFC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sortedLevels.map((level) => {
                  const ls = levelStats.find((l) => l.level === level.name);
                  const dowelStats   = getMarkingPlanStats(level.name, "dowel");
                  const bracingStats = getMarkingPlanStats(level.name, "bracing");
                  const halfenStats  = getMarkingPlanStats(level.name, "halfen");
                  const mpStats      = getMarkingPlanStats(level.name, "mp");
                  const cell = (val: number, color = "text-slate-700") =>
                    val > 0 ? <span className={`font-semibold ${color}`}>{val}</span> : <span className="text-slate-300 select-none">&ndash;</span>;
                  return (
                    <tr key={level.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-semibold text-slate-700 whitespace-nowrap">{level.name}</td>
                      <td className="px-3 py-2 text-center text-slate-600 border-l border-slate-200">{level.panelCount > 0 ? level.panelCount : <span className="text-slate-300 select-none">&ndash;</span>}</td>
                      <td className="px-3 py-2 text-center">{cell(ls?.ifaPanel ?? 0, "text-red-500")}</td>
                      <td className="px-3 py-2 text-center">{cell(ls?.ifcPanel ?? 0, "text-green-600")}</td>
                      <td className="px-3 py-2 text-center text-slate-600 border-l border-slate-200">{level.columnCount > 0 ? level.columnCount : <span className="text-slate-300 select-none">&ndash;</span>}</td>
                      <td className="px-3 py-2 text-center">{cell(ls?.ifaColumn ?? 0, "text-red-500")}</td>
                      <td className="px-3 py-2 text-center">{cell(ls?.ifcColumn ?? 0, "text-green-600")}</td>
                      {/* Dowel */}
                      <td className="px-3 py-2 text-center border-l border-slate-200">{cell(dowelStats.ifa, "text-red-500")}</td>
                      <td className="px-3 py-2 text-center">{cell(dowelStats.ifc, "text-green-600")}</td>
                      {/* Bracing */}
                      <td className="px-3 py-2 text-center border-l border-slate-200">{cell(bracingStats.ifa, "text-red-500")}</td>
                      <td className="px-3 py-2 text-center">{cell(bracingStats.ifc, "text-green-600")}</td>
                      {/* Halfen */}
                      <td className="px-3 py-2 text-center border-l border-slate-200">{cell(halfenStats.ifa, "text-red-500")}</td>
                      <td className="px-3 py-2 text-center">{cell(halfenStats.ifc, "text-green-600")}</td>
                      {/* Marking Plan */}
                      <td className="px-3 py-2 text-center border-l border-slate-200">{cell(mpStats.ifa, "text-red-500")}</td>
                      <td className="px-3 py-2 text-center">{cell(mpStats.ifc, "text-green-600")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {drawings.length === 0 && (
        <div className="text-center py-16 text-slate-400">
          <p className="text-5xl mb-3">📋</p>
          <p className="text-base font-medium">No drawings submitted yet</p>
          <p className="text-sm mt-1">Submit drawings from the Submit tab to see the dashboard.</p>
        </div>
      )}

      {/* Preview modal */}
      {previewUrl && (
        <FilePreviewModal url={previewUrl} filename={previewName} onClose={() => setPreviewUrl(null)} />
      )}
    </div>
  );
}


// â”€â”€â”€ Members Tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function MembersTab({
  projectId,
  members,
  onRefresh,
}: {
  projectId: number;
  members: Member[];
  onRefresh: () => void;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "editor" | "viewer">("editor");

  const avatarColor = (name: string) => {
    const colors = ["bg-blue-500", "bg-purple-500", "bg-green-500", "bg-amber-500", "bg-red-500", "bg-indigo-500", "bg-pink-500", "bg-teal-500"];
    let hash = 0;
    for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) & 0xffff;
    return colors[hash % colors.length];
  };
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  const addMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setAdding(true);
    try {
      const searchRes = await fetch(`/api/users/search?email=${encodeURIComponent(email)}`);
      const searchJson = await searchRes.json();
      if (!searchRes.ok) throw new Error("User not found");

      const userId = searchJson.data.id;
      const res = await fetch(`/api/projects/${projectId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? "Failed to add member");

      toast("Member added!", "success");
      setEmail("");
      onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setAdding(false);
    }
  };

  const changeRole = async (userId: number, newRole: string) => {
    const res = await fetch(`/api/projects/${projectId}/members/${userId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: newRole }),
    });
    if (res.ok) { toast("Role updated", "success"); onRefresh(); }
    else { const j = await res.json(); toast(j.message ?? "Failed", "error"); }
  };

  const removeMember = async (userId: number) => {
    if (!confirm("Remove this member?")) return;
    const res = await fetch(`/api/projects/${projectId}/members/${userId}`, { method: "DELETE" });
    if (res.ok) { toast("Member removed", "success"); onRefresh(); }
    else { const j = await res.json(); toast(j.message ?? "Failed", "error"); }
  };

  const ROLE_COLORS: Record<string, string> = {
    admin: "bg-purple-100 text-purple-700",
    editor: "bg-blue-100 text-blue-700",
    viewer: "bg-slate-100 text-slate-600",
  };

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-800 mb-3">Project Members</h2>
        <div className="space-y-2">
          {members.map((m) => (
            <div key={m.userId} className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-4 py-3">
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold text-white ${avatarColor(m.user.name)}`}>
                  {m.user.name[0].toUpperCase()}
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-800 flex items-center gap-2">
                    {m.user.name}
                    <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${ROLE_COLORS[m.role] ?? ""}`}>
                      {m.role}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">{m.user.email}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={m.role}
                  onChange={(e) => changeRole(m.user.id, e.target.value)}
                  className="text-xs border border-slate-300 rounded-lg px-2 py-1 bg-white"
                >
                  <option value="admin">Admin</option>
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  onClick={() => removeMember(m.user.id)}
                  className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                  title="Remove member"
                >
                  <IconUserMinus />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="font-medium text-slate-700 mb-3">Add Member</h3>
        {error && <p className="text-red-500 text-sm mb-3">{error}</p>}
        <form onSubmit={addMember} className="flex gap-2">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="User email"
            className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "admin" | "editor" | "viewer")}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            <option value="admin">Admin</option>
            <option value="editor">Editor</option>
            <option value="viewer">Viewer</option>
          </select>
          <button
            type="submit"
            disabled={adding}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg transition"
          >
            {adding ? "Adding..." : <span className="inline-flex items-center gap-1.5"><IconPlus /><span>Add</span></span>}
          </button>
        </form>
      </div>
    </div>
  );
}

// â”€â”€â”€ Project Info Tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// ─── Project Info Tab ────────────────────────────────────────────────
function ProjectInfoTab({
  project,
  stats,
  levels,
  drawings,
  projectId,
  isAdmin,
  onRefresh,
}: {
  project: Project;
  stats: Stats | null;
  levels: ProjectLevel[];
  drawings: Submission[];
  projectId: number;
  isAdmin: boolean;
  onRefresh: () => void;
}) {
  interface Requirement {
    id: number;
    name: string;
    filePath: string;
    originalFilename: string;
    uploadedAt: string;
    uploader: { id: number; name: string };
  }

  const [localLevels, setLocalLevels] = useState<ProjectLevel[]>(levels);
  const [editId, setEditId]           = useState<number | null>(null);
  const [editName, setEditName]       = useState("");
  const [editPanels, setEditPanels]   = useState(0);
  const [editColumns, setEditColumns] = useState(0);
  const [editOrder, setEditOrder]     = useState(0);
  const [editPourZone, setEditPourZone] = useState("");
  const [saving, setSaving]           = useState(false);
  const [deleting, setDeleting]       = useState<number | null>(null);
  const [addName, setAddName]         = useState("");
  const [addPanels, setAddPanels]     = useState(0);
  const [addColumns, setAddColumns]   = useState(0);
  const [addOrder, setAddOrder]       = useState(0);
  const [addPourZone, setAddPourZone] = useState("");
  const [adding, setAdding]           = useState(false);

  // Project number
  const [projNumber, setProjNumber]   = useState(project.projectNumber ?? "");
  const [savingNum, setSavingNum]     = useState(false);

  // Requirements
  const [requirements, setRequirements]     = useState<Requirement[]>([]);
  const [loadingReqs, setLoadingReqs]       = useState(true);
  const [uploadingReq, setUploadingReq]     = useState(false);
  const [deletingReq, setDeletingReq]       = useState<number | null>(null);
  const reqFileRef                          = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl]         = useState<string | null>(null);
  const [previewName, setPreviewName]       = useState("");

  useEffect(() => { setLocalLevels(levels); }, [levels]);
  useEffect(() => { setProjNumber(project.projectNumber ?? ""); }, [project.projectNumber]);

  useEffect(() => {
    fetch(`/api/projects/${projectId}/requirements`)
      .then((r) => r.json())
      .then((j) => { if (j.data) setRequirements(j.data); })
      .finally(() => setLoadingReqs(false));
  }, [projectId]);

  const totalPanels  = localLevels.reduce((s, l) => s + l.panelCount,  0);
  const totalColumns = localLevels.reduce((s, l) => s + l.columnCount, 0);

  const startEdit = (l: ProjectLevel) => {
    setEditId(l.id);
    setEditName(l.name);
    setEditPanels(l.panelCount);
    setEditColumns(l.columnCount);
    setEditOrder(l.order);
    setEditPourZone(l.pourZone ?? "");
  };

  const cancelEdit = () => setEditId(null);

  const saveProjectNumber = async () => {
    setSavingNum(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: project.name, description: project.description, projectNumber: projNumber }),
      });
      if (!res.ok) { const j = await res.json(); toast(j.error ?? "Save failed", "error"); return; }
      onRefresh();
      toast("Project number saved", "success");
    } finally { setSavingNum(false); }
  };

  const uploadRequirements = async (files: FileList) => {
    if (files.length === 0) return;
    setUploadingReq(true);
    try {
      const fd = new FormData();
      for (const f of Array.from(files)) fd.append("file", f);
      const res = await fetch(`/api/projects/${projectId}/requirements`, { method: "POST", body: fd });
      const j = await res.json();
      if (!res.ok) { toast(j.error ?? "Upload failed", "error"); return; }
      setRequirements((prev) => [...j.data, ...prev]);
      toast(`${files.length} file(s) uploaded`, "success");
    } finally { setUploadingReq(false); if (reqFileRef.current) reqFileRef.current.value = ""; }
  };

  const deleteRequirement = async (reqId: number) => {
    if (!confirm("Delete this requirement file?")) return;
    setDeletingReq(reqId);
    try {
      const res = await fetch(`/api/projects/${projectId}/requirements/${reqId}`, { method: "DELETE" });
      if (!res.ok) { toast("Delete failed", "error"); return; }
      setRequirements((prev) => prev.filter((r) => r.id !== reqId));
      toast("File deleted", "success");
    } finally { setDeletingReq(null); }
  };

  const saveEdit = async () => {
    if (!editName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/levels/${editId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim(), panelCount: editPanels, columnCount: editColumns, order: editOrder, pourZone: editPourZone.trim() || null }),
      });
      if (!res.ok) { const j = await res.json(); toast(j.error ?? "Save failed", "error"); return; }
      const j = await res.json();
      setLocalLevels((ls) => ls.map((l) => l.id === editId ? j.data : l));
      setEditId(null);
      onRefresh();
      toast("Level updated", "success");
    } finally { setSaving(false); }
  };

  const deleteLevel = async (id: number) => {
    if (!confirm("Delete this level? All associated slot data will be affected.")) return;
    setDeleting(id);
    try {
      const res = await fetch(`/api/projects/${projectId}/levels/${id}`, { method: "DELETE" });
      if (!res.ok) { toast("Delete failed", "error"); return; }
      setLocalLevels((ls) => ls.filter((l) => l.id !== id));
      onRefresh();
      toast("Level deleted", "success");
    } finally { setDeleting(null); }
  };

  const addLevel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addName.trim()) return;
    setAdding(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/levels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: addName.trim(), panelCount: addPanels, columnCount: addColumns, order: addOrder, pourZone: addPourZone.trim() || null }),
      });
      if (!res.ok) { const j = await res.json(); toast(j.error ?? "Add failed", "error"); return; }
      const j = await res.json();
      setLocalLevels((ls) => [...ls, j.data].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)));
      setAddName(""); setAddPanels(0); setAddColumns(0); setAddOrder(0); setAddPourZone("");
      onRefresh();
      toast("Level added", "success");
    } finally { setAdding(false); }
  };

  if (!stats) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
      </div>
    );
  }

  const sorted = [...localLevels].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

  return (
    <div className="space-y-5 max-w-3xl">
      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 text-center">
          <p className="text-2xl font-black text-slate-800">{localLevels.length}</p>
          <p className="text-xs text-slate-500 mt-0.5">Levels</p>
        </div>
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-center">
          <p className="text-2xl font-black text-yellow-700">{totalPanels}</p>
          <p className="text-xs text-yellow-600 mt-0.5">Panel Drawings</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-center">
          <p className="text-2xl font-black text-blue-700">{totalColumns}</p>
          <p className="text-xs text-blue-600 mt-0.5">Column Drawings</p>
        </div>
      </div>

      {/* Level table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-semibold text-slate-700 text-sm">Project Scale — Levels</h3>
          <span className="text-xs text-slate-400">{totalPanels + totalColumns} total drawings</span>
        </div>
        {sorted.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-400 text-center">No levels defined yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wide border-b border-slate-200">
              <tr>
                <th className="px-4 py-2 text-left">Level</th>
                <th className="px-4 py-2 text-center">Panel Count</th>
                <th className="px-4 py-2 text-center">Column Count</th>
                <th className="px-4 py-2 text-left">Pour / Zone</th>
                {isAdmin && <th className="px-4 py-2" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sorted.map((l) =>
                editId === l.id ? (
                  <tr key={l.id} className="bg-blue-50">
                    <td className="px-3 py-2">
                      <input
                        className="w-full border border-blue-300 rounded px-2 py-1 text-sm"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number" min={0}
                        className="w-20 border border-blue-300 rounded px-2 py-1 text-sm text-center mx-auto block"
                        value={editPanels}
                        onChange={(e) => setEditPanels(Number(e.target.value))}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number" min={0}
                        className="w-20 border border-blue-300 rounded px-2 py-1 text-sm text-center mx-auto block"
                        value={editColumns}
                        onChange={(e) => setEditColumns(Number(e.target.value))}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        className="w-full border border-blue-300 rounded px-2 py-1 text-sm"
                        placeholder="e.g. P1, Zone A"
                        value={editPourZone}
                        onChange={(e) => setEditPourZone(e.target.value)}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-1 justify-end">
                        <button
                          onClick={saveEdit}
                          disabled={saving}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition disabled:opacity-50" title="Save"
                        >
                          {saving ? "…" : <IconCheck />}
                        </button>
                        <button
                          onClick={cancelEdit}
                          className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg transition" title="Cancel"
                        >
                          <IconX />
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr key={l.id} className="hover:bg-slate-50 transition">
                    <td className="px-4 py-2.5 font-medium text-slate-700">{l.name}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold bg-yellow-100 text-yellow-700">{l.panelCount}</span>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">{l.columnCount}</span>
                    </td>
                    <td className="px-4 py-2.5 text-sm text-slate-600">
                      {l.pourZone ? (
                        <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">{l.pourZone}</span>
                      ) : (
                        <span className="text-slate-300 text-xs">—</span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-2">
                        <div className="flex gap-1 justify-end">
                          <button
                            onClick={() => startEdit(l)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition" title="Edit"
                          >
                            <IconPencil />
                          </button>
                          <button
                            onClick={() => deleteLevel(l.id)}
                            disabled={deleting === l.id}
                            className="p-1.5 text-red-400 hover:bg-red-50 hover:text-red-600 rounded-lg transition disabled:opacity-50" title="Delete"
                          >
                            {deleting === l.id ? "…" : <IconTrash />}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                )
              )}
            </tbody>
          </table>
        )}

        {isAdmin && (
          <form onSubmit={addLevel} className="px-4 py-3 bg-slate-50 border-t border-slate-200">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Add Level</p>
            <div className="flex flex-wrap gap-2 items-end">
              <div>
                <label className="text-xs text-slate-500">Name</label>
                <input
                  className="block border border-slate-300 rounded px-2 py-1 text-sm w-28"
                  placeholder="e.g. L1"
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Panels</label>
                <input
                  type="number" min={0}
                  className="block border border-slate-300 rounded px-2 py-1 text-sm w-16 text-center"
                  value={addPanels}
                  onChange={(e) => setAddPanels(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Columns</label>
                <input
                  type="number" min={0}
                  className="block border border-slate-300 rounded px-2 py-1 text-sm w-16 text-center"
                  value={addColumns}
                  onChange={(e) => setAddColumns(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Pour / Zone</label>
                <input
                  className="block border border-slate-300 rounded px-2 py-1 text-sm w-28"
                  placeholder="e.g. P1"
                  value={addPourZone}
                  onChange={(e) => setAddPourZone(e.target.value)}
                />
              </div>
              <button
                type="submit"
                disabled={adding || !addName.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {adding ? "Adding…" : <><IconPlus /><span>Add Level</span></>}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Project Number */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <h3 className="font-semibold text-slate-700 text-sm mb-3">Project Number</h3>
        {isAdmin ? (
          <div className="flex gap-2 items-center">
            <input
              type="text"
              value={projNumber}
              onChange={(e) => setProjNumber(e.target.value)}
              placeholder="e.g. PRJ-2024-001"
              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
            <button
              onClick={saveProjectNumber}
              disabled={savingNum}
              className="p-2 text-blue-600 hover:bg-blue-50 border border-blue-200 rounded-lg transition disabled:opacity-60" title="Save project number"
            >
              {savingNum ? "…" : <IconCheck />}
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-700 font-mono">{project.projectNumber || <span className="text-slate-400 italic">Not set</span>}</p>
        )}
      </div>

      {/* Requirements */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-semibold text-slate-700 text-sm">Requirements</h3>
          {isAdmin && (
            <label className="cursor-pointer text-xs font-medium bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 transition">
              {uploadingReq ? "Uploading…" : "Add Files"}
              <input
                ref={reqFileRef}
                type="file"
                multiple
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.dwg,.dxf"
                className="hidden"
                onChange={(e) => { if (e.target.files) uploadRequirements(e.target.files); }}
              />
            </label>
          )}
        </div>

        {loadingReqs ? (
          <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600" /></div>
        ) : requirements.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-400 text-center">No requirement files uploaded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {requirements.map((r) => {
              const ext = r.originalFilename.split(".").pop()?.toLowerCase() ?? "";
              const isImg = ["png", "jpg", "jpeg", "gif", "bmp", "webp"].includes(ext);
              const isPdf = ext === "pdf";
              return (
                <div key={r.id} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition">
                  <span className="text-xl">
                    {isImg ? "🖼️" : isPdf ? "📄" : "📎"}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{r.name}</p>
                    <p className="text-xs text-slate-400 truncate">{r.originalFilename} · {r.uploader.name} · {new Date(r.uploadedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {(isImg || isPdf) && (
                      <button
                        onClick={() => { setPreviewUrl(fileUrl(projectId, r.filePath)); setPreviewName(r.originalFilename); }}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition" title="Preview"
                      >
                        <IconEye />
                      </button>
                    )}
                    <a
                      href={fileUrl(projectId, r.filePath)}
                      download={r.originalFilename}
                      className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg transition inline-flex" title="Download"
                    >
                      <IconDownload />
                    </a>
                    {isAdmin && (
                      <button
                        onClick={() => deleteRequirement(r.id)}
                        disabled={deletingReq === r.id}
                        className="p-1.5 text-red-400 hover:bg-red-50 hover:text-red-600 rounded-lg transition disabled:opacity-50" title="Delete"
                      >
                        {deletingReq === r.id ? "…" : <IconTrash />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {previewUrl && (
        <FilePreviewModal url={previewUrl} filename={previewName} onClose={() => setPreviewUrl(null)} />
      )}
    </div>
  );
}


function PDFCompareTab({ projectId }: { projectId: number }) {
  const [drawings, setDrawings] = useState<Submission[]>([]);
  const [fileA, setFileA] = useState("");
  const [fileB, setFileB] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [sensitivity, setSensitivity] = useState(30);
  const [diffCount, setDiffCount] = useState(0);

  useEffect(() => {
    fetch(`/api/projects/${projectId}/drawings?all=true`)
      .then((r) => r.json())
      .then((j) => { if (j.data) setDrawings(j.data); });
  }, [projectId]);

  // Group PDF drawings by drawingName, sorted newest-first per group
  const pdfByName = (() => {
    const map = new Map<string, Submission[]>();
    for (const d of drawings) {
      if (!d.filePath.toLowerCase().endsWith(".pdf")) continue;
      if (!map.has(d.drawingName)) map.set(d.drawingName, []);
      map.get(d.drawingName)!.push(d);
    }
    for (const arr of map.values())
      arr.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
    return map;
  })();

  // Pairs where both latest and a backup exist (â‰¥2 revisions of same drawing)
  const autoPairs = [...pdfByName.entries()].filter(([, arr]) => arr.length >= 2);

  const fileOptions = drawings
    .filter((d) => d.filePath.toLowerCase().endsWith(".pdf"))
    .map((d) => ({
      label: `${d.drawingName} Rev${d.revision} (${d.status})`,
      value: fileUrl(d.projectId, d.filePath),
    }));

  const compare = useCallback(async () => {
    if (!fileA || !fileB) return;
    setStatus("loading");
    try {
      const pdfjsLib = await import("pdfjs-dist");
      pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

      const [docA, docB] = await Promise.all([
        pdfjsLib.getDocument({ url: fileA, withCredentials: true }).promise,
        pdfjsLib.getDocument({ url: fileB, withCredentials: true }).promise,
      ]);

      setTotalPages(Math.min(docA.numPages, docB.numPages));
      const pageA = await docA.getPage(page);
      const pageB = await docB.getPage(page);
      const viewport = pageA.getViewport({ scale: 1.5 });
      const W = viewport.width;
      const H = viewport.height;

      const renderToCanvas = async (pdfPage: Awaited<ReturnType<typeof docA.getPage>>) => {
        const cvs = document.createElement("canvas");
        cvs.width = W;
        cvs.height = H;
        const ctx = cvs.getContext("2d")!;
        await pdfPage.render({ canvasContext: ctx as unknown as CanvasRenderingContext2D, canvas: cvs, viewport } as Parameters<typeof pdfPage.render>[0]).promise;
        return ctx.getImageData(0, 0, W, H);
      };

      const [dataA, dataB] = await Promise.all([renderToCanvas(pageA), renderToCanvas(pageB)]);
      const canvas = canvasRef.current!;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d")!;

      const offscreen = document.createElement("canvas");
      offscreen.width = W;
      offscreen.height = H;
      const offCtx = offscreen.getContext("2d")!;
      offCtx.putImageData(dataA, 0, 0);
      ctx.globalAlpha = 0.6;
      ctx.drawImage(offscreen, 0, 0);
      ctx.globalAlpha = 1;

      const diffData = ctx.createImageData(W, H);
      let diffs = 0;
      for (let i = 0; i < dataA.data.length; i += 4) {
        const dr = Math.abs(dataA.data[i] - dataB.data[i]);
        const dg = Math.abs(dataA.data[i + 1] - dataB.data[i + 1]);
        const db = Math.abs(dataA.data[i + 2] - dataB.data[i + 2]);
        if (dr + dg + db > sensitivity) {
          diffData.data[i] = 255;
          diffData.data[i + 1] = 50;
          diffData.data[i + 2] = 50;
          diffData.data[i + 3] = 200;
          diffs++;
        }
      }
      const diffCanvas = document.createElement("canvas");
      diffCanvas.width = W;
      diffCanvas.height = H;
      diffCanvas.getContext("2d")!.putImageData(diffData, 0, 0);
      ctx.drawImage(diffCanvas, 0, 0);

      setDiffCount(diffs);
      setStatus("done");
    } catch (e) {
      console.error(e);
      setStatus("error");
    }
  }, [fileA, fileB, page, sensitivity]);

  return (
    <div>
      <h2 className="text-lg font-semibold text-slate-800 mb-4">PDF Comparison</h2>
      {fileOptions.length === 0 && (
        <p className="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 mb-4">
          {drawings.length === 0
            ? "No drawings submitted yet. Use the Submit tab to upload PDF drawings first."
            : "No PDF drawings found. Submit PDF files to use the compare feature."}
        </p>
      )}

      {/* Auto-pairs: drawings that have latest + backup */}
      {autoPairs.length > 0 && (
        <div className="mb-5">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
            Quick Compare — Latest vs. Previous Revision
          </p>
          <div className="flex flex-wrap gap-2">
            {autoPairs.map(([name, subs]) => {
              const latest = subs[0];
              const prev = subs[1];
              const urlLatest = fileUrl(latest.projectId, latest.filePath);
              const urlPrev = fileUrl(prev.projectId, prev.filePath);
              const isActive = fileA === urlLatest && fileB === urlPrev;
              return (
                <button
                  key={name}
                  onClick={() => { setFileA(urlLatest); setFileB(urlPrev); setStatus("idle"); }}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition ${
                    isActive
                      ? "bg-purple-600 text-white border-purple-600"
                      : "border-slate-200 text-slate-600 hover:border-purple-300 hover:text-purple-700 hover:bg-purple-50"
                  }`}
                  title={`${name}: Rev${latest.revision} (${latest.status}) vs Rev${prev.revision} (${prev.status})`}
                >
                  {name}
                  <span className="ml-1.5 opacity-70">
                    Rev{latest.revision} / Rev{prev.revision}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 mb-4">
        {[{ label: "Drawing A", val: fileA, set: setFileA }, { label: "Drawing B", val: fileB, set: setFileB }].map(
          ({ label, val, set }) => (
            <div key={label}>
              <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
              <select
                value={val}
                onChange={(e) => set(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select drawing...</option>
                {fileOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          )
        )}
      </div>

      <div className="flex items-center gap-4 flex-wrap mb-4">
        <div className="flex items-center gap-2">
          <label className="text-sm text-slate-600">Sensitivity:</label>
          <input type="range" min={5} max={150} value={sensitivity} onChange={(e) => setSensitivity(Number(e.target.value))} className="w-32" />
          <span className="text-sm font-mono w-8">{sensitivity}</span>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center gap-2">
            <label className="text-sm text-slate-600">Page:</label>
            <select value={page} onChange={(e) => setPage(Number(e.target.value))} className="border border-slate-300 rounded px-2 py-1 text-sm">
              {Array.from({ length: totalPages }, (_, i) => (
                <option key={i + 1} value={i + 1}>Page {i + 1}</option>
              ))}
            </select>
          </div>
        )}
        <button
          onClick={compare}
          disabled={!fileA || !fileB || status === "loading"}
          className="bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg transition"
        >
          {status === "loading" ? "Comparing..." : "Compare"}
        </button>
        {status === "done" && (
          <span className="text-sm text-slate-500">
            <span className="text-red-500 font-medium">{diffCount.toLocaleString()}</span> different pixels
          </span>
        )}
        {status === "error" && <span className="text-sm text-red-500">Failed to compare PDFs</span>}
      </div>

      <div className="rounded-xl border border-slate-200 overflow-auto bg-slate-100 flex justify-center p-4">
        {status === "idle" && <p className="text-slate-400 py-16 text-sm">Select two drawings and press Compare</p>}
        {status === "loading" && (
          <div className="py-16 flex items-center gap-2 text-slate-500">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-purple-600" />
            Loading & rendering PDFs...
          </div>
        )}
        <canvas ref={canvasRef} className={status !== "done" ? "hidden" : "max-w-full shadow-lg"} />
      </div>
    </div>
  );
}

// â”€â”€â”€ Main page â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const { user } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [drawings, setDrawings] = useState<Submission[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [myRole, setMyRole] = useState<string>("");

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const [projRes, drawRes, statsRes] = await Promise.all([
      fetch(`/api/projects/${projectId}`),
      fetch(`/api/projects/${projectId}/drawings`),
      fetch(`/api/projects/${projectId}/stats`),
    ]);
    const [projJson, drawJson, statsJson] = await Promise.all([
      projRes.json(),
      drawRes.json(),
      statsRes.json(),
    ]);
    if (projRes.ok) setProject(projJson.data);
    if (drawRes.ok) setDrawings(drawJson.data);
    if (statsRes.ok) setStats(statsJson.data);
    if (!silent) setLoading(false);
  }, [projectId]);

  useEffect(() => {
    if (projectId) {
      fetchAll();
      const interval = setInterval(() => fetchAll(true), 60000);
      return () => clearInterval(interval);
    }
  }, [projectId, fetchAll]);

  useEffect(() => {
    if (project && user) {
      const me = project.members.find((m) => m.userId === user.userId || m.user.id === user.userId);
      setMyRole(me?.role ?? "viewer");
    }
  }, [project, user]);

  const canEdit = myRole === "admin" || myRole === "editor";
  const isAdmin = myRole === "admin";

  // Latest drawing submission time for "Updated X ago"
  const latestDrawingDate = drawings.length > 0
    ? drawings.reduce((max, d) => d.submittedAt > max ? d.submittedAt : max, drawings[0].submittedAt)
    : null;

  const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "dashboard", label: "Dashboard",   icon: <IconTabDashboard /> },
    { key: "info",      label: "Info",        icon: <IconTabInfo /> },
    { key: "internal",  label: "Internal",    icon: <IconTabInternal /> },
    { key: "external",  label: "External",    icon: <IconTabExternal /> },
    ...(canEdit ? [{ key: "submit" as Tab, label: "Submit",      icon: <IconTabSubmit /> as React.ReactNode }] : []),
    { key: "compare",   label: "Compare PDF", icon: <IconTabCompare /> },
    ...(isAdmin ? [{ key: "members" as Tab, label: "Members",    icon: <IconTabMembers /> as React.ReactNode }] : []),
  ];

  if (loading) {
    return (
      <ProtectedRoute>
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
        </div>
      </ProtectedRoute>
    );
  }

  if (!project) {
    return (
      <ProtectedRoute>
        <div className="max-w-4xl mx-auto px-4 py-16 text-center text-slate-500">
          Project not found.{" "}
          <Link href="/projects" className="text-blue-600 hover:underline">Back to projects</Link>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      {/* Sticky project header + tabs — full page width, outside container */}
      <div className="sticky top-[44px] z-40 w-full" style={{ background: "#1A2744" }}>
        <div className="max-w-6xl mx-auto px-4">
          {/* Project info bar */}
          <div className="pt-2.5 pb-2 border-b border-slate-600/60">
            {/* Breadcrumb */}
            <div className="flex items-center gap-1.5 text-xs mb-1" style={{ color: "#94A3B8" }}>
              <Link href="/projects" className="hover:text-slate-200 transition">Projects</Link>
              {project.customer && (
                <>
                  <span>›</span>
                  <Link href={`/projects?customerId=${project.customer.id}`} className="hover:text-slate-200 transition">
                    {project.customer.name}
                  </Link>
                </>
              )}
            </div>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {/* Project name */}
                <h1 className="text-sm font-bold leading-tight truncate" style={{ color: "#F1F5F9" }}>{project.name}</h1>
                {project.description && (
                  <span className="text-xs hidden sm:inline truncate" style={{ color: "#64748B" }}>{project.description}</span>
                )}
              </div>
              {/* Meta: role + updated */}
              <div className="flex items-center gap-2 text-xs shrink-0" style={{ color: "#94A3B8" }}>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide ${
                  myRole === "admin" ? "bg-purple-900/60 text-purple-300" :
                  myRole === "editor" ? "bg-blue-900/60 text-blue-300" :
                  "bg-slate-700 text-slate-400"
                }`}>{myRole}</span>
                {latestDrawingDate && (
                  <span className="hidden sm:inline">Updated {timeAgo(latestDrawingDate)}</span>
                )}
              </div>
            </div>
          </div>

          {/* Tabs row */}
          <div className="flex gap-0 overflow-x-auto scrollbar-hide">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3.5 py-2 text-sm font-medium transition-all duration-150 border-b-2 flex items-center gap-1.5 select-none whitespace-nowrap ${
                  tab === t.key
                    ? "border-[#2563EB] text-white"
                    : "border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-500"
                }`}
              >
                <span className="opacity-70">{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4">
        {/* Tab Content */}
        <div className="pt-5 pb-10">
          {tab === "dashboard" && (
            <DashboardTab
              project={project}
              drawings={drawings}
              stats={stats}
            />
          )}

          {tab === "info" && (
            <ProjectInfoTab
              project={project}
              stats={stats}
              levels={project.levels}
              drawings={drawings}
              projectId={projectId}
              isAdmin={isAdmin}
              onRefresh={fetchAll}
            />
          )}

          {tab === "internal" && (
            <InternalTab
              projectId={projectId}
              levels={project.levels}
              canEdit={canEdit}
            />
          )}

          {tab === "external" && (
            <ExternalTab projectId={projectId} canEdit={canEdit} />
          )}

          {tab === "submit" && canEdit && (
            <SubmitTab projectId={projectId} isAdmin={isAdmin} canEdit={canEdit} onSuccess={fetchAll} onSwitchInternal={() => setTab("internal")} />
          )}

          {tab === "compare" && (
            <PDFCompareTab projectId={projectId} />
          )}

          {tab === "members" && isAdmin && (
            <MembersTab projectId={projectId} members={project.members} onRefresh={fetchAll} />
          )}
        </div>
      </div>
    </ProtectedRoute>
  );
}
