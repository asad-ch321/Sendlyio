// Realistic short warmup email templates. Subjects + bodies are intentionally
// generic conversational so they look like normal human mail to ISPs.

export type WarmupTemplate = {
  subject: string;
  body: string;
};

const SUBJECTS = [
  "quick question",
  "following up",
  "thanks for yesterday",
  "see you tomorrow?",
  "doc you asked for",
  "got a sec?",
  "small update",
  "next steps",
  "FYI",
  "wrapping up the week",
  "lunch this week?",
  "circling back",
  "draft attached",
  "good to chat",
  "just confirming",
  "have a great weekend",
  "coffee soon?",
  "agenda for tomorrow",
  "notes from the call",
  "checking in",
];

const BODIES = [
  "Hey, just wanted to send a quick note. Hope you're having a good week. Let me know whenever you have a few minutes to catch up.\n\nThanks,",
  "Thanks again for the call earlier — really appreciate the time. I'll put together a short summary and send it over by tomorrow.\n\nCheers,",
  "Quick one — are we still on for tomorrow? Happy to push by an hour if needed. Just let me know what works.\n\nBest,",
  "Sharing a quick update on my end: things are moving forward and I should have more concrete numbers by Friday. Will keep you posted.\n\n",
  "Hope you're doing well. I was thinking about what you mentioned last time — makes a lot of sense. Want to chat through it more this week?\n\n",
  "Sending a small note to say thanks for the intro. I followed up and it sounds promising. Will let you know how it goes.\n\nAppreciate it,",
  "Just confirming I got your message. I'll take a look this afternoon and reply by EOD. Have a good one.\n\n",
  "Heads up — I'm out Thursday afternoon but free most of Friday. Want to grab 20 minutes then? Let me know.\n\n",
  "Following up on our chat. I'd like to keep momentum going on this if you're still keen. No pressure, just checking in.\n\n",
  "Hope your week is off to a good start. I had one small question — nothing urgent, can wait until we catch up next.\n\nThanks,",
  "Wrapping up here for the day. Wanted to drop a quick line to say it was great catching up. Talk soon.\n\n",
  "Sending the doc you asked about. Let me know if anything's unclear and I'll walk you through it.\n\nBest,",
  "Hey — saw your message, thanks for that. Will reply properly tomorrow morning when I'm at my desk.\n\n",
  "Just a quick note to flag I'm aligned with what you proposed. Happy to move forward whenever you're ready.\n\n",
  "Thanks for the patience on this one. I should have an answer for you by mid-week. Will circle back then.\n\n",
];

const SIGNOFFS = ["Cheers", "Thanks", "Best", "Talk soon", "All the best", "Speak soon"];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function firstName(email: string, displayName: string | null): string {
  if (displayName) {
    const f = displayName.split(/\s+/)[0];
    if (f && f.length > 1) return f;
  }
  const local = email.split("@")[0].replace(/[._-]+/g, " ");
  return local.split(" ")[0].charAt(0).toUpperCase() + local.split(" ")[0].slice(1);
}

export function buildWarmupMessage(args: {
  senderEmail: string;
  senderName: string | null;
  recipientEmail: string;
  recipientName: string | null;
}): WarmupTemplate {
  const subject = pick(SUBJECTS);
  const body = pick(BODIES);
  const signoff = pick(SIGNOFFS);
  const greet = `Hi ${firstName(args.recipientEmail, args.recipientName)},\n\n`;
  const from = firstName(args.senderEmail, args.senderName);
  return {
    subject,
    body: `${greet}${body}\n${signoff},\n${from}`,
  };
}
