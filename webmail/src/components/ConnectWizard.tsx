"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { splitRecords } from "@/lib/domainrules";
import { askConfirm } from "./Dialogs";

type Rec = { type: string; name: string; value: string };
type Check = { type: string; name: string; value: string; status: "found" | "missing" | "wrong"; found?: string };
type State = {
  personal: boolean;
  grant: { plan: string; until: string } | null;
  checkout: boolean;
  claim: { domain: string; record: Rec; verified: boolean; expires: string; org: { id: string; name: string } | null } | null;
  step: number;
  mailboxes: { address: string; name: string; owner: boolean }[];
  receiving: boolean;
};

const STEPS = ["Domain", "Plan", "Prove it is yours", "Organization", "Mailboxes", "Switch"];
const btn = "inline-flex h-10 items-center gap-2 rounded-[9px] border border-line-strong bg-white px-4 text-sm font-semibold text-ink disabled:opacity-60";
const btnP = "inline-flex h-10 items-center gap-2 rounded-[9px] bg-orange px-4 text-sm font-semibold text-white hover:bg-orange-press disabled:opacity-60";
const inp = "h-[42px] rounded-[9px] border border-line-strong bg-white px-3 text-sm outline-none focus:border-orange";
const th = "border-b border-line px-3 py-2.5 text-left text-xs font-semibold text-muted";
const td = "border-b border-line-faint px-3 py-2.5 text-[13.5px] align-middle";
const day = (s: string) => new Date(s).toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric" });

function Note({ tone = "info", children }: { tone?: "info" | "warn" | "good"; children: React.ReactNode }) {
  const c = tone === "good" ? "bg-[#E4F0E6] text-[#2C6B3A]" : tone === "warn" ? "bg-orange-soft text-orange-text" : "bg-sand text-ink-soft";
  return <div className={`rounded-[10px] px-3.5 py-3 text-[13.5px] leading-relaxed ${c}`}>{children}</div>;
}

