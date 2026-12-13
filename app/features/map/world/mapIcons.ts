// Map icons: a lucide glyph on a round colour badge, rasterised on demand for MapLibre style images
// named `tl-icon-<icon>-<hex>` (see labelRules.ts). Browser only — called from the image resolver.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { lucideIcon } from "~/components/ui/Icon";
import { ICON_ID } from "./labelRules";
import type { GeneratedImage } from "./style";

const PX = 2; // rendered at 2× for crisp icons on hi-dpi screens
const SIZE = 26; // badge size in CSS px
const GLYPH = 15;

const lightColor = (hex: string) => {
  const n = parseInt(hex, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.62;
};

export async function renderMapIcon(id: string): Promise<GeneratedImage | null> {
  const m = ICON_ID.exec(id);
  const Cmp = m && lucideIcon(m[1]);
  if (!m || !Cmp) return null;
  const hex = m[2];
  const svg = renderToStaticMarkup(createElement(Cmp, { size: GLYPH, color: lightColor(hex) ? "#1f2937" : "#ffffff", strokeWidth: 2.25 }));
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();

  const W = SIZE * PX;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = W;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(PX, PX);
  const c = SIZE / 2;
  ctx.beginPath();
  ctx.arc(c, c + 0.8, c - 1.4, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c, c, c - 2, 0, Math.PI * 2);
  ctx.fillStyle = `#${hex}`;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.stroke();
  ctx.drawImage(img, c - GLYPH / 2, c - GLYPH / 2, GLYPH, GLYPH);
  const data = ctx.getImageData(0, 0, W, W).data;
  return { width: W, height: W, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), pixelRatio: PX };
}
