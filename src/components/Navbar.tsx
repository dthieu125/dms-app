"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useEffect, useRef, useState, useCallback } from "react";

interface Notification {
  id: number;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  project: { id: number; name: string } | null;
}

function timeAgoShort(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

const NOTIF_ICONS: Record<string, string> = {
  member_added: "👥",
  member_removed: "👤",
  submit_approved: "✅",
  submit_rejected: "❌",
  temp_submit: "📤",
};

function getNotifLink(n: Notification): string | null {
  if (!n.project) return null;
  if (n.type === "temp_submit" || n.type === "submit_approved" || n.type === "submit_rejected")
    return `/projects/${n.project.id}?tab=submit`;
  if (n.type === "member_added" || n.type === "member_removed")
    return `/projects/${n.project.id}?tab=members`;
  return `/projects/${n.project.id}`;
}

export function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [avatar, setAvatar] = useState<string | null>(null);

  // Notifications
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAvatar(localStorage.getItem("dms_avatar"));
    const handler = () => setAvatar(localStorage.getItem("dms_avatar"));
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/notifications");
      if (res.ok) {
        const json = await res.json();
        setNotifications(json.data.notifications ?? []);
        setUnreadCount(json.data.unreadCount ?? 0);
      }
    } catch { /* silently ignore */ }
  }, [user]);

  // Initial fetch + poll every 15s
  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifs(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const markAllRead = async () => {
    await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: "{}" });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  const markOneRead = async (id: number) => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [id] }),
    });
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, isRead: true } : n));
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  if (!user) return null;

  const navLink = (href: string, label: string) => (
    <Link
      href={href}
      className={`text-sm hover:text-blue-300 transition ${
        pathname.startsWith(href) ? "text-blue-300 font-medium" : "text-slate-300"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <nav className="bg-[#1E293B] text-white px-6 py-2 flex items-center justify-between shadow-md sticky top-0 z-50">
      <div className="flex items-center gap-5">
        <Link href="/projects" className="flex items-center shrink-0" title="DMS — Document Management System">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/app_ico.svg" alt="DMS" className="h-8 w-auto" style={{ filter: "brightness(0) invert(1)" }} />
        </Link>
        {navLink("/projects", "Projects")}
        {navLink("/customers", "Customers")}
        {navLink("/documents", "Documents")}
      </div>

      <div className="flex items-center gap-4">
        {/* Dark Mode Toggle */}
        <button
          onClick={toggleTheme}
          className="p-1.5 text-slate-300 hover:text-white hover:bg-[#334155] rounded-lg transition"
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        >
          {theme === "dark" ? (
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="5"/>
              <line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/>
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
              <line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/>
              <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
            </svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
            </svg>
          )}
        </button>

        {/* Bell Icon */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => { setShowNotifs((v) => !v); if (!showNotifs && unreadCount > 0) markAllRead(); }}
            className="relative p-1.5 text-slate-300 hover:text-white hover:bg-[#334155] rounded-lg transition"
            title="Notifications"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1 leading-none">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>

          {/* Dropdown */}
          {showNotifs && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-2xl border border-slate-200 z-[200] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
                <span className="text-sm font-semibold text-slate-700">Notifications</span>
                {notifications.some((n) => !n.isRead) && (
                  <button onClick={markAllRead} className="text-xs text-blue-600 hover:underline">Mark all read</button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-50">
                {notifications.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-8">No notifications</p>
                ) : (
                  notifications.map((n) => {
                    const link = getNotifLink(n);
                    return (
                    <div
                      key={n.id}
                      onClick={() => {
                        if (!n.isRead) markOneRead(n.id);
                        setShowNotifs(false);
                        if (link) router.push(link);
                      }}
                      className={`px-4 py-3 cursor-pointer hover:bg-slate-50 transition ${n.isRead ? "" : "bg-blue-50"}`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="text-base mt-0.5 shrink-0">{NOTIF_ICONS[n.type] ?? "🔔"}</span>
                        <div className="flex-1 min-w-0">
                          <p className={`text-xs leading-snug ${n.isRead ? "text-slate-600" : "text-slate-800 font-medium"}`}>
                            {n.message}
                          </p>
                          {n.project && (
                            <p className="text-[11px] text-blue-600 mt-0.5 truncate">{n.project.name}</p>
                          )}
                          <p className="text-[11px] text-slate-400 mt-0.5">{timeAgoShort(n.createdAt)}</p>
                        </div>
                        {!n.isRead && <div className="w-2 h-2 bg-blue-500 rounded-full shrink-0 mt-1" />}
                      </div>
                    </div>
                  );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        <Link
          href="/profile"
          className={`flex items-center gap-2 text-sm transition ${
            pathname.startsWith("/profile") ? "text-blue-400 font-medium" : "text-slate-300 hover:text-blue-300"
          }`}
          title="My Profile"
        >
            <span className="w-7 h-7 rounded-full bg-[#334155] flex items-center justify-center text-base select-none">
            {avatar ?? user.name.charAt(0).toUpperCase()}
          </span>
          <span className="hidden sm:inline">{user.name}</span>
        </Link>
        <button
          onClick={logout}
          className="p-1.5 text-slate-300 hover:text-white hover:bg-[#334155] rounded-lg transition cursor-pointer"
          title="Logout"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
            <polyline points="16 17 21 12 16 7"/>
            <line x1="21" y1="12" x2="9" y2="12"/>
          </svg>
        </button>
      </div>
    </nav>
  );
}

