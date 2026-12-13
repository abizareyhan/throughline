// Account settings → "MCP & API tokens": create (token shown once), list, revoke.
import { useState } from "react";
import { Form } from "react-router";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input, Label, Select } from "~/components/ui/Input";

export interface TokenRow {
  id: string;
  name: string;
  prefix: string;
  scope: "read" | "write";
  worldName: string | null;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  expired: boolean;
}

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : null);

function CopyButton({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="panel"
      size="sm"
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        });
      }}
    >
      <Icon name={done ? "check" : "copy"} size={13} /> {done ? "Copied" : "Copy"}
    </Button>
  );
}

export function TokensSection({ tokens, worlds, created, mcpUrl }: { tokens: TokenRow[]; worlds: Array<{ id: string; name: string }>; created: { name: string; value: string } | null; mcpUrl: string }) {
  return (
    <section className="panel rounded-2xl p-5">
      <h2 className="mb-1 text-sm font-semibold">MCP & API tokens</h2>
      <p className="mb-4 text-xs text-muted">
        Connect AI agents (Claude, Cursor, any MCP client) to your worlds. Endpoint <code className="rounded bg-white/5 px-1 text-fg">{mcpUrl}</code> with the header{" "}
        <code className="rounded bg-white/5 px-1 text-fg">Authorization: Bearer &lt;token&gt;</code>. A token acts as you, limited by its scope and your role in each world. Setup guide: README → “MCP (connect AI agents)”.
      </p>

      {created && (
        <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
          <p className="mb-2 text-xs text-emerald-200">
            Token “{created.name}” created. Copy it now — it is stored only as a hash and won't be shown again.
          </p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-black/30 px-2 py-1.5 font-mono text-xs text-fg" data-testid="new-token">
              {created.value}
            </code>
            <CopyButton value={created.value} />
          </div>
        </div>
      )}

      <Form method="post" className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1.2fr_1fr_auto] sm:items-end">
        <input type="hidden" name="intent" value="token-create" />
        <div>
          <Label>Name</Label>
          <Input name="name" placeholder="Claude Desktop" required maxLength={80} />
        </div>
        <div>
          <Label>Scope</Label>
          <Select name="scope" defaultValue="read">
            <option value="read">Read only</option>
            <option value="write">Read & write</option>
          </Select>
        </div>
        <div>
          <Label>Worlds</Label>
          <Select name="worldId" defaultValue="">
            <option value="">All my worlds</option>
            {worlds.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Expires</Label>
          <Select name="expiresInDays" defaultValue="90">
            <option value="30">30 days</option>
            <option value="90">90 days</option>
            <option value="365">1 year</option>
            <option value="0">Never</option>
          </Select>
        </div>
        <Button variant="primary" type="submit">
          Create token
        </Button>
      </Form>

      {tokens.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
          {tokens.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
              <Icon name="key-round" size={14} className="text-muted" />
              <span className="font-medium">{t.name}</span>
              <code className="font-mono text-xs text-muted">{t.prefix}…</code>
              <span className={`rounded-md px-1.5 py-0.5 text-[11px] ${t.scope === "write" ? "bg-amber-500/15 text-amber-200" : "bg-sky-500/15 text-sky-200"}`}>{t.scope === "write" ? "read & write" : "read only"}</span>
              <span className="text-xs text-muted">{t.worldName ?? "all worlds"}</span>
              <span className="text-xs text-muted">
                {t.lastUsedAt ? `used ${day(t.lastUsedAt)}` : "never used"} · {t.expired ? <span className="text-rose-300">expired</span> : t.expiresAt ? `expires ${day(t.expiresAt)}` : "no expiry"}
              </span>
              <Form method="post" className="ml-auto">
                <input type="hidden" name="intent" value="token-revoke" />
                <input type="hidden" name="id" value={t.id} />
                <Button variant="danger" size="sm" type="submit">
                  Revoke
                </Button>
              </Form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
