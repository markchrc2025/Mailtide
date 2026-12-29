"use client";
import { Children, createContext, useContext, useEffect, useState } from "react";
import { Check as CheckIcon, ChevronDown } from "./Icons";

/** classic: tall, with big buttons and a name under each group. simplified: one line. */
export type RibbonMode = "classic" | "simplified";
export const RibbonModeContext = createContext<RibbonMode>("classic");

/** The groups of one ribbon tab, with a divider between them. */
export function RibbonRow({ children }: { children: React.ReactNode }) {
  const mode = useContext(RibbonModeContext);
  const groups = Children.toArray(children).filter(Boolean);
  return (
    <div className={`flex min-w-0 flex-1 ${mode === "classic" ? "items-stretch pt-0.5" : "h-10 items-center"}`}>
      {groups.map((g, i) => (
        <div key={i} className="flex flex-none items-stretch">
          {i > 0 && <span className={`mx-1.5 w-px flex-none bg-line ${mode === "classic" ? "my-1" : "my-2.5"}`} />}
          {g}
        </div>
      ))}
    </div>
  );
}

export function Group({ label, children }: { label: string; children: React.ReactNode }) {
  const mode = useContext(RibbonModeContext);
  if (mode === "simplified")
    return (
      <div role="group" aria-label={label} className="flex items-center gap-0.5">
        {children}
      </div>
    );
  return (
    <div role="group" aria-label={label} className="flex flex-col items-center gap-px">
      <div className="flex h-[70px] items-start gap-0.5">{children}</div>
      <span className="text-[11.5px] leading-4 text-muted">{label}</span>
    </div>
  );
}

type BtnProps = {
  icon: React.ReactNode;
  label: string;
  onClick?: (e: React.MouseEvent) => void;
  disabled?: boolean;
  primary?: boolean;
  caret?: boolean;
  pressed?: boolean;
  /** Not built yet: shown greyed out with a "coming soon" hint, and does nothing. */
  soon?: boolean;
  /** Keep the cursor where it is in the message (formatting buttons). */
  keepFocus?: boolean;
  title?: string;
};

/** A command with its name: a big button on the tall ribbon, a small one on the single line. */
export function Btn({ icon, label, onClick, disabled, primary, caret, pressed, keepFocus, title, soon }: BtnProps) {
  if (soon) {
    onClick = undefined;
    title = `${label}: coming soon`;
  }
  const mode = useContext(RibbonModeContext);
  const hold = keepFocus ? (e: React.MouseEvent) => e.preventDefault() : undefined;
  const state = pressed ? "bg-[#FBF3EE] shadow-[inset_0_0_0_1px_#F0C9B6]" : "hover:bg-bg";
  if (mode === "simplified")
    return (
      <button
        onClick={onClick}
        onMouseDown={hold}
        disabled={disabled}
        aria-disabled={soon || undefined}
        aria-pressed={pressed}
        title={title}
        className={`flex h-[34px] flex-none items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[13.5px] disabled:cursor-default disabled:opacity-40 aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent ${
          primary ? "bg-orange px-3 font-semibold text-white hover:bg-orange-press" : `text-ink ${state} disabled:hover:bg-transparent`
        }`}
      >
        {icon}
        {label}
        {caret && <ChevronDown size={12} />}
      </button>
    );
  return (
    <button
      onClick={onClick}
      onMouseDown={hold}
      disabled={disabled}
      aria-disabled={soon || undefined}
      aria-pressed={pressed}
      title={title}
      className={`flex h-[70px] min-w-[56px] max-w-[84px] flex-none flex-col items-center gap-1 rounded-lg px-1.5 pt-2 text-center text-[12.5px] leading-[1.15] text-ink disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent ${state}`}
    >
      <span className={`flex [&>svg]:h-6 [&>svg]:w-6 ${primary ? "text-orange" : "text-ink-soft"}`}>{icon}</span>
      <span>{label}</span>
      {caret && <ChevronDown size={11} className="-mt-0.5 text-muted" />}
    </button>
  );
}

/** A small icon-only command (formatting), the same on both ribbons. */
export function IconBtn({ icon, label, onClick, disabled, pressed, keepFocus = true, soon }: Omit<BtnProps, "primary" | "caret">) {
  return (
    <button
      onClick={soon ? undefined : onClick}
      onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
      disabled={disabled}
      aria-disabled={soon || undefined}
      aria-label={label}
      aria-pressed={pressed}
      title={soon ? `${label}: coming soon` : label}
      className={`flex h-[30px] w-[30px] flex-none items-center justify-center rounded-[7px] text-ink-soft disabled:cursor-default disabled:opacity-40 aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent ${
        pressed ? "bg-[#FBF3EE] shadow-[inset_0_0_0_1px_#F0C9B6]" : "hover:bg-bg hover:text-ink disabled:hover:bg-transparent"
      }`}
    >
      {icon}
    </button>
  );
}

/** A small command with its name, used where several stack in one group. */
export function SmallBtn({ icon, label, onClick, disabled, pressed, caret, keepFocus, soon }: BtnProps) {
  return (
    <button
      onClick={soon ? undefined : onClick}
      onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
      disabled={disabled}
      aria-disabled={soon || undefined}
      aria-pressed={pressed}
      title={soon ? `${label}: coming soon` : undefined}
      className={`flex h-[23px] flex-none items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 text-[13px] text-ink disabled:cursor-default disabled:opacity-40 aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent ${
        pressed ? "bg-[#FBF3EE] shadow-[inset_0_0_0_1px_#F0C9B6]" : "hover:bg-bg disabled:hover:bg-transparent"
      }`}
    >
      {icon}
      {label}
      {caret && <ChevronDown size={11} />}
    </button>
  );
}

