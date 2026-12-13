import nodemailer from 'nodemailer';
import { Notification } from '../models/index.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

let mailTransporter = null;
function getMailTransporter() {
  if (!env.notification.smtpHost) return null;
  if (!mailTransporter) {
    mailTransporter = nodemailer.createTransport({
      host: env.notification.smtpHost,
      port: env.notification.smtpPort,
      secure: env.notification.smtpPort === 465,
      auth: env.notification.smtpUser
        ? { user: env.notification.smtpUser, pass: env.notification.smtpPass }
        : undefined,
    });
  }
  return mailTransporter;
}

/**
 * Mengirim e-tiket via Email (SMTP / fallback log dev) dan WhatsApp (adapter / fallback log dev),
 * lalu mencatat riwayatnya di tabel `notifications`.
 */
export async function sendETicketNotifications({ order, event, tickets, guestAccessToken = null }) {
  const ticketUrl = guestAccessToken
    ? `${env.clientUrl}/checkout/order/${order.order_number}?token=${guestAccessToken}`
    : `${env.clientUrl}/my-tickets`;

  const ticketCodes = tickets.map((t) => t.ticket_code).join(', ');
  const emailSubject = `[${env.appName}] E-Tiket Anda untuk ${event.title} (${order.order_number})`;
  const emailBody = `Halo ${order.buyer_name},\n\nPembayaran pesanan ${order.order_number} berhasil!\nEvent: ${event.title}\nKode Tiket: ${ticketCodes}\nLihat QR Dinamis & unduh PDF: ${ticketUrl}\n\nTerima kasih,\nTim ${env.appName}`;

  // 1. Kirim Email
  let emailStatus = 'sent';
  let emailError = null;
  try {
    const transporter = getMailTransporter();
    if (transporter) {
      await transporter.sendMail({
        from: env.notification.smtpFrom,
        to: order.buyer_email,
        subject: emailSubject,
        text: emailBody,
      });
    } else {
      logger.info(`[EMAIL FALLBACK] E-Tiket ke ${order.buyer_email}`, {
        orderNumber: order.order_number,
        ticketCodes,
      });
    }
  } catch (err) {
    emailStatus = 'failed';
    emailError = err.message;
  }

  await Notification.create({
    tenant_id: order.tenant_id,
    user_id: order.user_id || null,
    order_id: order.id,
    channel: 'email',
    recipient: order.buyer_email,
    template_code: 'e_ticket_issued',
    subject: emailSubject,
    payload_json: JSON.stringify({ ticketCodes, ticketUrl }),
    status: emailStatus,
    error_message: emailError,
    sent_at: emailStatus === 'sent' ? new Date() : null,
  });

  // 2. Kirim WhatsApp (Adapter siap hubungkan Fonnte / Qontak / WA Cloud API)
  const waMessage = `*${env.appName} E-Tiket*\nHalo ${order.buyer_name}, tiket Anda untuk *${event.title}* sudah terbit!\nNo. Pesanan: ${order.order_number}\nTiket: ${ticketCodes}\nBuka e-tiket & QR Dinamis: ${ticketUrl}`;

  logger.info(`[WHATSAPP ${env.notification.whatsappProvider.toUpperCase()}] Ke ${order.buyer_phone}`, {
    orderNumber: order.order_number,
    preview: waMessage.slice(0, 120),
  });

  await Notification.create({
    tenant_id: order.tenant_id,
    user_id: order.user_id || null,
    order_id: order.id,
    channel: 'whatsapp',
    recipient: order.buyer_phone,
    template_code: 'e_ticket_issued',
    subject: null,
    payload_json: JSON.stringify({ message: waMessage }),
    status: 'sent',
    sent_at: new Date(),
  });
}
