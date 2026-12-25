const URL_RE = /https?:\/\/[^\s]+/gi;

function weightFor(code: number): number {
  if (
    (code >= 0 && code <= 4351) ||
    (code >= 8192 && code <= 8205) ||
    (code >= 8208 && code <= 8223) ||
    (code >= 8242 && code <= 8247)
  ) {
    return 1;
  }
  return 2;
}

export function graphemeLength(text: string): number {
  return [...text].length;
}

export function xWeightedLength(text: string): number {
  let length = 0;
  const urls = text.match(URL_RE) ?? [];
  let rest = text;
  for (const url of urls) {
    rest = rest.replace(url, "");
    length += 23;
  }
  for (const char of rest) {
    length += weightFor(char.codePointAt(0) ?? 0);
  }
  return length;
}

export function xSearchUrl(query: string): string {
  return `https://x.com/search?q=${encodeURIComponent(query)}&f=live`;
}

export function xIntentUrl(text: string): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
}

export function toggleHashtag(text: string, tag: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`, "g");
  if (pattern.test(text)) {
    return text
      .replace(pattern, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
  }
  const trimmed = text.trimEnd();
  return trimmed === "" ? tag : `${trimmed} ${tag}`;
}

export function hasHashtag(text: string, tag: string): boolean {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`).test(text);
}
