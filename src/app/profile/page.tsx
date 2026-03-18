"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";

const AVATAR_OPTIONS = [
  // People / Engineers
  { key: "👷‍♂️", label: "Male Engineer" },
  { key: "👷‍♀️", label: "Female Engineer" },
  { key: "🧑‍💻", label: "Developer" },
  { key: "👨‍💼", label: "Manager M" },
  { key: "👩‍💼", label: "Manager F" },
  { key: "👨‍🔬", label: "Technician M" },
  { key: "👩‍🔬", label: "Technician F" },
  { key: "🦺", label: "Safety" },
  // Animals
  { key: "🦁", label: "Lion" },
  { key: "🐯", label: "Tiger" },
  { key: "🐻", label: "Bear" },
  { key: "🦊", label: "Fox" },
  { key: "🐺", label: "Wolf" },
  { key: "🦅", label: "Eagle" },
  { key: "🐉", label: "Dragon" },
  { key: "🦋", label: "Butterfly" },
  // Objects
  { key: "📐", label: "Designer" },
  { key: "🔧", label: "Technical" },
  { key: "🎯", label: "Goal" },
  { key: "📊", label: "Analyst" },
  { key: "👤", label: "Default" },
];

const ROLE_STYLES: Record<string, string> = {
  admin:  "bg-purple-100 text-purple-700",
  editor: "bg-blue-100 text-blue-700",
  viewer: "bg-slate-100 text-slate-600",
};

interface ProjectMembership {
  id: number;
  role: string;
  assignedAt: string;
  project: {
    id: number;
    name: string;
    description: string | null;
    customer: { id: number; name: string } | null;
  };
}

interface ProfileData {
  id: number;
  name: string;
  email: string;
  createdAt: string;
  memberships: ProjectMembership[];
}

