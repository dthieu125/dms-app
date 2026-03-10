"use client";

import { useState } from "react";
import type { SlotContext } from "@/components/SubmitDrawer";
import { fileUrl } from "@/lib/clientUtils";

interface Submission {
  id: number;
  drawingName: string;
  optionType: string;
  revision: string;
  level: string | null;
  status: "IFA" | "IFC";
  filePath: string;
  submittedAt: string;
  submittedBy: number;
  projectId: number;
  submitter: { id: number; name: string; email: string };
}

interface HistoryRow {
  id: number;
  revision: string;
  status: string;
  submittedAt: string;
  submitter: { name: string };
  filePath: string;
  projectId: number;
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
  byType?: Record<string, { submitted: number; total: number }>;
  slotInfo?: { type: string; level: string | null; submitted: boolean; status: string | null }[];
}

interface DrawingTableProps {
  projectId: number;
  drawings: Submission[];
  stats?: Stats;
  canEdit?: boolean;
  onSubmitSlot?: (slot: SlotContext) => void;
}

const STATUS_COLORS: Record<string, string> = {
  IFA: "bg-yellow-100 text-yellow-700",
  IFC: "bg-green-100 text-green-700",
};

const OPTION_LABELS: Record<string, string> = {
  elevation: "Elevation",
  marking_plan: "Marking Plan",
  panel: "Panel",
  column: "Column",
  connection_detail: "Connection Detail",
  beam: "Beam",
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

// --- File Preview Modal ---
function FilePreviewModal({
  url,
  filename,
  onClose,
}: {
  url: string;
  filename: string;
  onClose: () => void;
}) {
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
            >
              -
            </button>
            <span className="text-xs w-12 text-center tabular-nums">{zoom}%</span>
            <button
              onClick={() => setZoom((z) => Math.min(300, z + 20))}
              className="w-7 h-7 flex items-center justify-center rounded hover:bg-slate-700 text-base font-bold transition"
            >
              +
            </button>
            <button
              onClick={() => setZoom(100)}
              className="text-xs px-2 py-1 rounded hover:bg-slate-700 transition"
              title="Reset zoom"
            >
              Reset
            </button>
          </div>
        )}
        <a
          href={url}
          download
          className="text-xs px-2.5 py-1 bg-slate-700 hover:bg-slate-600 rounded transition ml-1"
          onClick={(e) => e.stopPropagation()}
        >
          Download
        </a>
        <button
          onClick={onClose}
          className="text-slate-400 hover:text-white text-xl leading-none ml-1 font-bold"
        >
          &times;
        </button>
      </div>
      <div
        className="flex-1 overflow-auto bg-slate-800 flex items-start justify-center p-4"
        onClick={(e) => e.stopPropagation()}
      >
        {!canPreview ? (
          <div className="text-center text-slate-400 py-20">
            <div className="text-6xl mb-4">&#128193;</div>
            <p className="text-sm">
              Preview not available for{" "}
              <span className="uppercase font-semibold">.{ext}</span> files
            </p>
            <a
              href={url}
              download
              className="mt-4 inline-block text-blue-400 underline text-sm"
            >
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

// --- Stats Dashboard: Level x Status chart ---
function StatsDashboard({
  stats,
  drawings,
}: {
  stats: Stats;
  drawings: Submission[];
}) {
  const pct = Math.min(stats.progress, 100);
  const barColor =
    pct >= 100 ? "bg-green-500" : pct >= 60 ? "bg-blue-500" : "bg-yellow-500";

  // Group all submitted drawings by level and count IFA/IFC
  const levelMap = new Map<string, { IFA: number; IFC: number }>();
  for (const d of drawings) {
    const lv = d.level ?? "No Level";
    if (!levelMap.has(lv)) levelMap.set(lv, { IFA: 0, IFC: 0 });
    levelMap.get(lv)![d.status]++;
  }
  const levelEntries = [...levelMap.entries()].sort(([a], [b]) => a.localeCompare(b));
  const maxCount = Math.max(1, ...levelEntries.map(([, v]) => v.IFA + v.IFC));

  return (
    <div className="space-y-4 mb-6">
      {/* Metrics row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">Progress</p>
          <p className="text-2xl font-black text-slate-800">{pct}%</p>
          <div className="h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${barColor}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-xs text-slate-400 mt-1.5">
            {stats.submittedCount}/{stats.totalExpected} slots
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">Status</p>
          <div className="flex items-end gap-4">
            <div>
              <p className="text-3xl font-black text-green-600">{stats.ifcCount}</p>
              <p className="text-xs font-semibold text-green-500 mt-0.5">IFC</p>
            </div>
            <div>
              <p className="text-3xl font-black text-yellow-500">
                {stats.ifaCount ?? stats.submittedCount - stats.ifcCount}
              </p>
              <p className="text-xs font-semibold text-yellow-500 mt-0.5">IFA</p>
            </div>
          </div>
          {stats.submittedCount > 0 && (
            <div className="h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden flex">
              <div
                className="h-full bg-green-500 transition-all duration-700"
                style={{
                  width: `${Math.round((stats.ifcCount / stats.submittedCount) * 100)}%`,
                }}
              />
              <div
                className="h-full bg-yellow-400 transition-all duration-700"
                style={{
                  width: `${Math.round(
                    ((stats.ifaCount ?? 0) / stats.submittedCount) * 100
                  )}%`,
                }}
              />
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">Last Update</p>
          {stats.lastSubmission ? (
            <>
              <p className="text-sm font-semibold text-slate-800 truncate">
                {stats.lastSubmission.submitter.name}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {stats.lastSubmission.drawingName}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                {formatDate(stats.lastSubmission.submittedAt)}
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-400">-</p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-1">Team</p>
          <p className="text-2xl font-black text-slate-800">{stats.memberCount}</p>
          <p className="text-xs text-slate-400 mt-1">members</p>
        </div>
      </div>

      {/* Level x Status chart */}
      {levelEntries.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-4">
            Drawings by Level &amp; Status
          </p>
          <div className="space-y-2">
            {levelEntries.map(([level, counts]) => {
              const total = counts.IFA + counts.IFC;
              const ifcPct = Math.round((counts.IFC / maxCount) * 100);
              const ifaPct = Math.round((counts.IFA / maxCount) * 100);
              return (
                <div key={level} className="flex items-center gap-3">
                  <span className="text-xs text-slate-500 w-20 shrink-0 text-right truncate">
                    {level}
                  </span>
                  <div className="flex-1 h-5 bg-slate-100 rounded overflow-hidden flex">
                    {counts.IFC > 0 && (
                      <div
                        className="h-full bg-green-500 flex items-center justify-center transition-all duration-700"
                        style={{ width: `${ifcPct}%` }}
                        title={`IFC: ${counts.IFC}`}
                      >
                        <span className="text-[10px] text-white font-semibold px-0.5">
                          {counts.IFC}
                        </span>
                      </div>
                    )}
                    {counts.IFA > 0 && (
                      <div
                        className="h-full bg-yellow-400 flex items-center justify-center transition-all duration-700"
                        style={{ width: `${ifaPct}%` }}
                        title={`IFA: ${counts.IFA}`}
                      >
                        <span className="text-[10px] text-white font-semibold px-0.5">
                          {counts.IFA}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 flex items-center gap-1.5 text-xs tabular-nums">
                    <span className="font-bold text-green-600 min-w-[1.5rem] text-right">{counts.IFC}</span>
                    <span className="text-slate-300">/</span>
                    <span className="font-bold text-yellow-500 min-w-[1.5rem]">{counts.IFA}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-4 mt-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm bg-green-500" />
              <span className="text-xs text-slate-500">IFC</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm bg-yellow-400" />
              <span className="text-xs text-slate-500">IFA</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Main DrawingTable ---
export function DrawingTable({
  projectId,
  drawings,
  stats,
  canEdit,
  onSubmitSlot,
}: DrawingTableProps) {
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterType, setFilterType] = useState<string>("all");
  const [historyDrawing, setHistoryDrawing] = useState<{
    name: string;
    history: HistoryRow[];
  } | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState("");

  const hasSearch =
    search.trim() !== "" || filterStatus !== "all" || filterType !== "all";

  const filtered = drawings.filter((d) => {
    const matchSearch =
      d.drawingName.toLowerCase().includes(search.toLowerCase()) ||
      (d.level?.toLowerCase() ?? "").includes(search.toLowerCase());
    const matchStatus = filterStatus === "all" || d.status === filterStatus;
    const matchType = filterType === "all" || d.optionType === filterType;
    return matchSearch && matchStatus && matchType;
  });

  const showHistory = async (drawingName: string) => {
    setHistoryLoading(true);
    setHistoryDrawing({ name: drawingName, history: [] });
    const res = await fetch(
      `/api/projects/${projectId}/drawings/${encodeURIComponent(drawingName)}/history`
    );
    const json = await res.json();
    if (res.ok) setHistoryDrawing({ name: drawingName, history: json.data.history });
    setHistoryLoading(false);
  };

  const downloadAll = async () => {
    setDownloading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/drawings/download-all`);
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `project-${projectId}-internal.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert("Download failed");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div>
      {stats && <StatsDashboard stats={stats} drawings={drawings} />}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input
          type="text"
          placeholder="Search drawings..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-48"
        />
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">All Status</option>
          <option value="IFA">IFA</option>
          <option value="IFC">IFC</option>
        </select>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">All Types</option>
          {Object.entries(OPTION_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <div className="flex-1" />
        <button
          onClick={downloadAll}
          disabled={downloading}
          className="bg-slate-700 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg transition"
        >
          {downloading ? "Zipping..." : "Download All"}
        </button>
      </div>

      {/* List — only when search/filter active */}
      {!hasSearch ? (
        <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl text-slate-400">
          <p className="text-3xl mb-2">&#128269;</p>
          <p className="text-sm font-medium">Use the search above to find drawings</p>
          <p className="text-xs mt-1">
            Or browse drawings in the{" "}
            <span className="font-semibold">Internal</span> tab
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-slate-400">
          <p className="text-4xl mb-3">&#128196;</p>
          <p>No drawings match your search</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3 text-left">Drawing Name</th>
                <th className="px-4 py-3 text-left">Type</th>
                <th className="px-4 py-3 text-left">Level</th>
                <th className="px-4 py-3 text-center">Rev</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">By</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((d) => {
                const url = fileUrl(d.projectId, d.filePath);
                const fname =
                  d.filePath.replace(/\\/g, "/").split("/").pop() ?? d.drawingName;
                return (
                  <tr key={d.id} className="hover:bg-slate-50 transition">
                    <td className="px-4 py-3 font-medium text-slate-800">{d.drawingName}</td>
                    <td className="px-4 py-3 text-slate-500">
                      {OPTION_LABELS[d.optionType] ?? d.optionType}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{d.level ?? "-"}</td>
                    <td className="px-4 py-3 text-center">
                      <span className="font-mono font-medium">{d.revision}</span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[d.status] ?? ""}`}
                      >
                        {d.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {formatDate(d.submittedAt)}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{d.submitter.name}</td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => {
                            setPreviewUrl(url);
                            setPreviewName(fname);
                          }}
                          className="text-xs text-blue-600 hover:bg-blue-50 px-1.5 py-1 rounded transition"
                          title="Preview"
                        >
                          View
                        </button>
                        <button
                          onClick={() => showHistory(d.drawingName)}
                          className="text-xs text-slate-500 hover:bg-slate-100 px-1.5 py-1 rounded transition"
                          title="History"
                        >
                          Hist
                        </button>
                        {canEdit && onSubmitSlot && (
                          <button
                            onClick={() =>
                              onSubmitSlot({
                                optionType: d.optionType as SlotContext["optionType"],
                                level: d.level ?? undefined,
                                label: d.drawingName,
                              })
                            }
                            className="text-xs text-white bg-blue-600 hover:bg-blue-700 px-2 py-1 rounded transition"
                          >
                            Submit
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

      {/* History Modal */}
      {historyDrawing && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="font-semibold text-slate-800">Revision History</h2>
                <p className="text-sm text-slate-500">{historyDrawing.name}</p>
              </div>
              <button
                onClick={() => setHistoryDrawing(null)}
                className="text-slate-400 hover:text-slate-700 text-xl leading-none"
              >
                &times;
              </button>
            </div>
            <div className="overflow-y-auto flex-1 p-4">
              {historyLoading ? (
                <div className="flex justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
                </div>
              ) : historyDrawing.history.length === 0 ? (
                <p className="text-center text-slate-400 py-8">No history available.</p>
              ) : (
                <div className="space-y-3">
                  {historyDrawing.history.map((h, i) => {
                    const hUrl = fileUrl(h.projectId, h.filePath);
                    const hFname =
                      h.filePath.replace(/\\/g, "/").split("/").pop() ?? h.revision;
                    return (
                      <div
                        key={h.id}
                        className={`flex items-start justify-between p-3 rounded-lg ${
                          i === 0
                            ? "bg-blue-50 border border-blue-200"
                            : "bg-slate-50 border border-slate-100"
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          {i === 0 && (
                            <span className="text-xs font-medium text-blue-600 mb-1 block">
                              Latest
                            </span>
                          )}
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-slate-800">
                              Rev {h.revision}
                            </span>
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                STATUS_COLORS[h.status] ?? "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {h.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {h.submitter.name} &middot; {formatDate(h.submittedAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 ml-3 shrink-0">
                          <button
                            onClick={() => {
                              setPreviewUrl(hUrl);
                              setPreviewName(hFname);
                            }}
                            className="text-xs text-blue-600 hover:underline px-1.5 py-0.5 rounded hover:bg-blue-50 transition"
                          >
                            View
                          </button>
                          <a
                            href={hUrl}
                            download
                            className="text-xs text-slate-500 hover:underline px-1.5 py-0.5 rounded hover:bg-slate-50 transition"
                          >
                            DL
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {previewUrl && (
        <FilePreviewModal
          url={previewUrl}
          filename={previewName}
          onClose={() => setPreviewUrl(null)}
        />
      )}
    </div>
  );
}
