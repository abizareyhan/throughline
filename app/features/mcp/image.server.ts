// Image dimensions from file headers (PNG, GIF, WebP, JPEG, SVG) — map backgrounds need pixel sizes.
import { eq } from "drizzle-orm";
import { db, schema } from "~/lib/db.server";
import { storage } from "~/lib/storage.server";

export function imageSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf.toString("ascii", 0, 3) === "GIF") return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") {
      const b = buf.readUInt32LE(21);
      return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8X") return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = buf[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xff) {
        i += marker === 0xff ? 1 : 2;
        continue;
      }
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      i += 2 + buf.readUInt16BE(i + 2);
    }
    return null;
  }
  const head = buf.toString("utf8", 0, Math.min(buf.length, 8192));
  const tag = /<svg\b[^>]*>/i.exec(head)?.[0];
  if (tag) {
    const num = (a: string) => {
      const m = new RegExp(`(?:^|\\s)${a}\\s*=\\s*["']?([\\d.]+)(?:px)?["']?`, "i").exec(tag);
      return m ? Number(m[1]) : null;
    };
    const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(tag);
    const w = num("width") ?? (vb ? Number(vb[1]) : null);
    const h = num("height") ?? (vb ? Number(vb[2]) : null);
    if (w && h) return { width: Math.round(w), height: Math.round(h) };
  }
  return null;
}

/** Size of an uploaded image served at /media/<id> (null when unknown). */
export async function mediaImageSize(url: string) {
  const id = /\/media\/([a-z0-9]+)/.exec(url)?.[1];
  if (!id) return null;
  const row = await db.query.media.findFirst({ where: eq(schema.media.id, id) });
  if (!row) return null;
  if (row.width && row.height) return { width: row.width, height: row.height };
  const head = await storage.head(row.path, 256 * 1024).catch(() => null);
  return head ? imageSize(head) : null;
}
