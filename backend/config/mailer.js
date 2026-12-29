const nodemailer = require('nodemailer');

let transporter = null;

function initMailer() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    console.warn('[Nodemailer] SMTP credentials not configured in backend/.env — email sending disabled until configured.');
    return null;
  }

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS
    }
  });

  console.log('[Nodemailer] SMTP transporter ready');
  return transporter;
}

async function sendEmail({ to, subject, html, text }) {
  if (!transporter || !to) {
    return { sent: false, skipped: true, reason: 'SMTP not configured or missing recipient' };
  }

  const fromName = process.env.SMTP_FROM_NAME || 'SabziBazar AI';
  const fromEmail = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER;

  try {
    const info = await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject,
      text: text || '',
      html
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.warn('[Nodemailer] Email send warning:', err.message);
    return { sent: false, error: err.message };
  }
}

module.exports = {
  initMailer,
  sendEmail
};
