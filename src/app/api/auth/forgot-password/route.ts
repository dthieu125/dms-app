import { prisma } from "@/lib/prisma";
import { SignJWT } from "jose";
import nodemailer from "nodemailer";
import { ok, err } from "@/lib/apiResponse";

const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET ?? "change-me-in-production");
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export async function POST(req: Request) {
  try {
    const { email } = await req.json();
    if (!email || typeof email !== "string") {
      return err("Email is required", 400);
    }

    // Always return success to avoid email enumeration
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
    if (!user) {
      return ok({ message: "If that email exists, a reset link has been sent." });
    }

    // Build a stateless reset token: payload includes last-8 chars of hash so it invalidates after reset
    const token = await new SignJWT({
      sub: String(user.id),
      action: "reset",
      ph: user.passwordHash.slice(-8),
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .setIssuedAt()
      .sign(JWT_SECRET);

    const resetUrl = `${APP_URL}/reset-password?token=${token}`;

    // Send email if SMTP is configured; otherwise log to console (dev mode)
    const smtpHost = process.env.SMTP_HOST;
    if (smtpHost) {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number(process.env.SMTP_PORT ?? 587),
        secure: process.env.SMTP_SECURE === "true",
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });

      await transporter.sendMail({
        from: process.env.SMTP_FROM ?? `DMS <no-reply@dms.app>`,
        to: user.email,
        subject: "Reset your DMS password",
        html: `
          <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px;border:1px solid #e2e8f0;border-radius:12px;">
            <h2 style="margin-bottom:8px;color:#1e293b;">Reset your password</h2>
            <p style="color:#475569;margin-bottom:24px;">Hi ${user.name}, click the button below to reset your DMS password. This link is valid for <strong>1 hour</strong>.</p>
            <a href="${resetUrl}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:600;font-size:15px;">Reset Password</a>
            <p style="color:#94a3b8;font-size:12px;margin-top:24px;">If you didn't request this, you can safely ignore this email.</p>
          </div>
        `,
      });

      return ok({ message: "If that email exists, a reset link has been sent." });
    } else {
      // No SMTP configured — dev mode: return the link directly so it can be shown in the UI
      console.log(`[DMS] Password reset link for ${user.email}: ${resetUrl}`);
      return ok({
        message: "If that email exists, a reset link has been sent.",
        // Only returned when SMTP is not configured (dev mode)
        devResetUrl: process.env.NODE_ENV !== "production" ? resetUrl : undefined,
      });
    }
  } catch (err_) {
    console.error("forgot-password error:", err_);
    return err("Internal server error", 500);
  }
}
