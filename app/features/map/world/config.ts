// Real-world map endpoints. Defaults are free, key-less public services; self-hosters can point
// them at their own tile server (TileJSON URL or an XYZ template containing {z}/{x}/{y}).
const env = ((import.meta as any).env ?? {}) as Record<string, string | undefined>;

/** OpenMapTiles-schema vector tiles: a TileJSON URL or an XYZ `.../{z}/{x}/{y}.pbf` template. */
export const TILES_URL = env.VITE_MAP_TILES_URL || "https://tiles.openfreemap.org/planet";

/** Glyph (font) PBFs for map labels; must contain `{fontstack}` and `{range}`. */
export const GLYPHS_URL = env.VITE_MAP_GLYPHS_URL || "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";

/** Terrarium-encoded elevation tiles for hillshading (`off` disables hillshade). */
export const DEM_URL =
  env.VITE_MAP_DEM_URL === "off" ? "" : env.VITE_MAP_DEM_URL || "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

/** Photon-compatible geocoder (`/api/?q=`). */
export const GEOCODER_URL = env.VITE_MAP_GEOCODER_URL || "https://photon.komoot.io/api/";

/** Font stacks available on the glyph server (OpenFreeMap ships Noto Sans Regular / Bold / Italic). */
export const FONTS = {
  regular: env.VITE_MAP_FONT_REGULAR || "Noto Sans Regular",
  bold: env.VITE_MAP_FONT_BOLD || "Noto Sans Bold",
  italic: env.VITE_MAP_FONT_ITALIC || "Noto Sans Italic",
} as const;

/** MapLibre protocol for glyphs rendered in the browser (see pixelFont.ts). */
export const GLYPHS_PROTOCOL = "tl-glyphs";
/** Glyph URL of styles using the pixel font: pixel stacks are generated locally, others proxied to GLYPHS_URL. */
export const PIXEL_GLYPHS_URL = `${GLYPHS_PROTOCOL}://{fontstack}/{range}`;
/** Font stack served by that protocol (bundled Pixelify Sans). */
export const PIXEL_FONT = "LF Pixel Regular";

export const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

export const DEM_ATTRIBUTION = 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Mapzen / AWS Open Data</a>';
