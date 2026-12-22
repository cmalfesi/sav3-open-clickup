/** Only HTTP(S) destinations can become clickable Website field links. */
export function websiteHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || /[\s\u0000-\u001f\u007f]/u.test(text)) return null;
  const explicitScheme = /^[a-z][a-z\d+.-]*:/i.test(text);
  if (explicitScheme && !/^https?:\/\//i.test(text)) return null;
  if (text.startsWith("//")) return null;
  try {
    const url = new URL(explicitScheme ? text : `https://${text}`);
    if (!url.hostname || url.username || url.password) return null;
    if (!explicitScheme && !url.hostname.includes(".") && url.hostname !== "localhost") return null;
    return url.href;
  } catch {
    return null;
  }
}
