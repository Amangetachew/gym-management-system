import React from 'react';
import QRCode from 'qrcode';
import { fmt, fmtDate, fmtDateTime } from '../api.js';

/** Printable receipt (FR-PAY-04, Appendix B layout). */
export function ReceiptSheet({ payment, member, branch }) {
  const s = payment?.subscriptionId || {};
  return (
    <div className="print-sheet" id="receipt-sheet">
      <div className="sheet-title">{branch?.settings?.gymName || branch?.name || 'Gym'} — Receipt</div>
      <div style={{ textAlign: 'center' }} className="muted">{branch?.name || ''}{branch?.address ? ` · ${branch.address}` : ''}</div>
      <table style={{ marginTop: 10 }}>
        <tbody>
          <tr><td>Receipt no.</td><td>{payment.receiptNo || '—'}</td></tr>
          <tr><td>Date and time</td><td>{fmtDateTime(payment.paidAt)}</td></tr>
          <tr><td>Member</td><td>{member?.fullName || ''} ({member?.memberCode || ''})</td></tr>
          <tr><td>Plan and period</td><td>{s.planName || payment.category} {s.startDate ? `${fmtDate(s.startDate)} to ${fmtDate(s.endDate)}` : ''}</td></tr>
          <tr><td>Amount paid</td><td>{fmt(payment.amount)} ETB</td></tr>
          <tr><td>Method</td><td>{payment.method === 'transfer' ? `Transfer${payment.transferReference ? ` (ref ${payment.transferReference})` : ''}` : 'Cash'}</td></tr>
          <tr><td>Category</td><td>{payment.category}</td></tr>
          <tr><td>Received by</td><td>{payment.receivedByName || ''}</td></tr>
        </tbody>
      </table>
      {payment.voided && <p style={{ color: '#b3261e', fontWeight: 700, textAlign: 'center' }}>*** VOIDED — NOT VALID ***<br /><span className="muted">Reason: {payment.voidedReason}</span></p>}
      <p className="muted" style={{ textAlign: 'center', marginTop: 10 }}>{branch?.settings?.receiptFooter || 'Thank you. Please keep this receipt.'}</p>
    </div>
  );
}

/** Printable membership card with QR of the member code (FR-MEM-11). */
export function CardSheet({ member, branch, qrDataUrl }) {
  return (
    <div className="card-visual" id="card-sheet">
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <img className="qr" src={qrDataUrl} alt={`QR ${member.memberCode}`} />
        <div>
          <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{branch?.settings?.gymName || branch?.name || 'Gym'}</div>
          <div>{branch?.name || ''}</div>
          <div style={{ marginTop: 10, fontWeight: 700, fontSize: '1.05rem' }}>{member.fullName}</div>
          <div style={{ fontFamily: 'monospace', fontSize: '1.1rem' }}>{member.memberCode}</div>
        </div>
      </div>
      {member.photoUrl && <img src={`/api/files/${member.photoUrl.split('/').pop()}`} alt="member" style={{ display: 'none' }} />}
    </div>
  );
}

export async function makeQr(text) {
  return QRCode.toDataURL(text, { width: 240, margin: 1 });
}

export function printArea(elementId) {
  // Print only the sheet: move focus by opening a print window with its HTML.
  const el = document.getElementById(elementId);
  if (!el) return;
  const w = window.open('', '_blank', 'width=480,height=640');
  if (!w) { window.print(); return; }
  w.document.write(`<html><head><title>Print</title><style>
    body { font-family: 'Segoe UI', system-ui, sans-serif; color: #17222e; }
    table { border-collapse: collapse; width: 100%; font-size: 13px; }
    td { padding: 3px 2px; border-bottom: 1px dashed #e3e8ee; }
    td:last-child { text-align: right; font-weight: 600; }
    .print-sheet { width: 320px; margin: 10px auto; padding: 16px; border: 1px solid #ccc; border-radius: 8px; font-size: 13px; }
    .sheet-title { text-align: center; font-weight: 800; }
    .card-visual { width: 340px; margin: 10px auto; border-radius: 12px; background: linear-gradient(135deg,#0b5348,#0f6b5c); color:#fff; padding:16px; }
    img.qr { background:#fff; padding:6px; border-radius:8px; width:120px; height:120px; }
    img.avatar { width: 72px; height: 72px; border-radius: 8px; object-fit: cover; }
    .muted { color:#5c6b7a; font-size: 12px; }
  </style></head><body>${el.outerHTML}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => { w.print(); w.close(); }, 300);
}
