// Client-safe instance constants (self-hosting).
import type { Registration } from "~/db/schema";

export const DEMO_EMAIL = "demo@throughline.local";
export const DEMO_PASSWORD = "throughline";

export const REGISTRATION_OPTIONS: Array<{ value: Registration; label: string; description: string }> = [
  { value: "invite", label: "Invite only", description: "People join through a world invite link. Recommended for most servers." },
  { value: "open", label: "Open", description: "Anyone who can reach this server can create an account." },
  { value: "closed", label: "Closed", description: "Only admins add accounts, from Instance settings." },
];
