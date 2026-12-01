"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { Dropdown } from "./Ribbon";

type Org = { id: string; name: string; status: string; release_after: string | null; cloud_id: string | null; cloud_state: string | null; plan: string | null; complimentary_until: string | null; domains: { domain: string; state: string }[]; owners: string[] };
type Grant = { id: number; email: string; plan: string; until: string; reason: string; granted_by: string; created_at: string; revoked_at: string | null; used_org: string | null; org_name: string | null };
type Account = { email: string; name: string; recovery_email: string; confirmed_at: string | null; status: string; limit_stage: string; created_at: string };

const btn = "inline-flex h-9 items-center rounded-lg border border-line-strong bg-white px-3 text-[13.5px] font-semibold disabled:opacity-60";
const btnP = "inline-flex h-9 items-center rounded-lg bg-orange px-3 text-[13.5px] font-semibold text-white disabled:opacity-60";
const inp = "h-9 rounded-lg border border-line-strong bg-white px-2.5 text-[13.5px] outline-none focus:border-orange";
const th = "border-b border-line px-3 py-2.5 text-left text-xs font-semibold text-muted whitespace-nowrap";
const td = "border-b border-line-faint px-3 py-2.5 text-[13.5px] align-middle";
const day = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric" }) : "");
const chip = (t: string, c = "bg-sand text-ink-soft") => <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${c}`}>{t}</span>;

/** Sentire's own platform screen: organizations, Complimentary grants (Platform Owner only) and personal accounts. */
export default function PlatformApp({ owner }: { owner: boolean }) {
  const [tab, setTab] = useState<"Organizations" | "Complimentary plans" | "Personal accounts">("Organizations");
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [grants, setGrants] = useState<Grant[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ target: "", plan: "Mail Business", until: "", reason: "" });
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState("");
  const [dispute, setDispute] = useState({ domain: "", org: "" });
  const [disputeRecord, setDisputeRecord] = useState("");
  const [links, setLinks] = useState<Record<string, string>>({});

  async function load() {
    const [o, g, a] = await Promise.all([
      api<{ orgs: Org[] }>("/api/platform/orgs").catch(() => ({ orgs: [] })),
      api<{ grants: Grant[] }>("/api/platform/grants").catch(() => ({ grants: [] })),
      api<{ accounts: Account[] }>("/api/platform/accounts").catch(() => ({ accounts: [] })),
    ]);
    setOrgs(o.orgs);
    setGrants(g.grants);
    setAccounts(a.accounts);
  }
  useEffect(() => {
    load();
  }, []);

  async function call(path: string, init: RequestInit & { body?: string }, done: string) {
    setBusy(true);
    setMsg("");
    try {
      await api(path, init);
      setMsg(done);
      await load();
      return true;
    } catch (e) {
      setMsg((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function disputeStep(action: "start" | "check") {
    setBusy(true);
    setMsg("");
    try {
      const r = await api<{ record?: { value: string }; moved?: boolean }>("/api/platform/disputes", { method: "POST", body: JSON.stringify({ ...dispute, action }) });
      if (action === "start") {
        setDisputeRecord(r.record?.value || "");
        setMsg("Send this TXT record to the organization that claims the domain. They add it at their DNS provider; then click Check.");
      } else if (r.moved) {
        setMsg(`${dispute.domain} moved. Both organizations' audit logs record it.`);
        setDisputeRecord("");
        await load();
      } else setMsg("The TXT record is not found yet.");
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function grant() {
    const isOrg = orgs.some((o) => o.id === form.target);
    const ok = await call(
      "/api/platform/grants",
      { method: "POST", body: JSON.stringify({ ...(isOrg ? { org: form.target } : { email: form.target }), plan: form.plan, until: form.until, reason: form.reason }) },
      "Complimentary plan granted.",
    );
    if (ok) setForm({ target: "", plan: "Mail Business", until: "", reason: "" });
  }
  async function account(email: string, action: "suspend" | "restore") {
    if (why.trim().length < 3) return setMsg("Type the reason first. It is written to the audit log.");
    const ok = await call("/api/platform/accounts", { method: "POST", body: JSON.stringify({ email, action, reason: why }) }, action === "suspend" ? `${email} suspended.` : `${email} restored.`);
    if (ok) setWhy("");
  }

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-6 py-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[260px] flex-1">
          <h1 className="font-head m-0 text-[26px] font-semibold">Platform</h1>
          <p className="m-0 mt-1 text-sm text-muted">Sentire staff only. Every change here is written to the platform audit log.</p>
        </div>
        <a href="/mail" className={btn}>
          Back to mail
        </a>
      </div>
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-line">
        {(["Organizations", "Complimentary plans", "Personal accounts"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`-mb-px h-10 border-b-2 px-3 text-sm ${tab === t ? "border-orange font-semibold" : "border-transparent text-ink-soft"}`}>
            {t}
          </button>
        ))}
      </div>
      {msg && <div className="rounded-lg bg-sand px-3 py-2 text-[13.5px]">{msg}</div>}

      {tab === "Organizations" && (
        <>
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4">
          <b className="font-head text-base font-semibold">Domain dispute</b>
          <p className="m-0 text-[13px] text-muted">
            When an organization says a domain held by another organization is theirs: give them a fresh TXT record. The one that proves control now gets the domain; its mailboxes move with it. Both audit logs record it.
          </p>
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="flex min-w-[220px] flex-col gap-1 text-xs text-muted">
              Domain
              <input className={inp} value={dispute.domain} onChange={(e) => setDispute({ ...dispute, domain: e.target.value })} />
            </label>
            <label className="flex min-w-[260px] flex-col gap-1 text-xs text-muted">
              Organization that claims it
              <Dropdown label="Organization that claims it" placeholder="Choose" value={dispute.org || null} onChange={(v) => setDispute({ ...dispute, org: v })} options={orgs.map((o) => ({ value: o.id, label: o.name }))} />
            </label>
            <button className={btn} disabled={busy || !dispute.domain || !dispute.org} onClick={() => disputeStep("start")}>
              Open dispute
            </button>
            {disputeRecord && (
              <button className={btnP} disabled={busy} onClick={() => disputeStep("check")}>
                Check
              </button>
            )}
          </div>
          {disputeRecord && (
            <div className="text-[13.5px]">
              TXT record at <code>@</code>: <code className="break-all">{disputeRecord}</code>
            </div>
          )}
        </section>
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Organization</th>
                <th className={th}>Domains</th>
                <th className={th}>Org Owners</th>
                <th className={th}>Plan</th>
                <th className={th}>Sentire Cloud</th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o.id}>
                  <td className={td}>
                    <b>{o.name}</b>
                    <div className="text-xs text-muted">{o.id}</div>
                    {o.status === "closing" && chip(`Closing, released ${day(o.release_after)}`, "bg-orange-soft text-orange-text")}
                  </td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-1.5">
                      {o.domains.map((d) => (
                        <span key={d.domain} className="flex items-center gap-1">
                          {d.domain} {chip(d.state, d.state === "live" ? "bg-[#E4F0E6] text-[#2C6B3A]" : "bg-orange-soft text-orange-text")}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className={td}>{o.owners.join(", ") || chip("None", "bg-orange-soft text-orange-text")}</td>
                  <td className={td}>
                    {o.plan || "No plan"} {o.complimentary_until ? chip(`Complimentary until ${day(o.complimentary_until)}`, "bg-[#DDE7F3] text-[#2F5B8A]") : null}
                  </td>
                  <td className={td}>
                    {owner ? (
                      <span className="flex items-center gap-1.5">
                        <input aria-label={`Sentire Cloud id of ${o.name}`} className={`${inp} w-[170px]`} placeholder="Not linked" value={links[o.id] ?? o.cloud_id ?? ""} onChange={(e) => setLinks({ ...links, [o.id]: e.target.value })} />
                        {(links[o.id] ?? o.cloud_id ?? "") !== (o.cloud_id ?? "") && (
                          <button className={btn} disabled={busy} onClick={() => call("/api/platform/orgs", { method: "POST", body: JSON.stringify({ id: o.id, cloudId: links[o.id] }) }, "Sentire Cloud link saved.")}>
                            Save
                          </button>
                        )}
                      </span>
                    ) : (
                      o.cloud_id || "Not linked"
                    )}
                    {o.cloud_state && <div className="mt-1">{chip(o.cloud_state)}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}

      {tab === "Complimentary plans" && (
        <>
          {owner ? (
            <section className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4">
              <b className="font-head text-base font-semibold">Grant a Complimentary plan</b>
              <p className="m-0 text-[13px] text-muted">Only you, the Platform Owner, can grant this. Give it to a person (their MailTide address; they can then connect a domain) or to an existing organization.</p>
              <div className="flex flex-wrap items-end gap-2.5">
                <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-xs text-muted">
                  Person or organization
                  <input list="mt-orgs" className={inp} placeholder="name@mail.sentire.solutions or an organization" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} />
                  <datalist id="mt-orgs">
                    {orgs.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </datalist>
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Plan
                  <Dropdown label="Plan" value={form.plan} onChange={(v) => setForm({ ...form, plan: v })} options={[{ value: "Mail Starter", label: "Mail Starter" }, { value: "Mail Business", label: "Mail Business" }]} />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Until
                  <input type="date" className={inp} value={form.until} onChange={(e) => setForm({ ...form, until: e.target.value })} />
                </label>
                <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs text-muted">
                  Reason
                  <input className={inp} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
                </label>
                <button className={btnP} disabled={busy || !form.target || !form.until || form.reason.length < 3} onClick={grant}>
                  Grant
                </button>
              </div>
            </section>
          ) : (
            <p className="m-0 text-sm text-muted">Only the Platform Owner can grant Complimentary plans.</p>
          )}
          <div className="overflow-x-auto rounded-xl border border-line bg-white">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={th}>Given to</th>
                  <th className={th}>Plan</th>
                  <th className={th}>Until</th>
                  <th className={th}>Reason</th>
                  <th className={th}>Status</th>
                  <th className={th}></th>
                </tr>
              </thead>
              <tbody>
                {grants.map((g) => (
                  <tr key={g.id}>
                    <td className={td}>{g.org_name ? `${g.org_name}` : g.email}</td>
                    <td className={td}>{g.plan}</td>
                    <td className={td}>{day(g.until)}</td>
                    <td className={td}>{g.reason}</td>
                    <td className={td}>{g.revoked_at ? chip("Revoked") : g.used_org ? chip("In use", "bg-[#E4F0E6] text-[#2C6B3A]") : chip("Not used yet", "bg-[#DDE7F3] text-[#2F5B8A]")}</td>
                    <td className={td}>
                      {owner && !g.revoked_at && !g.used_org && (
                        <button className={btn} disabled={busy} onClick={() => call(`/api/platform/grants?id=${g.id}`, { method: "DELETE" }, "Grant revoked.")}>
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "Personal accounts" && (
        <>
        <label className="flex max-w-[520px] flex-col gap-1 text-xs text-muted">
          Reason for a suspension or restore (written to the audit log)
          <input className={inp} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="For example: sending spam, reported on 1 Dec" />
        </label>
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Account</th>
                <th className={th}>Recovery email</th>
                <th className={th}>Created</th>
                <th className={th}>Status</th>
                <th className={th}></th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.email}>
                  <td className={td}>
                    <b>{a.name}</b>
                    <div className="text-xs text-muted">{a.email}</div>
                  </td>
                  <td className={td}>{a.recovery_email}</td>
                  <td className={td}>{day(a.created_at)}</td>
                  <td className={td}>
                    {a.status === "suspended" ? chip("Suspended", "bg-[#FBE3E1] text-[#9B2C22]") : a.confirmed_at ? chip(a.limit_stage === "new" ? "Active, first week" : "Active", "bg-[#E4F0E6] text-[#2C6B3A]") : chip("Not confirmed (receive only)", "bg-orange-soft text-orange-text")}
                  </td>
                  <td className={td}>
                    <button className={btn} disabled={busy} onClick={() => account(a.email, a.status === "suspended" ? "restore" : "suspend")}>
                      {a.status === "suspended" ? "Restore" : "Suspend"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}
