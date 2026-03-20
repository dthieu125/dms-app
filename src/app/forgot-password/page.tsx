"use client";

import { useState } from "react";
import Link from "next/link";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [devUrl, setDevUrl] = useState<string | null>(null);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        const j = await res.json();
        setDevUrl(j.data?.devResetUrl ?? null);
        setSent(true);
      } else {
        const j = await res.json();
        setError(j.message ?? "Something went wrong");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-60px)] px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        {/* Logo */}
        <div className="flex items-center gap-3 mb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/app_ico.svg" alt="DMS" className="h-20 w-auto" />
        </div>
        <div className="text-center">
            <h1 className="text-xl font-bold text-slate-800 mb-1">Reset password</h1>
            <p className="text-slate-500 text-sm mb-6">
            Enter your email and we&apos;ll send a reset link.
            </p>
        </div>

        {sent ? (
          <div>
            <div className="bg-green-50 border border-green-200 text-green-700 rounded-lg px-4 py-4 text-sm">
              <p className="font-medium mb-1">Check your inbox</p>
              <p>If that email is registered, a password reset link has been sent (valid for 1 hour).</p>
            </div>
            {devUrl && (
              <div className="mt-3 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm">
                <p className="font-semibold text-amber-700 mb-1">⚠️ Dev mode — SMTP not configured</p>
                <p className="text-amber-600 mb-2 text-xs">No email was sent. Use this link directly to reset the password:</p>
                <a
                  href={devUrl}
                  className="text-blue-700 underline break-all text-xs font-mono"
                >
                  {devUrl}
                </a>
                <p className="text-amber-500 text-xs mt-2">
                  Configure <code className="bg-amber-100 px-1 rounded">SMTP_HOST</code> in <code className="bg-amber-100 px-1 rounded">.env</code> to send real emails.
                </p>
              </div>
            )}
          </div>
        ) : (
          <>
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
                {error}
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="you@company.com"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-medium rounded-lg py-2.5 text-sm transition cursor-pointer"
              >
                {loading ? "Sending…" : "Send reset link"}
              </button>
            </form>
          </>
        )}

        <p className="text-center text-sm text-slate-500 mt-6">
          <Link href="/login" className="text-blue-600 hover:underline">← Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
