import type { Role } from "~/db/schema";
import { requireWorld } from "./auth.server";
import { LimitError } from "./world.server";

export const json = (body: unknown, init?: number | ResponseInit) =>
  Response.json(body, typeof init === "number" ? { status: init } : init);

export const fail = (error: string, status = 400) => json({ error }, status);

/** Read a JSON body, or fall back to form data. */
export async function readBody<T = Record<string, any>>(request: Request): Promise<T> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) return (await request.json()) as T;
  const form = await request.formData();
  return Object.fromEntries(form) as T;
}

/** World access guard for API routes; converts thrown Responses to JSON errors. */
export async function worldApi(request: Request, worldId: string, min: Role = "viewer") {
  return requireWorld(request, worldId, min);
}

/** Wrap an API handler so LimitErrors become 402 JSON responses. */
export async function guard(fn: () => Promise<Response>) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof LimitError) return fail(err.message, 402);
    throw err;
  }
}
