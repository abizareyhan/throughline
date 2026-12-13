// Throughline is self-hosted: there are no plans or billing, every instance is unlimited.
// These helpers stay so existing call sites keep a single place to ask "is this allowed?".

export interface PlanLimits {
  label: string;
  worlds: number;
  documents: number;
  storageMb: number;
  stories: number;
  collaborators: number;
  privateLinks: boolean;
  publicWiki: boolean;
  passwordWiki: boolean;
  customDomain: boolean;
  api: boolean;
  roles: boolean;
}

const INF = Number.POSITIVE_INFINITY;

export const SELF_HOSTED: PlanLimits = {
  label: "Self-hosted",
  worlds: INF,
  documents: INF,
  storageMb: INF,
  stories: INF,
  collaborators: INF,
  privateLinks: true,
  publicWiki: true,
  passwordWiki: true,
  customDomain: true,
  api: true,
  roles: true,
};

export function limitsFor(_plan?: unknown): PlanLimits {
  return SELF_HOSTED;
}

export function limitsEnforced() {
  return false;
}
