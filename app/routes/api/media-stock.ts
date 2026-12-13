// Stock photos + generated avatars for a world's media.
//   GET                                   → { providers, avatarStyles }
//   GET ?provider=&q=&page=&orientation=  → { results (signed), page, hasMore }
//   GET ?avatar=<style>&seed=&bg=         → SVG preview (rendered here, no network)
//   POST { kind: "photo", result, token } → import into media (download, resize, keep licence)
//   POST { kind: "avatar", style, seed }  → save the avatar into media
import { fail, guard, json, worldApi } from "~/lib/api.server";
import { AVATAR_BACKGROUNDS, avatarSource, avatarStyles, isAvatarStyle, renderAvatar } from "~/lib/avatars.server";
import { saveBuffer } from "~/lib/media.server";
import { importPhoto, photoProviders, searchPhotos, signResult, slugForFile, StockError, verifyResult, type Orientation, type PhotoResult } from "~/lib/stock.server";
import type { Route } from "./+types/media-stock";

const bgOf = (k: string | null) => AVATAR_BACKGROUNDS[(k ?? "pastel") as keyof typeof AVATAR_BACKGROUNDS] ?? AVATAR_BACKGROUNDS.pastel;
const ORIENT = new Set(["portrait", "landscape", "square"]);

export async function loader({ request, params }: Route.LoaderArgs) {
  await worldApi(request, params.worldId);
  const url = new URL(request.url);
  const avatar = url.searchParams.get("avatar");
  if (avatar) {
    if (!isAvatarStyle(avatar)) return fail("Unknown avatar style", 404);
    const svg = renderAvatar(avatar, (url.searchParams.get("seed") ?? "Throughline").slice(0, 120), { background: bgOf(url.searchParams.get("bg")), size: 160 });
    return new Response(svg, {
      headers: { "content-type": "image/svg+xml", "cache-control": "private, max-age=86400", "content-security-policy": "script-src 'none'", "x-content-type-options": "nosniff" },
    });
  }
  const provider = url.searchParams.get("provider");
  if (!provider) return json({ providers: photoProviders(), avatarStyles: avatarStyles(), backgrounds: Object.keys(AVATAR_BACKGROUNDS) });
  const o = url.searchParams.get("orientation");
  try {
    const page = await searchPhotos(provider, url.searchParams.get("q") ?? "", {
      page: Number(url.searchParams.get("page") ?? 1) || 1,
      orientation: o && ORIENT.has(o) ? (o as Orientation) : undefined,
    });
    return json({ ...page, results: page.results.map((r) => ({ ...r, token: signResult(r) })) });
  } catch (e) {
    if (e instanceof StockError) return fail(e.message, e.status);
    console.error("[media-stock] search", e);
    return fail("Photo search failed — the provider may be unreachable.", 502);
  }
}

export async function action({ request, params }: Route.ActionArgs) {
  const { world, user } = await worldApi(request, params.worldId, "editor");
  if (request.method !== "POST") return fail("Unsupported", 405);
  const body = (await request.json().catch(() => null)) as Record<string, any> | null;
  if (!body) return fail("Expected JSON");
  const tags = Array.isArray(body.tags) ? body.tags.map(String).slice(0, 10) : [];
  return guard(async () => {
    if (body.kind === "avatar") {
      const style = String(body.style ?? "");
      const seed = String(body.seed ?? "").trim().slice(0, 120) || "Throughline";
      if (!isAvatarStyle(style)) return fail("Unknown avatar style");
      const svg = renderAvatar(style, seed, { background: bgOf(body.background ?? null) });
      const saved = await saveBuffer({
        worldId: world.id,
        userId: user.id,
        data: svg,
        mime: "image/svg+xml",
        ext: "svg",
        filename: `${slugForFile(seed)}-${style}.svg`,
        tags: ["avatar", ...tags],
        width: 512,
        height: 512,
        source: avatarSource(style, seed),
      });
      return json(saved);
    }
    if (body.kind === "photo") {
      const result = body.result as PhotoResult;
      if (!verifyResult(result, body.token)) return fail("That search result has expired — search again.", 400);
      try {
        const img = await importPhoto(result);
        const saved = await saveBuffer({
          worldId: world.id,
          userId: user.id,
          data: img.data,
          mime: img.mime,
          ext: img.ext,
          filename: `${slugForFile(result.title)}.${img.ext}`,
          tags: ["photo", result.provider, ...tags],
          width: img.width,
          height: img.height,
          source: img.source,
        });
        return json(saved);
      } catch (e) {
        if (e instanceof StockError) return fail(e.message, e.status);
        console.error("[media-stock] import", e);
        return fail("Couldn't import that image — try another one.", 502);
      }
    }
    return fail("Unknown kind");
  });
}
