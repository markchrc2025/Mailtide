"use client";
import { useState } from "react";
import { api, avatarColors, initials, type FullMessage } from "@/lib/client";
import { deliveredNote, foldedLine, replyToDiffers, splitName, type Addr } from "@/lib/recipients";
import { AddPerson, ChevronDown, ChevronUp, CopyIcon, Mail } from "./Icons";
import { Menu, menuItem } from "./Ribbon";
import type { Draft } from "./Composer";

/** The line under the sender: folded "To: ... Cc: ..." that opens into details (MTD-130). */
export function RecipientLine({ m, me, open, onToggle }: { m: FullMessage; me: string; open: boolean; onToggle: () => void }) {
  const line = foldedLine(m.to, m.cc, me);
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      title={open ? "Hide details" : "Show details"}
      className="-ml-1.5 flex min-w-0 max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-left text-[12.5px] text-muted hover:bg-sand hover:text-ink"
    >
      <span className="truncate">{open ? "Hide details" : line}</span>
      {open ? <ChevronUp size={14} className="flex-none" /> : <ChevronDown size={14} className="flex-none" />}
    </button>
  );
}

let contactCache: Set<string> | null = null;

/** The opened details: From, To, Cc, Bcc, Reply to, Delivered to you, Date. */
export function RecipientDetails({ m, me, fullDate, onCompose }: { m: FullMessage; me: string; fullDate: string; onCompose: (d: Draft) => void }) {
  const [menu, setMenu] = useState<{ a: Addr; rect: DOMRect } | null>(null);
  const [known, setKnown] = useState<Set<string> | null>(contactCache);
  const [note, setNote] = useState("");
  const delivered = deliveredNote(m, m.deliveredTo || [], me);
  const rows: [string, Addr[]][] = [
    ["From", m.from],
    ["To", m.to],
    ["Cc", m.cc],
    ["Bcc", m.bcc || []],
    ["Reply to", replyToDiffers(m.from, m.replyTo) ? m.replyTo : []],
  ];

  const openMenu = (a: Addr, el: HTMLElement) => {
    setNote("");
    setMenu({ a, rect: el.getBoundingClientRect() });
    if (!known) {
      api<{ contacts: { emails?: { value: string }[] }[] }>("/api/contacts")
        .then((r) => {
          const s = new Set<string>();
          for (const c of r.contacts || []) for (const e of c.emails || []) s.add(e.value.toLowerCase());
          contactCache = s;
          setKnown(s);
        })
        .catch(() => setKnown(new Set()));
    }
  };

  const copy = async (a: Addr) => {
    setMenu(null);
    try {
      await navigator.clipboard.writeText(a.address);
      setNote(`Copied ${a.address}.`);
    } catch {
      setNote("Could not copy. Select the address and copy it instead.");
    }
  };

  const addContact = async (a: Addr) => {
    setMenu(null);
    try {
      await api("/api/contacts", { method: "POST", body: JSON.stringify({ ...splitName(a.name), emails: [{ type: "", value: a.address }] }) });
      const s = new Set(known || []);
      s.add(a.address.toLowerCase());
      contactCache = s;
      setKnown(s);
      setNote(`Added ${a.name || a.address} to your contacts.`);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Could not add the contact.");
    }
  };

  const isMe = (a: Addr) => !!me && a.address.toLowerCase() === me.toLowerCase();

  return (
    <div className="ml-[49px] border-t border-line pt-2.5">
      <dl className="grid grid-cols-[78px_1fr] gap-x-2.5 gap-y-1.5 text-[13px] leading-snug">
        {rows.map(([label, list]) =>
          list.length ? (
            <div key={label} className="contents">
              <dt className="pt-1 text-muted">{label}</dt>
              <dd className="m-0 flex min-w-0 flex-wrap gap-1.5">
                {list.map((a, i) => {
                  const [bg, fg] = avatarColors(a.address || "?");
                  return (
                    <button
                      key={`${a.address}-${i}`}
                      type="button"
                      onClick={(e) => openMenu(a, e.currentTarget)}
                      aria-haspopup="menu"
                      aria-label={`${a.name || a.address}, ${a.address}`}
                      className={`flex min-w-0 max-w-full items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 text-left hover:border-orange-line ${isMe(a) ? "border-orange-line bg-[#FBEDE6]" : "border-line bg-white"}`}
                    >
                      <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full text-[9.5px] font-bold" style={{ background: bg, color: fg }}>
                        {isMe(a) ? "ME" : initials(a)}
                      </span>
                      <span className="truncate">
                        {isMe(a) ? "me" : a.name || a.address}
                        {(a.name || isMe(a)) && <span className="ml-1.5 text-[12px] text-muted">{a.address}</span>}
                      </span>
                    </button>
                  );
                })}
              </dd>
            </div>
          ) : null,
        )}
        {delivered && (
          <>
            <dt className="text-muted">Delivered to</dt>
            <dd className="m-0 break-words">{delivered}</dd>
          </>
        )}
        <dt className="text-muted">Date</dt>
        <dd className="m-0">{fullDate}</dd>
      </dl>
      {note && (
        <p role="status" className="mt-1.5 text-[12.5px] text-muted">
          {note}
        </p>
      )}
      {menu && (
        <Menu anchor={menu.rect} onClose={() => setMenu(null)} label={`Options for ${menu.a.address}`} width={230}>
          <button
            role="menuitem"
            className={menuItem}
            onClick={() => {
              const a = menu.a;
              setMenu(null);
              onCompose({ to: a.address });
            }}
          >
            <Mail size={15} /> Send email
          </button>
          <button role="menuitem" className={menuItem} onClick={() => copy(menu.a)}>
            <CopyIcon size={15} /> Copy address
          </button>
          {!isMe(menu.a) && known && !known.has(menu.a.address.toLowerCase()) && (
            <button role="menuitem" className={menuItem} onClick={() => addContact(menu.a)}>
              <AddPerson size={15} /> Add to contacts
            </button>
          )}
        </Menu>
      )}
    </div>
  );
}
