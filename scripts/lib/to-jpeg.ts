import sharp from "sharp";

/** Node-only image resize helper for offline seed/asset scripts. */
export async function toJpeg(input: Buffer, o: { max?: number; width?: number; height?: number; quality?: number } = {}) {
  let img = sharp(input, { failOn: "none", limitInputPixels: 268_402_689 }).rotate();
  img =
    o.width && o.height
      ? img.resize(o.width, o.height, { fit: "cover", position: sharp.strategy.attention })
      : img.resize({ width: o.max ?? 1600, height: o.max ?? 1600, fit: "inside", withoutEnlargement: true });
  const { data, info } = await img.flatten({ background: "#ffffff" }).jpeg({ quality: o.quality ?? 82, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
