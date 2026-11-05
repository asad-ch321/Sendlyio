/**
 * Detect bounce / delivery-failure notifications that arrive as inbound messages
 * (Gmail and IMAP). Returns null when the message is a normal reply.
 *
 * We only have subject + snippet to work with (no full body), which is enough
 * for the common Gmail / Postfix / Exchange DSN formats.
 */

export type ParsedBounce = {
  failedRecipient: string | null;
  type: "hard" | "soft";
  reason: string;
};

const BOUNCE_FROM_PATTERNS = [
  /^mailer-daemon@/i,
  /^postmaster@/i,
  /^noreply-dmarc/i,
  /^mail-daemon@/i,
  /-daemon@/i,
];

const BOUNCE_SUBJECT_PATTERNS = [
  /delivery status notification/i,
  /undelivered mail/i,
  /undeliverable/i,
  /mail delivery failed/i,
  /returned mail/i,
  /failure notice/i,
  /delivery has failed/i,
  /could not be delivered/i,
];

const HARD_KEYWORDS = [
  /permanent/i,
  /\b5\.\d\.\d\b/,
  /\b550\b/,
  /\b551\b/,
  /\b553\b/,
  /no such user/i,
  /user unknown/i,
  /address (?:not found|rejected)/i,
  /does not exist/i,
  /recipient (?:not found|rejected)/i,
  /no mailbox/i,
  /account.*disabled/i,
  // Gmail: final failure after retries, or the domain has no mail server.
  /message not delivered/i,
  /(?:couldn.t|could not) be found/i,
  /DNS Error/i,
  /NXDOMAIN/i,
];

const RECIPIENT_PATTERNS = [
  // Gmail: "Your message wasn't delivered to x@y.com because ..."
  /(?:wasn.t|was not|couldn.t be|could not be) delivered to\s+<?([^\s<>]+@[^\s<>]+?)>?(?=[\s,;]|\.(?:\s|$))/i,
  // Gmail: "There was a problem delivering your message to x@y.com."
  /delivering your message to\s+<?([^\s<>]+@[^\s<>]+?)>?(?=[\s,;]|\.(?:\s|$))/i,
  /(?:Final-Recipient|Original-Recipient):\s*(?:rfc822;\s*)?([^\s<>;]+@[^\s<>;]+)/i,
  /to\s+<?([^\s<>]+@[^\s<>]+)>?(?:\s+failed|\s+could not|:?\s+(?:550|551|553))/i,
  /(?:could not be delivered to|delivery to the following recipient[s]? failed):?\s*<?([^\s<>]+@[^\s<>]+)>?/i,
  /<([^\s<>]+@[^\s<>]+)>/,
];

export function parseBounceNotification(args: {
  fromEmail: string;
  subject: string | null;
  snippet: string | null;
}): ParsedBounce | null {
  const from = (args.fromEmail ?? "").toLowerCase().trim();
  const subject = args.subject ?? "";
  const snippet = args.snippet ?? "";

  const fromLooksLikeDaemon = BOUNCE_FROM_PATTERNS.some((re) => re.test(from));
  const subjectLooksLikeBounce = BOUNCE_SUBJECT_PATTERNS.some((re) => re.test(subject));

  if (!fromLooksLikeDaemon && !subjectLooksLikeBounce) return null;

  // Pull failed recipient from subject or snippet.
  const haystack = `${subject}\n${snippet}`;
  let failedRecipient: string | null = null;
  for (const re of RECIPIENT_PATTERNS) {
    const m = haystack.match(re);
    if (m && m[1]) {
      const candidate = m[1].toLowerCase().trim().replace(/[.,;]+$/, "");
      // Skip the daemon address itself.
      if (!BOUNCE_FROM_PATTERNS.some((bre) => bre.test(candidate))) {
        failedRecipient = candidate;
        break;
      }
    }
  }

  const isHard = HARD_KEYWORDS.some((re) => re.test(haystack));
  const reason = (snippet || subject || "delivery failure").slice(0, 300);

  return {
    failedRecipient,
    type: isHard ? "hard" : "soft",
    reason,
  };
}
