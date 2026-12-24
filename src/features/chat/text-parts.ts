export interface TextPart {
  text: string;
  /** Set for a link that is safe to open. */
  url: string | null;
}

const LINK = /https:\/\/[^\s<>"]+/gi;

/** "https://bank.example@evil.example" looks like the bank and opens the other one. */
function isHonest(link: string): boolean {
  try {
    const url = new URL(link);
    return !url.username && !url.password && url.hostname.includes('.');
  } catch {
    return false;
  }
}

/** The full stop or bracket after a link belongs to the sentence around it. */
function withoutPunctuation(link: string): string {
  const trimmed = link.replace(/[.,!?;:']+$/, '');
  return trimmed.endsWith(')') && !trimmed.includes('(') ? trimmed.slice(0, -1) : trimmed;
}

/** Splits a message so that its https links can be opened. Every other kind of link stays text. */
export function textParts(body: string): TextPart[] {
  const parts: TextPart[] = [];
  let end = 0;
  for (const match of body.matchAll(LINK)) {
    const link = withoutPunctuation(match[0]);
    if (!isHonest(link)) continue;
    if (match.index > end) parts.push({ text: body.slice(end, match.index), url: null });
    parts.push({ text: link, url: link });
    end = match.index + link.length;
  }
  if (end < body.length) parts.push({ text: body.slice(end), url: null });
  return parts;
}
