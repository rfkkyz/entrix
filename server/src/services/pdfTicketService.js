import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { buildSignedStaticQr } from '../utils/qrCrypto.js';
import { env } from '../config/env.js';

/**
 * Menghasilkan buffer PDF E-Ticket untuk satu tiket individual.
 * Menggunakan QR statis bertanda tangan HMAC sebagai fallback cetak/PDF.
 */
export async function generateTicketPdfBuffer({ ticket, event, ticketType, order }) {
  const { qrString } = buildSignedStaticQr({
    ticketCode: ticket.ticket_code,
    eventId: ticket.event_id,
  });

  const qrPngBuffer = await QRCode.toBuffer(qrString, {
    width: 240,
    margin: 1,
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A5', margin: 36 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header brand
    doc.rect(0, 0, doc.page.width, 72).fill('#4F46E5');
    doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text(env.appName, 36, 22);
    doc.fontSize(10).font('Helvetica').text('E-TIKET RESMI • JANGAN BAGIKAN QR INI', 36, 46);

    doc.moveDown(2.5);
    doc.fillColor('#0F172A').fontSize(16).font('Helvetica-Bold').text(event.title, 36, 95);

    const firstSession = event.sessions?.[0];
    const dateText = firstSession
      ? new Intl.DateTimeFormat('id-ID', {
          dateStyle: 'full',
          timeStyle: 'short',
          timeZone: event.timezone || 'Asia/Jakarta',
        }).format(new Date(firstSession.start_at))
      : 'Jadwal menyusul';

    const venueText =
      event.event_format === 'online'
        ? 'Online Event (Streaming)'
        : [event.venue?.name, event.venue?.city].filter(Boolean).join(', ') || 'Indonesia';

    doc.fontSize(10).font('Helvetica').fillColor('#475569');
    doc.text(`Jadwal: ${dateText} (${event.timezone || 'Asia/Jakarta'})`, 36, 130);
    doc.text(`Lokasi: ${venueText}`, 36, 146);

    // Kotak detail pemegang & kategori tiket
    doc.roundedRect(36, 175, doc.page.width - 72, 115, 8).stroke('#CBD5E1');
    doc.fillColor('#64748B').fontSize(9).text('KATEGORI TIKET', 50, 188);
    doc.fillColor('#0F172A').fontSize(12).font('Helvetica-Bold').text(ticketType?.name || 'Tiket', 50, 200);

    doc.fillColor('#64748B').fontSize(9).font('Helvetica').text('PEMEGANG TIKET', 50, 226);
    doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text(ticket.holder_name, 50, 238);
    doc.fillColor('#475569').fontSize(9).font('Helvetica').text(ticket.holder_email, 50, 253);

    doc.fillColor('#64748B').fontSize(9).text(`KODE TIKET: ${ticket.ticket_code}`, 50, 272);
    if (order?.order_number) {
      doc.text(`NO. PESANAN: ${order.order_number}`, 220, 272);
    }

    // QR Code
    doc.image(qrPngBuffer, (doc.page.width - 170) / 2, 315, { width: 170 });
    doc
      .fillColor('#64748B')
      .fontSize(8)
      .text(
        'Untuk keamanan maksimal anti-screenshot, gunakan QR Dinamis pada halaman Tiket Saya di web/aplikasi.',
        36,
        500,
        { align: 'center', width: doc.page.width - 72 }
      );

    doc.end();
  });
}
