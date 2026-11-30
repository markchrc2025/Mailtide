"use client";
import { useEffect, useId, useRef, useState } from "react";
import { avatarColors, initials } from "@/lib/client";
import { bareAddress, defaultHighlight, isEmail, splitTyped, suggest, type Suggestion } from "@/lib/compose";
import { Close } from "./Icons";

const SOURCE_LABEL: Record<Suggestion["source"], string> = { contact: "Contact", org: "Your organization", shared: "Shared mailbox", recent: "Emailed before" };

/**
 * One address line (To, Cc or Bcc). Each address becomes a chip. While typing, matching
 * people are suggested; Tab or Enter locks in the highlighted one and typing carries on.
 */
export default function Recipients({
  label,
  value,
  onChange,
  onPending,
  pool,
  me,
  inputRef,
  trailing,
}: {
  label: string;
  value: string[];
  onChange: (next: string[]) => void;
  /** Text typed but not locked in yet, so Send can still count it. */
  onPending: (text: string) => void;
  pool: Suggestion[];
  me: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  trailing?: React.ReactNode;
}) {
  const id = useId();
  const [text, setTextState] = useState("");
  const [open, setOpen] = useState(false);
  /** The row chosen with the arrow keys or the mouse; null leaves the default. */
  const [hi, setHi] = useState<number | null>(null);
  const own = useRef<HTMLInputElement>(null);
  const input = inputRef ?? own;
  const matches = open ? suggest(pool, text, value) : [];
  const active = hi === null ? defaultHighlight(text, matches) : Math.min(hi, matches.length - 1);

  const setText = (t: string) => {
    setTextState(t);
    onPending(t);
  };
  useEffect(() => setHi(null), [text]);

  function add(list: string[], rest = "") {
    const have = new Set(value.map((v) => v.toLowerCase()));
    const fresh: string[] = [];
    for (const raw of list) {
      const a = bareAddress(raw);
      if (a && !have.has(a.toLowerCase())) {
        have.add(a.toLowerCase());
        fresh.push(a);
      }
    }
    if (fresh.length) onChange([...value, ...fresh]);
    setText(rest);
  }

  function typed(t: string) {
    setOpen(true);
    const { done, rest } = splitTyped(t);
    if (done.length) add(done, rest);
    else setText(t);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    const has = text.trim().length > 0;
    if ((e.key === "Tab" && !e.shiftKey) || e.key === "Enter") {
      // Ctrl or Cmd + Enter sends the email; the composer picks up what is typed here.
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) return;
      if (!has) {
        if (e.key === "Enter") e.preventDefault();
        return;
      }
      e.preventDefault();
      add([active >= 0 && matches[active] ? matches[active].address : text]);
    } else if (e.key === "ArrowDown" && matches.length) {
      e.preventDefault();
      setHi((active + 1) % matches.length);
    } else if (e.key === "ArrowUp" && matches.length) {
      e.preventDefault();
      setHi(active <= 0 ? matches.length - 1 : active - 1);
    } else if (e.key === "Escape" && open && matches.length) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === "Backspace" && !text && value.length) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div className="flex items-start gap-3">
      <label htmlFor={id} className="mt-0.5 flex h-[34px] w-[60px] flex-none items-center justify-center rounded-[7px] border border-line-strong bg-white text-[13.5px] font-semibold text-ink">
        {label}
      </label>
      <div
        className="relative flex min-h-[38px] min-w-0 flex-1 flex-wrap items-center gap-1.5 border-b border-line-strong py-1 focus-within:border-orange"
        onClick={() => input.current?.focus()}
      >
        {value.map((a, i) => {
          const ok = isEmail(a);
          return (
            <span
              key={`${a}:${i}`}
              title={ok ? a : "This is not a complete email address"}
              className={`flex h-[26px] max-w-full items-center gap-0.5 rounded-md border pl-2 pr-0.5 text-[13.5px] ${ok ? "border-orange-line bg-[#FBF3EE]" : "border-[#C4391D] bg-[#FDECE8] text-[#8F2A14]"}`}
            >
              <span className="truncate">{pool.find((p) => p.address === a.toLowerCase())?.name || a}</span>
              <button
                type="button"
                aria-label={`Remove ${a}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(value.filter((_, j) => j !== i));
                }}
                className="flex h-[22px] w-[22px] flex-none items-center justify-center rounded text-muted hover:bg-white hover:text-ink"
              >
                <Close size={12} />
              </button>
            </span>
          );
        })}
        <input
          id={id}
          ref={input}
          value={text}
          role="combobox"
          aria-expanded={matches.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={matches.length && active >= 0 ? `${id}-opt-${active}` : undefined}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          onChange={(e) => typed(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            // Leaving the line locks in what was typed, so nothing is lost.
            if (text.trim()) add([text]);
          }}
          className="h-7 min-w-[140px] flex-1 bg-transparent text-sm text-ink outline-none focus-visible:outline-none"
        />
        {trailing}
        {matches.length > 0 && (
          <div id={`${id}-list`} role="listbox" aria-label={`Suggestions for ${label}`} className="absolute left-0 top-full z-30 mt-1 flex w-[440px] max-w-full flex-col gap-0.5 rounded-[10px] border border-line-strong bg-white p-1.5 shadow-[0_14px_36px_rgba(46,36,28,.2)]">
            {matches.map((m, i) => {
              const [bg, fg] = avatarColors(m.address);
              return (
                <button
                  key={m.address}
                  id={`${id}-opt-${i}`}
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  // Keep the cursor in the line, so typing the next address carries on.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => add([m.address])}
                  onMouseEnter={() => setHi(i)}
                  className={`flex items-center gap-3 rounded-lg px-2.5 py-2 text-left ${i === active ? "bg-[#FBF3EE] shadow-[inset_0_0_0_1.5px_#E8693A]" : "hover:bg-paper"}`}
                >
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full font-head text-[12.5px] font-semibold" style={{ background: bg, color: fg }}>
                    {initials({ name: m.name, address: m.address })}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col leading-snug">
                    <b className="truncate text-sm font-semibold">{m.name || m.address}</b>
                    <span className="truncate text-[13px] text-muted">{m.address}</span>
                  </span>
                  <span className="flex-none text-xs text-muted">{m.address === me.toLowerCase() ? "You" : SOURCE_LABEL[m.source]}</span>
                </button>
              );
            })}
            <span className="mt-0.5 border-t border-line-faint px-2.5 pb-1 pt-1.5 text-xs text-muted">{active >= 0 ? "Press Tab or Enter to add the highlighted person, then keep typing." : "Press Tab or Enter to keep the address as typed. Use the arrow keys to pick a person instead."}</span>
          </div>
        )}
      </div>
    </div>
  );
}