function Status({ s }: { s: Check["status"] }) {
  const c = s === "found" ? "bg-[#E4F0E6] text-[#2C6B3A]" : s === "wrong" ? "bg-[#FBE3E1] text-[#9B2C22]" : "bg-orange-soft text-orange-text";
  return <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${c}`}>{s === "found" ? "OK" : s === "wrong" ? "Wrong" : "Missing"}</span>;
}

function Records({ checks }: { checks: Check[] }) {
  return (
    <div className="overflow-x-auto rounded-[10px] border border-line">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={th}>Type</th>
            <th className={th}>Name (Host)</th>
            <th className={th}>Value</th>
            <th className={th}>Status</th>
          </tr>
        </thead>
        <tbody>
          {checks.map((c) => (
            <tr key={c.type + c.name}>
              <td className={td}>{c.type}</td>
              <td className={td}>
                <code>{c.name}</code>
              </td>
              <td className={`${td} break-all`}>
                <code>{c.value}</code>
                {c.status === "wrong" && c.found && <span className="mt-1 block text-xs text-muted">Now: {c.found}</span>}
              </td>
              <td className={td}>
                {c.type === "CNAME" && c.status !== "found" ? (
                  <span className="rounded-md bg-sand px-2 py-0.5 text-xs font-semibold text-ink-soft">Optional</span>
                ) : c.status === "wrong" ? (
                  <span className="whitespace-nowrap rounded-md bg-orange-soft px-2 py-0.5 text-xs font-semibold text-orange-text">To change</span>
                ) : (
                  <Status s={c.status} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Connect your domain, for personal accounts (plan O3). Creates an organization with you as its Org Owner. */
export default function ConnectWizard() {
  const [st, setSt] = useState<State | null>(null);
  const [step, setStep] = useState(0);
  const [domain, setDomain] = useState("");
  const [name, setName] = useState("");
  const [local, setLocal] = useState("");
  const [person, setPerson] = useState("");
  const [password, setPassword] = useState("");
  const [checks, setChecks] = useState<Check[]>([]);
  const [live, setLive] = useState(false);
  const [checked, setChecked] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    try {
      const s = await api<State>("/api/connect");
      setSt(s);
      setStep(s.step - 1);
      if (s.claim) setDomain(s.claim.domain);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function run(body: Record<string, unknown>, after?: (r: Record<string, unknown>) => void) {
    setBusy(true);
    setError("");
    try {
      const r = await api<Record<string, unknown>>("/api/connect", { method: "POST", body: JSON.stringify(body) });
      after?.(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const dns = () =>
    run({ action: "dns" }, (r) => {
      setChecks(r.checks as Check[]);
      setLive(!!r.live);
      setChecked(new Date(String(r.checkedAt)).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" }));
    });
  useEffect(() => {
    if (step === 5 && st?.receiving) dns();
    // Proof and DNS are checked every 2 minutes while the page is open.
    if (step !== 2 && !(step === 5 && st?.receiving)) return;
    const t = setInterval(() => (step === 2 ? verify(true) : dns()), 120_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, st?.receiving]);

  function verify(quiet = false) {
    return run({ action: "verify" }, (r) => {
      setChecked(new Date(String(r.checkedAt)).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" }));
      if (r.status === "verified") load();
      else if (!quiet) setError("");
    });
  }

  if (!st) return <div className="p-10 text-sm text-muted">{error || "Loading..."}</div>;
  if (!st.personal)
    return (
      <div className="mx-auto mt-10 max-w-[560px] rounded-2xl border border-line bg-white p-8">
        <h1 className="font-head m-0 text-[22px] font-semibold">Your mailbox belongs to an organization</h1>
        <p className="text-sm text-ink-soft">Add more domains from the Admin Console, under Domains.</p>
        <a href="/admin/domains?connect=1" className={btnP}>
          Open Domains
        </a>
      </div>
    );

  const heading = [
    ["Which domain do you want to use?", "Type the domain you already own. You do not need to change anything yet."],
    ["Your plan", st.grant ? "Sentire has given this account a Complimentary Mail plan. There is nothing to choose or pay." : "Mail on your own domain needs a Mail plan."],
    [`Prove that ${domain} is yours`, "Add one record where you manage your domain (for example GoDaddy). This only proves ownership; your mail keeps working as it does today."],
    ["Name your organization", `${domain} is verified. MailTide now creates an organization for it.`],
    [`Create the mailboxes on ${domain}`, "Do this before you change any DNS, so every email has a place to arrive. Your email keeps working with your old provider."],
    [`Switch ${domain} to MailTide`, live ? `${domain} now receives its email in MailTide.` : st.receiving ? "Change the records below to finish. If you can't do it today, put off the switch." : "Pick a quiet hour. You can stop here and come back on the day you want to switch."],
  ][step];

  let content: React.ReactNode = null;
  let next: React.ReactNode = null;
  if (step === 0) {
    content = (
      <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold">
        Your domain
        <input className={inp} placeholder="yourcompany.com" value={domain} onChange={(e) => setDomain(e.target.value)} autoFocus />
        <span className="text-[12.5px] font-normal text-muted">Without www or https.</span>
      </label>
    );
    next = (
      <button className={btnP} disabled={!domain.trim()} onClick={() => setStep(1)}>
        Continue
      </button>
    );
  } else if (step === 1) {
    content = st.grant ? (
      <div className="flex flex-col gap-2.5 rounded-xl border border-line p-[18px]">
        <span className="flex items-center gap-2.5">
          <b className="font-head flex-1 text-lg font-semibold">{st.grant.plan}</b>
          <span className="rounded-md bg-[#DDE7F3] px-2 py-0.5 text-xs font-semibold text-[#2F5B8A]">Complimentary</span>
        </span>
        <span className="text-sm text-ink-soft">Given by Sentire, until {day(st.grant.until)}. Sentire tells you 14 days before it ends.</span>
      </div>
    ) : (
      <>
        <div className="flex flex-wrap gap-3">
          {[
            ["Mail Starter", "Mailboxes on your own domain"],
            ["Mail Business", "More mailboxes and storage, shared mailboxes, migration help"],
          ].map(([n, d]) => (
            <div key={n} className="flex min-w-[220px] flex-1 flex-col gap-2 rounded-xl border border-line p-4">
              <b className="font-head text-[15px] font-semibold">{n}</b>
              <span className="text-[13px] text-ink-soft">{d}</span>
            </div>
          ))}
        </div>
        <Note tone="warn">Payment opens soon. Until then, only accounts that Sentire has given a plan can connect a domain.</Note>
      </>
    );
    next = (
      <button className={btnP} disabled={busy || !st.grant} onClick={() => run({ action: "start", domain }, () => load())}>
        {busy ? "Checking..." : st.grant ? "Continue" : "Continue to payment"}
      </button>
    );
  } else if (step === 2 && st.claim) {
    content = (
      <>
        <div className="overflow-x-auto rounded-[10px] border border-line">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Type</th>
                <th className={th}>Name (Host)</th>
                <th className={th}>Value</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={td}>TXT</td>
                <td className={td}>
                  <code>@</code>
                </td>
                <td className={`${td} break-all`}>
                  <code>{st.claim.record.value}</code>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ol className="m-0 pl-5 text-sm leading-7 text-ink-soft">
          <li>Sign in where you manage {domain} (for example GoDaddy, My Products, DNS).</li>
          <li>Add a record: type TXT, name @, the value above. Save.</li>
          <li>Come back here. We check every 2 minutes while this page is open, or click Check now.</li>
        </ol>
        <div className="flex items-center gap-2.5 rounded-[10px] border border-line px-3.5 py-3 text-sm">
          <span className="flex-1">{checked ? `Last check ${checked}: record not found yet` : "Not checked yet"}</span>
        </div>
        <Note tone="warn">The first person to add this record owns the domain on MailTide. Anyone who tries later is told it is already connected.</Note>
      </>
    );
    next = (
      <button className={btnP} disabled={busy} onClick={() => verify()}>
        {busy ? "Checking..." : "Check now"}
      </button>
    );
  } else if (step === 3) {
    content = (
      <>
        <Note tone="good">{domain} is verified.</Note>
        <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold">
          Organization name
          <input className={inp} value={name} onChange={(e) => setName(e.target.value)} />
          <span className="text-[12.5px] font-normal text-muted">Shown to your members. You can change it later.</span>
        </label>
        <div className="rounded-xl border border-line p-4 text-sm leading-7 text-ink-soft">
          <b className="font-head text-[15px] text-ink">What happens when you continue</b>
          <ul className="m-0 pl-5">
            <li>The organization is created with the domain {domain}.</li>
            <li>You become its Org Owner, through your first mailbox on {domain} (the next step). This is written to its audit log.</li>
            <li>Mail to {domain} still goes to your old provider until you switch, in the last step.</li>
          </ul>
        </div>
      </>
    );
    next = (
      <button className={btnP} disabled={busy || name.trim().length < 2} onClick={() => run({ action: "organization", name }, () => load())}>
        {busy ? "Creating..." : "Create organization"}
      </button>
    );
  } else if (step === 4) {
    const own = !st.mailboxes.length;
    const add = (
      <button
        className={own ? btnP : btn}
        disabled={busy || !local || password.length < 12}
        onClick={() =>
          run({ action: "mailbox", local, name: person, password }, () => {
            setLocal("");
            setPerson("");
            setPassword("");
            load();
          })
        }
      >
        {busy ? "Creating..." : own ? "Create my mailbox" : "Add mailbox"}
      </button>
    );
    content = (
      <>
        {st.mailboxes.length > 0 && (
          <ul className="m-0 flex list-none flex-col rounded-[10px] border border-line p-0" aria-label={`Mailboxes on ${domain}`}>
            {st.mailboxes.map((m) => (
              <li key={m.address} className="flex items-center gap-2.5 border-b border-line-faint px-3.5 py-2.5 text-sm last:border-0">
                <span className="min-w-0 flex-1 truncate">
                  <b className="font-semibold">{m.address}</b> <span className="text-muted">{m.name}</span>
                </span>
                {m.owner && <span className="rounded-md bg-[#DDE7F3] px-2 py-0.5 text-xs font-semibold text-[#2F5B8A]">Org Owner</span>}
              </li>
            ))}
          </ul>
        )}
        <b className="font-head text-[15px] font-semibold">{own ? "Your own mailbox" : "Add another mailbox"}</b>
        <div className="flex flex-wrap gap-3">
          <label className="flex min-w-[260px] flex-1 flex-col gap-1.5 text-[13.5px] font-semibold">
            {own ? "Your address" : "Address"}
            <span className="flex h-[42px] items-center overflow-hidden rounded-[9px] border border-line-strong bg-white">
              <input className="h-full min-w-0 flex-1 px-3 text-sm font-normal outline-none" value={local} onChange={(e) => setLocal(e.target.value.toLowerCase())} />
              <span className="flex h-full items-center border-l border-line-strong bg-paper px-3 text-sm font-normal text-ink-soft">@{domain}</span>
            </span>
          </label>
          <label className="flex min-w-[200px] flex-1 flex-col gap-1.5 text-[13.5px] font-semibold">
            Name
            <input className={inp} value={person} onChange={(e) => setPerson(e.target.value)} />
          </label>
        </div>
        <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold">
          {own ? "Password" : "Temporary password"}
          <input className={inp} type="password" minLength={12} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <span className="text-[12.5px] font-normal text-muted">At least 12 characters.{own ? "" : " They choose their own the first time they sign in."}</span>
        </label>
        {!own && <div>{add}</div>}
        <Note tone="warn">
          Create every address that people write to now, such as info@ or sales@. After the switch, email to an address that is missing here is returned to its sender.
        </Note>
      </>
    );
    next = own ? (
      add
    ) : (
      <button className={btnP} disabled={busy} onClick={() => setStep(5)}>
        Continue
      </button>
    );
  } else if (step === 5) {
    const { early, atSwitch } = splitRecords(checks);
    content = !st.receiving ? (
      <>
        <ol className="m-0 flex list-none flex-col gap-3 p-0 text-sm leading-relaxed text-ink-soft">
          {[
            ["Turn on receiving", `MailTide gets ready to take email for ${domain}. Your old provider still gets it until you change the DNS.`],
            ["Change the MX and SPF records", "They show here after you turn on receiving. New email then starts to arrive in MailTide, usually within an hour."],
            ["Keep your old provider for a week", "Some senders use the old address of your domain for a while. Cancel only when nothing new arrives there."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3">
              <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-sand text-xs font-bold">{i + 1}</span>
              <span>
                <b className="text-ink">{t}.</b> {d}
              </span>
            </li>
          ))}
        </ol>
        <Note tone="warn">Don&apos;t change the MX record before you turn on receiving. MailTide refuses email for a domain that is not receiving yet.</Note>
        <Note>
          Do you have old email at Microsoft 365 or Google Workspace? Ask Sentire to copy it. Once receiving is on, email that other MailTide users send to {domain} arrives here straight away, so turn it on only on the day you switch.
        </Note>
      </>
    ) : (
      <>
        {live ? (
          <Note tone="good">{domain} is live: MX and SPF are OK. Sign in with your new mailbox to open the Admin Console.</Note>
        ) : (
          <Note tone="good">Receiving is on. MailTide is ready for email to {domain}, so you can change the DNS now.</Note>
        )}
        {atSwitch.length > 0 && (
          <>
            <b className="font-head text-[15px] font-semibold">Change these now</b>
            <Records checks={atSwitch} />
            <p className="m-0 text-[13px] text-muted">Replace the MX and SPF records you have. A domain can have only one SPF record.</p>
            <b className="font-head text-[15px] font-semibold">Add these too</b>
            <Records checks={early} />
          </>
        )}
        <span className="text-sm text-ink-soft">{checked ? `Checked ${checked}. Next check in 2 minutes.` : "Checking..."}</span>
      </>
    );
    next = !st.receiving ? (
      <>
        <button className={btn} disabled={busy} onClick={() => setStep(4)}>
          Back
        </button>
        <a className={btn} href="/mail">
          Switch later
        </a>
        <button
          className={btnP}
          disabled={busy}
          onClick={async () => {
            const ok = await askConfirm({
              title: `Turn on receiving for ${domain}?`,
              message: `Do this on the day you switch. Right after this, change the MX and SPF records. Mailboxes ready: ${st.mailboxes.map((m) => m.address).join(", ")}.`,
              confirmLabel: "Turn on receiving",
            });
            if (ok) run({ action: "receive" }, () => load());
          }}
        >
          Turn on receiving
        </button>
      </>
    ) : live ? (
      <button className={btnP} disabled={busy} onClick={() => run({ action: "finish" }, (r) => (window.location.href = String(r.next || "/login?add=1")))}>
        Sign in to my new mailbox
      </button>
    ) : (
      <>
        <button className={btn} disabled={busy} onClick={() => run({ action: "pause" }, () => load())}>
          Put off the switch
        </button>
        <button className={btnP} disabled={busy} onClick={dns}>
          {busy ? "Checking..." : "Check now"}
        </button>
      </>
    );
  }

  return (
    <div className="flex justify-center px-5 py-7">
      <div className="flex w-full max-w-[1080px] flex-wrap items-start gap-6">
        <aside className="flex max-w-[260px] flex-[1_1_220px] flex-col gap-3.5 rounded-[14px] border border-line bg-white p-[18px]">
          <a href="/mail" className="text-[13.5px]">
            Back to mail
          </a>
          <b className="font-head text-base font-semibold">Connect your domain</b>
          <ol className="m-0 flex list-none flex-col gap-0.5 p-0">
            {STEPS.map((s, i) => (
              <li key={s} className="flex min-h-10 items-center gap-2.5">
                <span className={`flex h-[26px] w-[26px] flex-none items-center justify-center rounded-full text-[12.5px] font-bold ${i < step ? "bg-[#2C6B3A] text-white" : i === step ? "bg-orange text-white" : "border-[1.5px] border-line-strong text-muted"}`}>
                  {i + 1}
                </span>
                <span className={`text-sm ${i === step ? "font-semibold" : i < step ? "" : "text-muted"}`}>{s}</span>
              </li>
            ))}
          </ol>
          <p className="m-0 text-[12.5px] leading-normal text-muted">Your personal mailbox stays as it is. Connecting a domain creates an organization, and you become its Org Owner.</p>
        </aside>
        <main className="flex min-w-0 flex-[999_1_560px] flex-col rounded-[14px] border border-line bg-white">
          <div className="px-7 pb-1.5 pt-6">
            <span className="text-[12.5px] font-semibold text-muted">Step {step + 1} of 6</span>
            <h1 className="font-head m-0 mt-1 text-2xl font-semibold">{heading[0]}</h1>
            <p className="m-0 mt-1.5 text-sm text-muted">{heading[1]}</p>
          </div>
          <div className="flex flex-col gap-4 px-7 pb-6 pt-[18px]">
            {error && (
              <div role="alert" className="rounded-[10px] bg-orange-soft px-3.5 py-2.5 text-[13.5px] text-orange-text">
                {error}
              </div>
            )}
            {content}
          </div>
          <div className="mt-auto flex flex-wrap justify-end gap-2 rounded-b-[14px] border-t border-line bg-paper px-7 py-3.5">
            {step > 0 && step < 3 && (
              <button className={btn} onClick={() => (step === 2 ? run({ action: "cancel" }, () => load()) : setStep(step - 1))}>
                {step === 2 ? "Use another domain" : "Back"}
              </button>
            )}
            {next}
          </div>
        </main>
      </div>
    </div>
  );
}
