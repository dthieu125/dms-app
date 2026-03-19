"use client";

import { useEffect, useState, useCallback, Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSearchParams } from "next/navigation";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { toast } from "@/components/Toast";

interface Customer {
  id: number;
  name: string;
}

interface Project {
  id: number;
  name: string;
  description?: string | null;
  myRole: string;
  createdAt: string;
  customer?: Customer | null;
  _count: { members: number; submissions: number };
}

// ─── Icon helpers ─────────────────────────────────────────────────
const IconSearch = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);
const IconUsers = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
  </svg>
);
const IconFileText = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
  </svg>
);
const IconFolderLg = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-10 h-10 text-slate-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
  </svg>
);
const IconTrash = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
  </svg>
);

// ─── Time helper ──────────────────────────────────────────────────
function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "1 day ago";
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return new Date(dateStr).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

// ─── Level tag input helper ───────────────────────────────────────
function LevelTagInput({
  label,
  values,
  onChange,
}: {
  label: string;
  values: string[];
  onChange: (v: string[]) => void;
}) {
  const [input, setInput] = useState("");

  const add = () => {
    const v = input.trim();
    if (!v || values.includes(v)) return;
    onChange([...values, v]);
    setInput("");
  };

  const remove = (idx: number) => onChange(values.filter((_, i) => i !== idx));

  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
      <div className="flex gap-2 mb-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="e.g. Level 1"
        />
        <button type="button" onClick={add}
          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm rounded-lg transition">
          Add
        </button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {values.map((v, i) => (
            <span key={i}
              className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 text-xs px-2 py-0.5 rounded-full border border-blue-200">
              {v}
              <button type="button" onClick={() => remove(i)} className="hover:text-red-500 ml-0.5">×</button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Project Card ─────────────────────────────────────────────────
const ROLE_COLORS: Record<string, string> = {
  admin:  "bg-purple-100 text-purple-700",
  editor: "bg-blue-100 text-blue-700",
  viewer: "bg-slate-100 text-slate-600",
};

function ProjectCard({ project: p, onDelete }: { project: Project; onDelete?: (id: number) => void }) {
  const router = useRouter();
  return (
    <div
      onClick={() => router.push(`/projects/${p.id}`)}
      className="group relative flex flex-col bg-white border border-slate-200 rounded-2xl p-5 shadow-sm hover:shadow-xl hover:-translate-y-1 hover:border-blue-200 transition-all duration-200 cursor-pointer overflow-hidden"
    >
      {/* Hover accent line at top */}
      <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-blue-500 to-blue-400 opacity-0 group-hover:opacity-100 transition-opacity duration-200 rounded-t-2xl" />

      {/* Delete button — only for admins */}
      {p.myRole === "admin" && onDelete && (
        <button
          onClick={(e) => { e.stopPropagation(); onDelete(p.id); }}
          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 p-1.5 bg-red-50 text-red-400 hover:text-red-600 hover:bg-red-100 rounded-lg transition cursor-pointer z-10"
          title="Delete project"
        >
          <IconTrash />
        </button>
      )}

      {/* Name + role badge */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <h2 className="font-semibold text-slate-800 group-hover:text-blue-600 transition-colors leading-snug line-clamp-2 flex-1 text-[15px]">
          {p.name}
        </h2>
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 mt-4 ${ROLE_COLORS[p.myRole] ?? "bg-slate-100 text-slate-600"}`}>
          {p.myRole}
        </span>
      </div>

      {/* Customer tag */}
      {p.customer && (
        <div className="mb-2.5">
          <span className="inline-flex items-center gap-1 text-xs bg-orange-50 text-orange-600 border border-orange-100 px-2 py-0.5 rounded-full font-medium">
            🏢 {p.customer.name}
          </span>
        </div>
      )}

      {/* Description */}
      {p.description ? (
        <p className="text-sm text-slate-400 line-clamp-2 leading-relaxed mb-3 flex-1">{p.description}</p>
      ) : (
        <div className="flex-1 min-h-[1.5rem] mb-3" />
      )}

      {/* Footer stats */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-100 mt-auto">
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <IconUsers />{p._count.members}
          </span>
          <span className="flex items-center gap-1.5">
            <IconFileText />{p._count.submissions}
          </span>
        </div>
        <span className="text-[11px] text-slate-400">{timeAgo(p.createdAt)}</span>
      </div>
    </div>
  );
}

// ─── Empty State ──────────────────────────────────────────────────
function EmptyState({ search, customerFilter, activeFilter, onNew }: {
  search: string;
  customerFilter: string | null;
  activeFilter: string;
  onNew: () => void;
}) {
  if (search) {
    return (
      <div className="flex flex-col items-center py-20 text-center">
        <div className="text-4xl mb-4">🔍</div>
        <p className="font-semibold text-slate-700 text-lg">No results for &ldquo;{search}&rdquo;</p>
        <p className="text-sm text-slate-400 mt-1">Try a different name or keyword</p>
      </div>
    );
  }
  if (customerFilter) {
    return (
      <div className="flex flex-col items-center py-20 text-center">
        <div className="text-4xl mb-4">📁</div>
        <p className="font-semibold text-slate-700 text-lg">No projects for this customer</p>
      </div>
    );
  }
  if (activeFilter === "mine") {
    return (
      <div className="flex flex-col items-center py-20 text-center">
        <div className="text-4xl mb-4">🗂️</div>
        <p className="font-semibold text-slate-700 text-lg">No projects you admin</p>
        <p className="text-sm text-slate-400 mt-1">Projects you create will appear here</p>
      </div>
    );
  }
  if (activeFilter === "active") {
    return (
      <div className="flex flex-col items-center py-20 text-center">
        <div className="text-4xl mb-4">📂</div>
        <p className="font-semibold text-slate-700 text-lg">No active projects yet</p>
        <p className="text-sm text-slate-400 mt-1">Projects with submitted drawings will appear here</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center py-24 text-center">
      <div className="w-20 h-20 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-inner">
        <IconFolderLg />
      </div>
      <h3 className="text-xl font-bold text-slate-700 mb-2">No projects yet</h3>
      <p className="text-slate-400 text-sm mb-6 max-w-xs">
        Create your first project to start managing shop drawings and track progress.
      </p>
      <button
        onClick={onNew}
        className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition shadow-sm"
      >
        + Create your first project
      </button>
    </div>
  );
}

// ─── Main content ─────────────────────────────────────────────────
function ProjectsContent() {
  const searchParams = useSearchParams();
  const customerFilter = searchParams.get("customerId");

  const [projects, setProjects] = useState<Project[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"all" | "mine" | "active">("all");

  // Create form state
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCustomerId, setNewCustomerId] = useState<string>("");
  const [creating, setCreating] = useState(false);

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/projects");
    const json = await res.json();
    if (res.ok) setProjects(json.data);
    setLoading(false);
  }, []);

  const deleteProject = useCallback(async (id: number) => {
    if (!confirm("Delete this project permanently? All drawings and data will be lost.")) return;
    const res = await fetch(`/api/projects/${id}`, { method: "DELETE" });
    const json = await res.json();
    if (res.ok) { toast("Project deleted", "success"); fetchProjects(); }
    else toast(json.message ?? "Delete failed", "error");
  }, [fetchProjects]);

  useEffect(() => {
    fetchProjects();
    fetch("/api/customers")
      .then((r) => r.json())
      .then((j) => { if (j.data) setCustomers(j.data); });
  }, [fetchProjects]);

  const resetForm = () => {
    setNewName(""); setNewDesc(""); setNewCustomerId("");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          description: newDesc.trim() || null,
          customerId: newCustomerId ? Number(newCustomerId) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? "Failed to create project");
      toast("Project created!", "success");
      setShowCreate(false);
      resetForm();
      fetchProjects();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Error", "error");
    } finally {
      setCreating(false);
    }
  };

  // Customer filter from URL
  const byCustomer = customerFilter
    ? projects.filter((p) => p.customer?.id === Number(customerFilter))
    : projects;

  // Tab filter
  const byTab = useMemo(() => {
    switch (activeFilter) {
      case "mine":   return byCustomer.filter((p) => p.myRole === "admin");
      case "active": return byCustomer.filter((p) => p._count.submissions > 0);
      default:       return byCustomer;
    }
  }, [byCustomer, activeFilter]);

  // Search filter
  const displayed = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return byTab;
    return byTab.filter((p) =>
      p.name.toLowerCase().includes(q) ||
      (p.customer?.name ?? "").toLowerCase().includes(q) ||
      (p.description ?? "").toLowerCase().includes(q)
    );
  }, [byTab, search]);

  const activeCustomer = customers.find((c) => c.id === Number(customerFilter));

  const tabCounts = {
    all:    byCustomer.length,
    mine:   byCustomer.filter((p) => p.myRole === "admin").length,
    active: byCustomer.filter((p) => p._count.submissions > 0).length,
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">

          {/* ── Page Header ── */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-6">
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
                {activeCustomer ? activeCustomer.name : "Projects"}
              </h1>
              {activeCustomer ? (
                <Link href="/projects" className="text-sm text-blue-600 hover:underline mt-0.5 inline-block">
                  ← All projects
                </Link>
              ) : (
                <p className="text-sm text-slate-400 mt-0.5">Manage your drawing projects</p>
              )}
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              {/* Search */}
              <div className="relative">
                <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                  <IconSearch />
                </div>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search projects…"
                  className="border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-sm w-52 bg-white focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400 transition shadow-sm"
                />
                {search && (
                  <button onClick={() => setSearch("")}
                    className="absolute inset-y-0 right-2 flex items-center px-1 text-slate-400 hover:text-slate-600">
                    ×
                  </button>
                )}
              </div>
              <button
                onClick={() => { resetForm(); setShowCreate(true); }}
                className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2 rounded-xl transition shadow-sm whitespace-nowrap cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                New Project
              </button>
            </div>
          </div>

          {/* ── Filter Tabs ── */}
          {!customerFilter && (
            <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 shadow-sm">
                {(["all", "mine", "active"] as const).map((f) => {
                  const labels = { all: "All Projects", mine: "My Projects", active: "Active" };
                  const isActive = activeFilter === f;
                  return (
                    <button
                      key={f}
                      onClick={() => setActiveFilter(f)}
                      className={`flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg transition ${
                        isActive ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {labels[f]}
                      <span className={`text-xs font-semibold px-1.5 py-0.5 rounded-full leading-none ${
                        isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                      }`}>
                        {tabCounts[f]}
                      </span>
                    </button>
                  );
                })}
              </div>
              {search ? (
                <p className="text-sm text-slate-400">{displayed.length} result{displayed.length !== 1 ? "s" : ""}</p>
              ) : (
                <p className="text-sm text-slate-400">{displayed.length} project{displayed.length !== 1 ? "s" : ""}</p>
              )}
            </div>
          )}

          {/* ── Create Modal ── */}
          {showCreate && (
            <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 overflow-y-auto">
              <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 my-4">
                <h2 className="text-lg font-semibold text-slate-800 mb-5">New Project</h2>
                <form onSubmit={handleCreate} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Project Name <span className="text-red-500">*</span>
                    </label>
                    <input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="e.g. Building A – Structural" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                    <textarea value={newDesc} onChange={(e) => setNewDesc(e.target.value)} rows={2}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                      placeholder="Optional" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Customer</label>
                    <select value={newCustomerId} onChange={(e) => setNewCustomerId(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="">— No customer —</option>
                      {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <button type="button" onClick={() => { setShowCreate(false); resetForm(); }}
                      className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition">
                      Cancel
                    </button>
                    <button type="submit" disabled={creating}
                      className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-medium rounded-lg transition">
                      {creating ? "Creating…" : "Create Project"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ── Grid / States ── */}
          {loading ? (
            <div className="flex justify-center py-24">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
          ) : displayed.length === 0 ? (
            <EmptyState
              search={search}
              customerFilter={customerFilter}
              activeFilter={activeFilter}
              onNew={() => { resetForm(); setShowCreate(true); }}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {displayed.map((p) => <ProjectCard key={p.id} project={p} onDelete={deleteProject} />)}
            </div>
          )}
        </div>
      </div>
    </ProtectedRoute>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-16"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" /></div>}>
      <ProjectsContent />
    </Suspense>
  );
}
