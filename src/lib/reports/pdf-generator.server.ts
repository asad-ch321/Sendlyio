import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type CampaignReportData = {
  campaignName: string;
  generatedAt: string;
  rangeLabel: string;
  totals: {
    sent: number;
    delivered: number;
    opened: number;
    clicked: number;
    replied: number;
    bounced: number;
    unsubscribed: number;
  };
  rates: {
    openRate: number;
    replyRate: number;
    bounceRate: number;
    clickRate: number;
  };
  topReplies: Array<{ from: string; snippet: string; receivedAt: string }>;
  deliverability: {
    bounceRate: number;
    spamRate: number;
    healthScore: number;
    note: string;
  };
};

export async function buildCampaignReportPdf(d: CampaignReportData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]); // US Letter
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const margin = 48;
  let y = 792 - margin;
  const primary = rgb(0.23, 0.51, 0.96);
  const text = rgb(0.1, 0.1, 0.15);
  const muted = rgb(0.45, 0.45, 0.5);

  const draw = (s: string, opts: { size?: number; b?: boolean; color?: any; x?: number } = {}) => {
    page.drawText(s, {
      x: opts.x ?? margin,
      y,
      size: opts.size ?? 11,
      font: opts.b ? bold : font,
      color: opts.color ?? text,
    });
  };

  // Header
  draw("Campaign Report", { size: 22, b: true, color: primary });
  y -= 28;
  draw(d.campaignName, { size: 14, b: true });
  y -= 16;
  draw(`${d.rangeLabel}  ·  Generated ${new Date(d.generatedAt).toLocaleString()}`, {
    size: 9,
    color: muted,
  });
  y -= 28;

  // Divider
  page.drawLine({
    start: { x: margin, y },
    end: { x: 612 - margin, y },
    thickness: 0.5,
    color: rgb(0.85, 0.85, 0.9),
  });
  y -= 22;

  // Totals grid
  draw("Performance", { size: 13, b: true });
  y -= 18;
  const rows = [
    ["Sent", d.totals.sent.toLocaleString(), "Open rate", `${d.rates.openRate.toFixed(1)}%`],
    ["Delivered", d.totals.delivered.toLocaleString(), "Reply rate", `${d.rates.replyRate.toFixed(1)}%`],
    ["Opened", d.totals.opened.toLocaleString(), "Click rate", `${d.rates.clickRate.toFixed(1)}%`],
    ["Replied", d.totals.replied.toLocaleString(), "Bounce rate", `${d.rates.bounceRate.toFixed(1)}%`],
    ["Bounced", d.totals.bounced.toLocaleString(), "Clicked", d.totals.clicked.toLocaleString()],
    ["Unsubscribed", d.totals.unsubscribed.toLocaleString(), "", ""],
  ];
  for (const r of rows) {
    draw(r[0], { size: 10, color: muted });
    draw(r[1], { size: 11, b: true, x: margin + 110 });
    if (r[2]) {
      draw(r[2], { size: 10, color: muted, x: margin + 260 });
      draw(r[3], { size: 11, b: true, x: margin + 370 });
    }
    y -= 16;
  }
  y -= 14;

  // Deliverability
  draw("Deliverability", { size: 13, b: true });
  y -= 18;
  draw(`Bounce rate: ${(d.deliverability.bounceRate * 100).toFixed(2)}%`, { size: 10 });
  y -= 14;
  draw(`Spam rate: ${(d.deliverability.spamRate * 100).toFixed(2)}%`, { size: 10 });
  y -= 14;
  draw(`Mailbox health score: ${d.deliverability.healthScore}/100`, { size: 10 });
  y -= 14;
  draw(d.deliverability.note, { size: 9, color: muted });
  y -= 24;

  // Top replies
  draw("Top replies", { size: 13, b: true });
  y -= 18;
  if (d.topReplies.length === 0) {
    draw("No replies in this period.", { size: 10, color: muted });
    y -= 14;
  } else {
    for (const r of d.topReplies) {
      if (y < 80) {
        // simple overflow guard — one page max for V1
        break;
      }
      draw(`${r.from}  ·  ${new Date(r.receivedAt).toLocaleDateString()}`, {
        size: 9,
        color: muted,
      });
      y -= 12;
      const snippet = (r.snippet ?? "").slice(0, 180);
      // simple wrap at 90 chars
      const lines: string[] = [];
      let rest = snippet;
      while (rest.length > 90) {
        const cut = rest.lastIndexOf(" ", 90);
        const idx = cut > 40 ? cut : 90;
        lines.push(rest.slice(0, idx));
        rest = rest.slice(idx).trimStart();
      }
      if (rest) lines.push(rest);
      for (const ln of lines) {
        draw(ln, { size: 10 });
        y -= 13;
      }
      y -= 6;
    }
  }

  // Footer
  page.drawText("Sendly · sendlyio.com", {
    x: margin,
    y: 30,
    size: 8,
    font,
    color: muted,
  });

  return pdf.save();
}
