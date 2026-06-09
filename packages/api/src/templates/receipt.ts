/**
 * Receipt email template — produces an HTML body and a plain-text fallback.
 */

export interface ReceiptEmailItem {
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface ReceiptEmailData {
  brandName: string;
  logoUrl: string | null;
  outletName: string;
  outletAddress: string | null;
  gstin: string | null;
  tableNumber: string;
  guestName: string | null;
  guestEmail: string;
  createdAt: string; // ISO timestamp
  items: ReceiptEmailItem[];
  subtotal: number;
  gstRate: number;
  gstAmount: number;
  total: number;
  paymentMethod: string | null;
}

function inr(n: number): string {
  return `₹${n.toFixed(2)}`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-IN", {
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(d);
  return { date, time };
}

export function renderReceiptEmail(data: ReceiptEmailData): {
  subject: string;
  html: string;
  text: string;
} {
  const { date, time } = formatDate(data.createdAt);
  const guest = data.guestName?.trim() || "Guest";
  const subject = `Your receipt from ${data.brandName} — Table ${data.tableNumber}`;

  // ---- HTML ----
  const itemRows = data.items
    .map((it) => {
      const lineTotal = it.quantity * it.unitPrice;
      return `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">${escapeHtml(it.name)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:center;">${it.quantity}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;">${inr(it.unitPrice)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;">${inr(lineTotal)}</td>
      </tr>`;
    })
    .join("");

  const logo = data.logoUrl
    ? `<img src="${escapeHtml(data.logoUrl)}" alt="${escapeHtml(data.brandName)}" width="64" height="64" style="border-radius:8px;display:block;margin:0 auto 12px;" />`
    : "";

  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#f5f5f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a;">
    <div style="max-width:560px;margin:0 auto;padding:24px;">
      <div style="background:#fff;border-radius:12px;padding:28px;">
        <div style="text-align:center;">
          ${logo}
          <h1 style="margin:0;font-size:20px;color:#f97316;">${escapeHtml(data.brandName)}</h1>
          <p style="margin:4px 0 0;color:#666;font-size:13px;">${escapeHtml(data.outletName)}</p>
        </div>

        <h2 style="font-size:18px;margin:24px 0 4px;">Thank you, ${escapeHtml(guest)}!</h2>
        <p style="margin:0 0 16px;color:#666;font-size:13px;">
          Table ${escapeHtml(data.tableNumber)} &middot; ${escapeHtml(date)} at ${escapeHtml(time)}
        </p>

        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <thead>
            <tr style="color:#888;font-size:12px;text-transform:uppercase;">
              <th style="text-align:left;padding-bottom:6px;">Item</th>
              <th style="text-align:center;padding-bottom:6px;">Qty</th>
              <th style="text-align:right;padding-bottom:6px;">Price</th>
              <th style="text-align:right;padding-bottom:6px;">Total</th>
            </tr>
          </thead>
          <tbody>${itemRows}</tbody>
        </table>

        <table style="width:100%;margin-top:16px;font-size:14px;">
          <tr>
            <td style="padding:4px 0;color:#666;">Subtotal</td>
            <td style="padding:4px 0;text-align:right;">${inr(data.subtotal)}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;color:#666;">GST (${data.gstRate}%)</td>
            <td style="padding:4px 0;text-align:right;">${inr(data.gstAmount)}</td>
          </tr>
          <tr>
            <td style="padding:8px 0 0;font-weight:bold;font-size:16px;border-top:2px solid #1a1a1a;">Grand Total</td>
            <td style="padding:8px 0 0;text-align:right;font-weight:bold;font-size:16px;border-top:2px solid #1a1a1a;">${inr(data.total)}</td>
          </tr>
        </table>

        <p style="margin:16px 0 0;color:#666;font-size:13px;">
          Paid by ${escapeHtml(data.paymentMethod ?? "—")}${data.gstin ? ` &middot; GSTIN ${escapeHtml(data.gstin)}` : ""}
        </p>
      </div>

      <p style="text-align:center;color:#999;font-size:12px;margin:20px 0 0;">
        Visit us again!${data.outletAddress ? `<br/>${escapeHtml(data.outletAddress)}` : ""}
      </p>
    </div>
  </body>
</html>`;

  // ---- Plain text fallback ----
  const textItems = data.items
    .map(
      (it) =>
        `  ${it.name} x${it.quantity}  ${inr(it.unitPrice)}  =  ${inr(it.quantity * it.unitPrice)}`,
    )
    .join("\n");

  const text = [
    `${data.brandName} — ${data.outletName}`,
    "",
    `Thank you, ${guest}!`,
    `Table ${data.tableNumber} · ${date} at ${time}`,
    "",
    "Items:",
    textItems,
    "",
    `Subtotal:    ${inr(data.subtotal)}`,
    `GST (${data.gstRate}%): ${inr(data.gstAmount)}`,
    `Grand Total: ${inr(data.total)}`,
    "",
    `Paid by ${data.paymentMethod ?? "—"}${data.gstin ? ` · GSTIN ${data.gstin}` : ""}`,
    "",
    `Visit us again!${data.outletAddress ? `\n${data.outletAddress}` : ""}`,
  ].join("\n");

  return { subject, html, text };
}
