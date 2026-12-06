import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

export function isSmtpConfigured(): boolean {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass);
}

export async function sendPasswordResetEmail(toEmail: string, resetUrl: string): Promise<void> {
  if (!isSmtpConfigured()) {
    throw new AppError(
      503,
      'SMTP_NOT_CONFIGURED',
      'Email service is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS in backend/.env.'
    );
  }

  const transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
  });

  await transporter.sendMail({
    from: env.smtpFrom,
    to: toEmail,
    subject: 'Reset your Readly password',
    text: `Reset your Readly password by visiting this link (valid for 1 hour):\n\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; max-width: 480px; margin: 0 auto; color: #1F1D1A;">
        <h2 style="font-size: 20px; margin-bottom: 12px;">Reset your Readly password</h2>
        <p style="line-height: 1.6; color: #4A453E;">Click the button below to choose a new password. This link expires in 1 hour.</p>
        <p style="margin: 24px 0;">
          <a href="${resetUrl}" style="display: inline-block; background: #1F1D1A; color: #FAF8F5; padding: 10px 18px; border-radius: 6px; text-decoration: none; font-weight: 500;">Reset Password</a>
        </p>
        <p style="font-size: 13px; color: #78716C;">If you did not request a password reset, you can safely ignore this email.</p>
      </div>
    `,
  });
}
