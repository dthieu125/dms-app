"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useEffect, useState } from "react";

export function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [avatar, setAvatar] = useState<string | null>(null);

  useEffect(() => {
    setAvatar(localStorage.getItem("dms_avatar"));
    const handler = () => setAvatar(localStorage.getItem("dms_avatar"));
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, []);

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
    <nav className="bg-slate-800 text-white px-6 py-3 flex items-center justify-between shadow-md sticky top-0 z-50">
      <div className="flex items-center gap-6">
        <Link href="/projects" className="text-lg font-bold tracking-tight">
          DMS
        </Link>
        {navLink("/projects", "Projects")}
        {navLink("/customers", "Customers")}
      </div>

      <div className="flex items-center gap-4">
        <Link
          href="/profile"
          className={`flex items-center gap-2 text-sm transition ${
            pathname.startsWith("/profile") ? "text-blue-300 font-medium" : "text-slate-300 hover:text-blue-300"
          }`}
          title="My Profile"
        >
          <span className="w-7 h-7 rounded-full bg-slate-700 flex items-center justify-center text-base select-none">
            {avatar ?? user.name.charAt(0).toUpperCase()}
          </span>
          <span className="hidden sm:inline">{user.name}</span>
        </Link>
        <button
          onClick={logout}
          className="text-sm bg-slate-700 hover:bg-slate-600 px-3 py-1.5 rounded-md transition"
        >
          Logout
        </button>
      </div>
    </nav>
  );
}

