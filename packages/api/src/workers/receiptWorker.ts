import { Redis } from "ioredis";
import { Resend } from "resend";
import type { FastifyBaseLogger } from "fastify";
import { config } from "../config.js";
import { query, queryOne } from "../lib/db.js";
import { renderReceiptEmail, type ReceiptEmailData } from "../templates/receipt.js";

const QUEUE_KEY = "receipts:queue";
const BLPOP_TIMEOUT_SECONDS = 2;
const MAX_RETRIES = 3;

interface ReceiptJob {
  sessionId: string;
  receiptId: string;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Exponential backoff: 1s, 2s, 4s. */
const backoffMs = (attempt: number) => 2 ** attempt * 500;

/**
 * Gather everything the receipt email needs: the receipt totals, the guest and
 * outlet/brand details, and the itemised lines for the session.
 */
async function fetchReceiptData(
  receiptId: string,
): Promise<{ data: ReceiptEmailData; sessionId: string; emailSent: boolean } | null> {
  const r = await queryOne<{
    session_id: string;
    subtotal: string;
    gst_rate: string;
    gst_amount: string;
    total: string;
    payment_method: string | null;
    email_sent: boolean;
    created_at: string;
    brand_name: string;
    logo_url: string | null;
    outlet_name: string;
    outlet_address: string | null;
    gstin: string | null;
    table_number: string;
    guest_name: string | null;
    guest_email: string | null;
  }>(
    `SELECT r.session_id, r.subtotal, r.gst_rate, r.gst_amount, r.total,
            r.payment_method, r.email_sent, r.created_at,
            tn.name AS brand_name, tn.logo_url,
            o.name AS outlet_name, o.address AS outlet_address, o.gstin,
            t.table_number,
            g.name AS guest_name, g.email AS guest_email
       FROM receipts r
       JOIN sessions s ON s.id = r.session_id
       JOIN outlets o ON o.id = r.outlet_id
       JOIN tenants tn ON tn.id = o.tenant_id
       JOIN tables t ON t.id = s.table_id
       LEFT JOIN guests g ON g.id = s.guest_id
      WHERE r.id = $1`,
    [receiptId],
  );
  if (!r) return null;

  const items = await query<{ name: string; quantity: number; unit_price: string }>(
    `SELECT mi.name, oi.quantity, oi.unit_price
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN menu_items mi ON mi.id = oi.menu_item_id
      WHERE o.session_id = $1 AND o.status <> 'cancelled'
      ORDER BY mi.name ASC`,
    [r.session_id],
  );

  const data: ReceiptEmailData = {
    brandName: r.brand_name,
    logoUrl: r.logo_url,
    outletName: r.outlet_name,
    outletAddress: r.outlet_address,
    gstin: r.gstin,
    tableNumber: r.table_number,
    guestName: r.guest_name,
    guestEmail: r.guest_email ?? "",
    createdAt: r.created_at,
    items: items.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      unitPrice: Number(i.unit_price),
    })),
    subtotal: Number(r.subtotal),
    gstRate: Number(r.gst_rate),
    gstAmount: Number(r.gst_amount),
    total: Number(r.total),
    paymentMethod: r.payment_method,
  };
  return { data, sessionId: r.session_id, emailSent: r.email_sent };
}

async function processJob(
  job: ReceiptJob,
  resend: Resend,
  log: FastifyBaseLogger,
): Promise<void> {
  const result = await fetchReceiptData(job.receiptId);
  if (!result) {
    log.error({ receiptId: job.receiptId }, "[receiptWorker] receipt not found");
    return;
  }
  if (result.emailSent) {
    log.info({ receiptId: job.receiptId }, "[receiptWorker] already sent, skipping");
    return;
  }
  if (!result.data.guestEmail) {
    log.warn({ receiptId: job.receiptId }, "[receiptWorker] no guest email, skipping");
    return;
  }

  const { subject, html, text } = renderReceiptEmail(result.data);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const { error } = await resend.emails.send({
        from: config.receiptFromEmail,
        to: result.data.guestEmail,
        subject,
        html,
        text,
      });
      if (error) throw new Error(error.message);

      await query(`UPDATE receipts SET email_sent = true WHERE id = $1`, [job.receiptId]);
      log.info({ receiptId: job.receiptId }, "[receiptWorker] receipt email sent");
      return;
    } catch (err) {
      log.error(
        { err, attempt, receiptId: job.receiptId },
        "[receiptWorker] send failed",
      );
      if (attempt < MAX_RETRIES) await sleep(backoffMs(attempt));
    }
  }
  log.error({ receiptId: job.receiptId }, "[receiptWorker] giving up after retries");
}

export interface ReceiptWorker {
  stop: () => Promise<void>;
}

/**
 * Start the receipt email worker. Polls `receipts:queue` with BLPOP (2s) on a
 * dedicated blocking Redis connection and processes one job at a time.
 */
export function startReceiptWorker(log: FastifyBaseLogger): ReceiptWorker {
  let running = true;
  // BLPOP needs its own connection; maxRetriesPerRequest must be null for blocking cmds.
  const client = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
  client.on("error", (err) => log.error({ err }, "[receiptWorker] redis error"));

  const resend = config.resendApiKey ? new Resend(config.resendApiKey) : null;
  if (!resend) {
    log.warn("[receiptWorker] RESEND_API_KEY not set — jobs will be drained without sending email");
  }

  const loop = async (): Promise<void> => {
    log.info("[receiptWorker] started");
    while (running) {
      try {
        const popped = await client.blpop(QUEUE_KEY, BLPOP_TIMEOUT_SECONDS);
        if (!popped) continue; // timeout — poll again
        const [, raw] = popped;

        let job: ReceiptJob;
        try {
          job = JSON.parse(raw) as ReceiptJob;
        } catch {
          log.error({ raw }, "[receiptWorker] malformed job, dropping");
          continue;
        }

        if (!resend) {
          log.warn({ receiptId: job.receiptId }, "[receiptWorker] email disabled, draining job");
          continue;
        }
        await processJob(job, resend, log);
      } catch (err) {
        if (!running) break;
        log.error({ err }, "[receiptWorker] loop error");
        await sleep(1000); // avoid a hot loop on persistent failure
      }
    }
    log.info("[receiptWorker] stopped");
  };

  void loop();

  return {
    stop: async () => {
      running = false;
      await client.quit();
    },
  };
}