/** Rows of small controls inside a group on the tall ribbon; one line on the simplified ribbon. */
export function Rows({ children }: { children: React.ReactNode }) {
  const mode = useContext(RibbonModeContext);
  const rows = Children.toArray(children).filter(Boolean);
  if (mode === "simplified") return <div className="flex items-center gap-0.5">{rows}</div>;
  return (
    <div className="flex h-[70px] flex-col justify-center gap-0.5">
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-0.5">
          {r}
        </div>
      ))}
    </div>
  );
}

export function Check({ label, checked, onChange, soon }: { label: string; checked: boolean; onChange: (v: boolean) => void; soon?: boolean }) {
  return (
    <label title={soon ? `${label}: coming soon` : undefined} className={`flex h-[23px] flex-none items-center gap-1.5 whitespace-nowrap px-1 text-[13px] text-ink ${soon ? "cursor-default opacity-40" : "cursor-pointer"}`}>
      <input type="checkbox" checked={checked} disabled={soon} onChange={(e) => onChange(e.target.checked)} className="h-[15px] w-[15px] accent-[#E8693A]" />
      {label}
    </label>
  );
}

/**
 * A menu that drops under a ribbon button. It is placed on the page itself (not inside the ribbon),
 * so a ribbon that scrolls sideways cannot cut it off.
 */
export function Menu({ anchor, onClose, label, width = 240, children }: { anchor: DOMRect; onClose: () => void; label: string; width?: number; children: React.ReactNode }) {
  const vw = typeof window === "undefined" ? 1280 : window.innerWidth;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  const left = Math.max(8, Math.min(anchor.left, vw - width - 8));
  // Long lists scroll inside the menu instead of running off the screen.
  const maxHeight = Math.max(160, vh - anchor.bottom - 16);
  // Esc closes only this menu, never the email or window behind it (MTD-133).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  return (
    <>
      <div className="fixed inset-0 z-[60]" onMouseDown={(e) => { e.preventDefault(); onClose(); }} onContextMenu={(e) => e.preventDefault()} />
      <div
        role="menu"
        aria-label={label}
        style={{ left, top: anchor.bottom + 4, width, maxHeight }}
        // Clicking in the menu must not take the cursor out of the message.
        onMouseDown={(e) => e.preventDefault()}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className="scroll-thin fixed z-[61] flex flex-col overflow-y-auto rounded-[10px] border border-line-strong bg-white p-1.5 shadow-[0_14px_36px_rgba(46,36,28,.2)]"
      >
        {children}
      </div>
    </>
  );
}

export const menuItem = "flex h-9 w-full flex-none items-center gap-2 rounded-[7px] px-2.5 text-left text-sm text-ink no-underline hover:bg-paper";

export type Option<T> = { value: T; label: string; note?: string; style?: React.CSSProperties };

/**
 * MailTide's own dropdown, used instead of the browser's: a field showing the current choice,
 * and a menu with a tick on it. keepFocus leaves the cursor in the message (ribbon pickers).
 */
export function Dropdown<T extends string | number>({
  value,
  options,
  onChange,
  label,
  placeholder,
  disabled,
  className = "",
  menuWidth,
  keepFocus,
  id,
}: {
  value: T | null;
  options: Option<T>[];
  onChange: (v: T) => void;
  label: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  menuWidth?: number;
  keepFocus?: boolean;
  id?: string;
}) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const cur = options.find((o) => o.value === value);
  return (
    <>
      <button
        id={id}
        type="button"
        aria-haspopup="menu"
        aria-expanded={!!rect}
        aria-label={`${label}: ${cur?.label ?? placeholder ?? "not set"}`}
        disabled={disabled}
        onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
        onClick={(e) => setRect(rect ? null : e.currentTarget.getBoundingClientRect())}
        className={`flex min-w-0 items-center gap-1.5 text-left disabled:cursor-default disabled:opacity-40 ${className}`}
      >
        <span className={`min-w-0 flex-1 truncate ${cur ? "" : "text-muted"}`} style={cur?.style}>
          {cur?.label ?? placeholder ?? ""}
        </span>
        <ChevronDown size={13} className="flex-none text-muted" />
      </button>
      {rect && (
        <Menu anchor={rect} onClose={() => setRect(null)} label={label} width={menuWidth ?? Math.max(rect.width, 200)}>
          {options.map((o) => (
            <button
              key={String(o.value)}
              role="menuitemradio"
              aria-checked={o.value === value}
              className={menuItem}
              onClick={() => {
                setRect(null);
                onChange(o.value);
              }}
            >
              <span className={`flex flex-none text-orange-text ${o.value === value ? "" : "invisible"}`}>
                <CheckIcon size={16} />
              </span>
              <span className="min-w-0 flex-1 truncate" style={o.style}>
                {o.label}
              </span>
              {o.note && <span className="flex-none rounded-[5px] bg-[#DDE7F3] px-1.5 text-[11px] font-semibold text-[#2F5B8A]">{o.note}</span>}
            </button>
          ))}
        </Menu>
      )}
    </>
  );
}
