import type { DateTimezone, MediaKind } from "./types.ts";

export interface FilenameContext {
  site?: string;
  author: string;
  authorName?: string;
  authorId?: string;
  tweetId: string;
  mediaId?: string;
  mediaName: string;
  index?: number;
  type: MediaKind | "banner";
  date?: Date | string | number | null;
  timezone?: DateTimezone;
  width?: number;
  height?: number;
  isSample?: boolean;
  ext: string;
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatDateParts(
  input: Date | string | number | null | undefined,
  timezone: DateTimezone = "utc"
): { date: string; dateCompact: string; time: string; timestamp: string } {
  let d = input instanceof Date ? input : input != null ? new Date(input) : new Date();
  if (Number.isNaN(d.getTime())) {
    d = new Date();
  }
  const useUtc = timezone === "utc";
  const year = useUtc ? d.getUTCFullYear() : d.getFullYear();
  const month = pad2((useUtc ? d.getUTCMonth() : d.getMonth()) + 1);
  const day = pad2(useUtc ? d.getUTCDate() : d.getDate());
  const hour = pad2(useUtc ? d.getUTCHours() : d.getHours());
  const minute = pad2(useUtc ? d.getUTCMinutes() : d.getMinutes());
  const second = pad2(useUtc ? d.getUTCSeconds() : d.getSeconds());

  return {
    date: `${year}.${month}.${day}`,
    dateCompact: `${year}${month}${day}`,
    time: `${hour}${minute}${second}`,
    timestamp: String(Math.floor(d.getTime() / 1000)),
  };
}

export function extensionFromMimeOrUrl(mimeType: string | null | undefined, url?: string): string {
  if (mimeType) {
    const clean = mimeType.split(";")[0].trim().toLowerCase();
    const map: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/jpg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "image/avif": "avif",
      "video/mp4": "mp4",
      "video/webm": "webm",
      "video/quicktime": "mov",
    };
    if (map[clean]) return map[clean];
    const slash = clean.indexOf("/");
    if (slash !== -1 && clean.length > slash + 1) {
      return clean.slice(slash + 1).replace(/[^a-z0-9]/g, "") || "bin";
    }
  }
  if (url) {
    try {
      const u = new URL(url);
      const formatParam = u.searchParams.get("format");
      if (formatParam) {
        return formatParam.toLowerCase() === "jpeg" ? "jpg" : formatParam.toLowerCase();
      }
      const match = u.pathname.match(/\.([a-z0-9]{2,5})$/i);
      if (match) {
        const ext = match[1].toLowerCase();
        return ext === "jpeg" ? "jpg" : ext;
      }
    } catch {
      // ignore invalid url
    }
  }
  return "bin";
}

export function extractMediaNameFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const seg = u.pathname.split("/").filter(Boolean).pop() || "media";
    return seg.replace(/\.[a-z0-9]{2,5}$/i, "") || "media";
  } catch {
    return "media";
  }
}

export function sanitizeFilename(raw: string, maxLength = 180): string {
  // Replace forbidden OS path characters and control chars
  let cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"/\\|?*]/g, "_")
    .replace(/\s+/g, " ")
    .trim();

  // Separate extension to preserve it when clamping length
  const lastDot = cleaned.lastIndexOf(".");
  let stem = lastDot > 0 ? cleaned.slice(0, lastDot) : cleaned;
  const ext = lastDot > 0 ? cleaned.slice(lastDot) : "";

  stem = stem.replace(/[. ]+$/g, "").trim() || "x_media";
  if (WINDOWS_RESERVED.test(stem)) {
    stem = `_${stem}`;
  }

  const maxStemLen = Math.max(24, maxLength - ext.length);
  if (stem.length > maxStemLen) {
    stem = stem.slice(0, maxStemLen).replace(/[. ]+$/g, "");
  }

  return `${stem}${ext}`;
}

export function renderFilename(template: string, ctx: FilenameContext): string {
  const { date, dateCompact, time, timestamp } = formatDateParts(ctx.date, ctx.timezone ?? "utc");
  const typeTag =
    ctx.type === "animated_gif"
      ? "gif"
      : ctx.type === "video"
        ? "vid"
        : ctx.type === "banner"
          ? "bg"
          : "img";

  const replacements: Record<string, string> = {
    site: ctx.site || "x",
    author: (ctx.author || "unknown").replace(/^@/, ""),
    authorName: ctx.authorName || ctx.author || "unknown",
    authorId: ctx.authorId || "unknown",
    tweetId: ctx.tweetId || "0",
    mediaId: ctx.mediaId || ctx.mediaName || "0",
    mediaName: ctx.mediaName || "media",
    index: String(ctx.index ?? 1),
    type: typeTag,
    date,
    dateCompact,
    time,
    timestamp,
    width: ctx.width ? String(ctx.width) : "",
    height: ctx.height ? String(ctx.height) : "",
    sample: ctx.isSample ? "[sample]" : "",
    ext: (ctx.ext || "jpg").replace(/^\./, ""),
  };

  const rendered = template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) => {
    return key in replacements ? replacements[key] : match;
  });

  return sanitizeFilename(rendered);
}
