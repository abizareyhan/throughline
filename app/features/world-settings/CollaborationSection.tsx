// World settings → Collaboration: members, roles, invite links (no email is sent), pending invites.
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input, Select } from "~/components/ui/Input";
import { Tooltip } from "~/components/ui/Overlay";
import type { MessageKey } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { ConfirmDialog, SectionHeader, SubHeading, canAdminRole, copyText, useApiData } from "./shared";

type Role = "owner" | "admin" | "editor" | "viewer";
interface Member {
  userId: string;
  username: string;
  email: string;
  avatarColor: string;
  role: Role;
}
interface Invite {
  id: string;
  email: string;
  role: Role;
  createdAt: string;
}

const ROLE_INFO: Record<Role, { label: MessageKey; desc: MessageKey }> = {
  owner: { label: "role.owner", desc: "worldSettings.collab.ownerDesc" },
  admin: { label: "role.admin", desc: "worldSettings.collab.adminDesc" },
  editor: { label: "role.editor", desc: "worldSettings.collab.editorDesc" },
  viewer: { label: "role.viewer", desc: "worldSettings.collab.viewerDesc" },
};
const RANK: Record<Role, number> = { owner: 0, admin: 1, editor: 2, viewer: 3 };

function Avatar({ name, color }: { name: string; color: string }) {
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-black/75" style={{ background: color }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function CollaborationSection() {
  const ws = useWorkspace();
  const t = useT();
  const { data, reload } = useApiData<{ members: Member[]; invites: Invite[]; limit: number | null; rolesEnabled: boolean }>("members");
  const canAdmin = canAdminRole(ws.role);
  const [inviting, setInviting] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("editor");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const members = [...(data?.members ?? [])].sort((a, b) => RANK[a.role] - RANK[b.role] || a.username.localeCompare(b.username));
  const invites = data?.invites ?? [];
  const limit = data?.limit ?? null;
  const seatsUsed = members.filter((m) => m.role !== "owner").length + invites.length;
  const rolesEnabled = data?.rolesEnabled ?? false;

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await ws.api<{ link: string }>("members", { body: { email, role: rolesEnabled ? role : "editor" } });
      setLink(origin + res.link);
      setEmail("");
      reload();
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(m: Member, r: Role) {
    await ws.api("members", { method: "PATCH", body: { userId: m.userId, role: r } });
    toast.success(t("worldSettings.collab.roleChanged", { name: m.username, role: t(ROLE_INFO[r].label) }));
    reload();
  }

  return (
    <div>
      <SectionHeader
        title={t("worldSettings.collab.title")}
        description={t("worldSettings.collab.description")}
        actions={
          canAdmin && (
            <Button
              size="sm"
              variant={inviting ? "ghost" : "panel"}
              onClick={() => {
                setInviting(!inviting);
                setLink(null);
              }}
            >
              <Icon name={inviting ? "x" : "user-plus"} size={13} /> {inviting ? t("common.close") : t("worldSettings.collab.invite")}
            </Button>
          )
        }
      />

      {data && limit !== null && (
        <div className={`mb-4 flex items-center gap-2 rounded-xl border p-3 text-xs ${limit === 0 ? "border-amber-400/30 bg-amber-400/5" : "border-line bg-white/[0.02]"}`}>
          <Icon name={limit === 0 ? "circle-alert" : "users"} size={14} className={limit === 0 ? "text-amber-300" : "text-muted"} />
          <span className="flex-1">
            {limit === 0 ? (
              t("worldSettings.collab.noSeats")
            ) : (
              <>
                <span className="font-medium">{t("worldSettings.collab.seatsOf", { used: seatsUsed, limit })}</span>{" "}
                <span className="text-muted">{t("worldSettings.collab.seatsUsed")}</span>
              </>
            )}
          </span>
          <Link to="/pricing" className="text-accent underline-offset-2 hover:underline">
            {t("worldSettings.collab.comparePlans")}
          </Link>
        </div>
      )}

      {inviting && canAdmin && (
        <div className="mb-5 rounded-xl border border-line bg-white/[0.03] p-3">
          <form onSubmit={invite} className="flex flex-wrap gap-2">
            <Input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("worldSettings.collab.emailPlaceholder")} className="h-8 min-w-48 flex-1 text-sm" aria-label={t("common.email")} />
            <Tooltip content={rolesEnabled ? null : t("worldSettings.collab.rolesLockedInvite")}>
              <span>
                <Select value={rolesEnabled ? role : "editor"} disabled={!rolesEnabled} onChange={(e) => setRole(e.target.value as Role)} className="h-8 w-28 text-sm" aria-label={t("worldSettings.collab.role")}>
                  {(["viewer", "editor", ...(ws.role === "owner" ? (["admin"] as const) : [])] as Role[]).map((r) => (
                    <option key={r} value={r}>
                      {t(ROLE_INFO[r].label)}
                    </option>
                  ))}
                </Select>
              </span>
            </Tooltip>
            <Button type="submit" size="sm" variant="primary" disabled={busy || !email.includes("@")} className="h-8">
              {t("worldSettings.collab.createLink")}
            </Button>
          </form>
          {link && (
            <div className="mt-3">
              <div className="flex items-center gap-2 rounded-lg border border-accent/30 bg-accent/5 p-1.5 pl-3">
                <code className="min-w-0 flex-1 truncate font-mono text-xs">{link}</code>
                <Button size="xs" variant="panel" onClick={() => copyText(link, t("worldSettings.collab.linkCopied"), t("worldSettings.shared.copyFailed"))}>
                  <Icon name="copy" size={12} /> {t("common.copy")}
                </Button>
              </div>
              <p className="mt-1.5 text-[11px] text-muted">{t("worldSettings.collab.noEmailNote")}</p>
            </div>
          )}
        </div>
      )}

      <SubHeading>{t("worldSettings.collab.members", { count: members.length })}</SubHeading>
      <div className="divide-y divide-line rounded-xl border border-line">
        {data === null && <div className="p-4 text-center text-xs text-muted">{t("common.loading")}</div>}
        {members.map((m) => {
          const me = m.userId === ws.user.id;
          const editable = canAdmin && !me && m.role !== "owner" && !(m.role === "admin" && ws.role !== "owner");
          return (
            <div key={m.userId} className="flex items-center gap-3 px-3 py-2">
              <Avatar name={m.username} color={m.avatarColor} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-sm">
                  <span className="truncate">{m.username}</span>
                  {me && <span className="rounded bg-white/10 px-1 text-[10px] text-muted">{t("worldSettings.collab.you")}</span>}
                </div>
                <div className="truncate text-[11px] text-muted">{m.email}</div>
              </div>
              {editable ? (
                <>
                  <Tooltip content={rolesEnabled ? t(ROLE_INFO[m.role].desc) : t("worldSettings.collab.rolesLocked")}>
                    <span>
                      <Select value={m.role} disabled={!rolesEnabled} onChange={(e) => changeRole(m, e.target.value as Role)} className="h-7 w-24 text-xs" aria-label={t("worldSettings.collab.roleFor", { name: m.username })}>
                        {(["viewer", "editor", ...(ws.role === "owner" ? (["admin"] as const) : [])] as Role[]).map((r) => (
                          <option key={r} value={r}>
                            {t(ROLE_INFO[r].label)}
                          </option>
                        ))}
                      </Select>
                    </span>
                  </Tooltip>
                  <Tooltip content={t("worldSettings.collab.removeFromWorld")}>
                    <Button size="icon-sm" variant="ghost" onClick={() => setRemoving(m)} aria-label={t("worldSettings.collab.removeMember", { name: m.username })}>
                      <Icon name="user-minus" size={13} />
                    </Button>
                  </Tooltip>
                </>
              ) : (
                <span className="rounded-md border border-line px-2 py-0.5 text-[11px] text-muted">
                  {t(ROLE_INFO[m.role].label)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {invites.length > 0 && (
        <>
          <SubHeading className="mt-5">{t("worldSettings.collab.pending", { count: invites.length })}</SubHeading>
          <div className="divide-y divide-line rounded-xl border border-line">
            {invites.map((i) => (
              <div key={i.id} className="flex items-center gap-3 px-3 py-2">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-dashed border-line text-muted">
                  <Icon name="mail" size={13} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{i.email}</div>
                  <div className="text-[11px] text-muted">
                    {t("worldSettings.collab.invitedAgo", { role: ROLE_INFO[i.role] ? t(ROLE_INFO[i.role].label) : i.role, time: t.relative(i.createdAt) })}
                  </div>
                </div>
                {canAdmin && (
                  <>
                    <Button size="xs" variant="ghost" onClick={() => copyText(`${origin}/invite/${i.id}`, t("worldSettings.collab.linkCopied"), t("worldSettings.shared.copyFailed"))}>
                      <Icon name="copy" size={12} /> {t("worldSettings.collab.link")}
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-rose-300"
                      onClick={async () => {
                        await ws.api("members", { method: "DELETE", body: { inviteId: i.id } });
                        toast.success(t("worldSettings.collab.revoked"));
                        reload();
                      }}
                    >
                      {t("worldSettings.collab.revoke")}
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t("worldSettings.collab.removeTitle", { name: removing?.username ?? "" })}
        description={t("worldSettings.collab.removeBody")}
        confirmLabel={t("worldSettings.collab.remove")}
        danger
        onConfirm={async () => {
          if (!removing) return;
          await ws.api("members", { method: "DELETE", body: { userId: removing.userId } });
          toast.success(t("worldSettings.collab.removed", { name: removing.username }));
          reload();
        }}
      />
    </div>
  );
}