export default function ProfilePage() {
  const { refresh } = useAuth();

  const [profile, setProfile]   = useState<ProfileData | null>(null);
  const [loading, setLoading]   = useState(true);
  const [editName, setEditName] = useState("");
  const [editing, setEditing]   = useState(false);
  const [saving, setSaving]     = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveOk, setSaveOk]     = useState(false);
  const [avatar, setAvatar]     = useState("👤");
  const [savedAvatar, setSavedAvatar] = useState("👤");

  // Password change
  const [pwCurrent, setPwCurrent]   = useState("");
  const [pwNew, setPwNew]           = useState("");
  const [pwConfirm, setPwConfirm]   = useState("");
  const [pwSaving, setPwSaving]     = useState(false);
  const [pwError, setPwError]       = useState("");
  const [pwOk, setPwOk]             = useState(false);
  const [showPwForm, setShowPwForm] = useState(false);

  // Load avatar from localStorage
  useEffect(() => {
    const stored = localStorage.getItem("dms_avatar");
    if (stored) { setAvatar(stored); setSavedAvatar(stored); }
  }, []);

  const saveAvatar = () => {
    localStorage.setItem("dms_avatar", avatar);
    setSavedAvatar(avatar);
    window.dispatchEvent(new Event("storage"));
  };

  // Load profile data
  useEffect(() => {
    fetch("/api/auth/profile")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) {
          setProfile(j.data);
          setEditName(j.data.name);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSaveName = async () => {
    if (!editName.trim()) return;
    setSaving(true);
    setSaveError("");
    setSaveOk(false);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim() }),
      });
      const j = await res.json();
      if (!res.ok) { setSaveError(j.message ?? "Save failed"); return; }
      setProfile((p) => p ? { ...p, name: j.data.name } : p);
      setSaveOk(true);
      setEditing(false);
      await refresh();
      setTimeout(() => setSaveOk(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = (key: string) => {
    setAvatar(key);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError("");
    setPwOk(false);
    if (!pwCurrent || !pwNew || !pwConfirm) { setPwError("All fields are required"); return; }
    if (pwNew.length < 6) { setPwError("New password must be at least 6 characters"); return; }
    if (pwNew !== pwConfirm) { setPwError("New passwords do not match"); return; }
    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/profile/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: pwCurrent, newPassword: pwNew }),
      });
      const j = await res.json();
      if (!res.ok) { setPwError(j.message ?? "Failed to change password"); return; }
      setPwOk(true);
      setPwCurrent(""); setPwNew(""); setPwConfirm("");
      setShowPwForm(false);
      setTimeout(() => setPwOk(false), 4000);
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Link href="/projects" className="hover:text-blue-600 transition">Projects</Link>
          <span>/</span>
          <span className="text-slate-700 font-medium">My Profile</span>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : !profile ? (
          <div className="text-center py-16 text-slate-400">Profile not available.</div>
        ) : (
          <>
            {/* Profile Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <div className="flex items-start gap-6">
                {/* Avatar picker */}
                <div className="flex flex-col items-center gap-3 shrink-0">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-blue-50 to-blue-100 border-2 border-blue-200 flex items-center justify-center text-4xl select-none shadow-inner">
                    {avatar}
                  </div>
                  <p className="text-xs text-slate-400 font-medium">Choose icon</p>
                  <div className="grid grid-cols-5 gap-1.5 max-h-48 overflow-y-auto pr-1">
                    {AVATAR_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        onClick={() => handleAvatarChange(opt.key)}
                        title={opt.label}
                        className={`text-xl w-9 h-9 rounded-lg border-2 transition-all hover:scale-110 ${
                          avatar === opt.key
                            ? "border-blue-500 bg-blue-50 shadow-sm scale-110"
                            : "border-slate-200 hover:border-slate-300 bg-white"
                        }`}
                      >
                        {opt.key}
                      </button>
                    ))}
                  </div>
                  {avatar !== savedAvatar && (
                    <button
                      onClick={saveAvatar}
                      className="mt-1 w-full py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
                    >
                      Save Avatar
                    </button>
                  )}
                </div>

                {/* Info fields */}
                <div className="flex-1 space-y-5">
                  {/* Display Name */}
                  <div>
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1.5">
                      Display Name
                    </label>
                    {editing ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter") handleSaveName(); if (e.key === "Escape") { setEditing(false); setEditName(profile.name); } }}
                          className="flex-1 border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-50 transition"
                          autoFocus
                          maxLength={100}
                        />
                        <button
                          onClick={handleSaveName}
                          disabled={saving || !editName.trim()}
                          className="text-sm bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition"
                        >
                          {saving ? "Saving…" : "Save"}
                        </button>
                        <button
                          onClick={() => { setEditing(false); setEditName(profile.name); setSaveError(""); }}
                          className="text-sm border border-slate-200 text-slate-500 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <span className="text-lg font-bold text-slate-800">{profile.name}</span>
                        <button
                          onClick={() => setEditing(true)}
                          className="text-xs text-blue-600 hover:text-blue-700 border border-blue-200 hover:bg-blue-50 px-2 py-0.5 rounded-md transition"
                        >
                          Edit
                        </button>
                      </div>
                    )}
                    {saveError && <p className="text-xs text-red-500 mt-1">{saveError}</p>}
                    {saveOk && <p className="text-xs text-green-600 mt-1">✓ Name updated successfully</p>}
                  </div>

                  {/* Email (read-only) */}
                  <div>
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1.5">
                      Email Address
                    </label>
                    <p className="text-sm text-slate-700">{profile.email}</p>
                    <p className="text-xs text-slate-400 mt-0.5">Email address cannot be changed</p>
                  </div>

                  {/* Member since */}
                  <div>
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1.5">
                      Member Since
                    </label>
                    <p className="text-sm text-slate-700">
                      {new Date(profile.createdAt).toLocaleDateString("en-GB", {
                        day: "2-digit", month: "long", year: "numeric",
                      })}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Change Password */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              <button
                onClick={() => { setShowPwForm((v) => !v); setPwError(""); setPwOk(false); }}
                className="w-full flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50 hover:bg-slate-100 transition text-left"
              >
                <h3 className="text-sm font-semibold text-slate-600 uppercase tracking-wide">Change Password</h3>
                <span className="text-xs text-slate-400">{showPwForm ? "▲ Hide" : "▼ Show"}</span>
              </button>
              {pwOk && !showPwForm && (
                <p className="text-xs text-green-600 px-5 py-3">✓ Password changed successfully</p>
              )}
              {showPwForm && (
                <form onSubmit={handleChangePassword} className="px-5 py-4 space-y-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1">Current Password</label>
                    <input
                      type="password"
                      value={pwCurrent}
                      onChange={(e) => setPwCurrent(e.target.value)}
                      autoComplete="current-password"
                      className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-50 transition"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1">New Password</label>
                    <input
                      type="password"
                      value={pwNew}
                      onChange={(e) => setPwNew(e.target.value)}
                      autoComplete="new-password"
                      minLength={6}
                      className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-50 transition"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1">Confirm New Password</label>
                    <input
                      type="password"
                      value={pwConfirm}
                      onChange={(e) => setPwConfirm(e.target.value)}
                      autoComplete="new-password"
                      className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-50 transition"
                    />
                  </div>
                  {pwError && <p className="text-xs text-red-500">{pwError}</p>}
                  {pwOk && <p className="text-xs text-green-600">✓ Password changed successfully</p>}
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => { setShowPwForm(false); setPwError(""); setPwCurrent(""); setPwNew(""); setPwConfirm(""); }}
                      className="text-sm border border-slate-200 text-slate-500 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition"
                    >Cancel</button>
                    <button
                      type="submit"
                      disabled={pwSaving}
                      className="text-sm bg-blue-600 text-white px-4 py-1.5 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition"
                    >{pwSaving ? "Saving…" : "Change Password"}</button>
                  </div>
                </form>
              )}
            </div>

            {/* Project Memberships */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-600 uppercase tracking-wide">My Projects</h3>
                <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
                  {profile.memberships.length} project{profile.memberships.length !== 1 ? "s" : ""}
                </span>
              </div>
              {profile.memberships.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-10">
                  You are not a member of any project yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-50">
                  {profile.memberships.map((m) => (
                    <div key={m.id} className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-50 transition">
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/projects/${m.project.id}`}
                          className="text-sm font-semibold text-slate-800 hover:text-blue-600 transition"
                        >
                          {m.project.name}
                        </Link>
                        {m.project.customer && (
                          <p className="text-xs text-orange-500 font-medium">{m.project.customer.name}</p>
                        )}
                        {m.project.description && (
                          <p className="text-xs text-slate-400 truncate max-w-sm mt-0.5">{m.project.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-4">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ROLE_STYLES[m.role] ?? "bg-slate-100 text-slate-600"}`}>
                          {m.role}
                        </span>
                        <span className="text-xs text-slate-400 whitespace-nowrap">
                          {new Date(m.assignedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
