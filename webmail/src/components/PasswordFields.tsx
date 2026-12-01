"use client";
import { useState } from "react";
import { PW_MIN } from "@/lib/pwrule";

/** New-password fields with live rules. withCurrent false: the temporary-password screen, where the current one is known. */
export function usePasswordFields(temporary: boolean) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const rules = [
    { ok: next.length >= PW_MIN, label: `At least ${PW_MIN} characters` },
    { ok: next.length > 0 && (temporary || next !== current), label: temporary ? "Not the temporary password" : "Different from your current password" },
    { ok: next.length > 0 && next === again, label: "The two passwords match" },
  ];
  const ready = rules.every((r) => r.ok) && (temporary || current.length > 0);
  return { temporary, current, setCurrent, next, setNext, again, setAgain, rules, ready, reset: () => (setCurrent(""), setNext(""), setAgain("")) };
}

export function PasswordFields({ f }: { f: ReturnType<typeof usePasswordFields> }) {
  const inp = "h-11 w-full rounded-[10px] border border-line-strong bg-white px-3 text-[15px] outline-none focus:border-orange";
  const lab = "mb-1 block text-[13px] font-semibold";
  return (
    <div className="flex flex-col gap-3">
      {!f.temporary && (
        <label>
          <span className={lab}>Current password</span>
          <input type="password" autoComplete="current-password" value={f.current} onChange={(e) => f.setCurrent(e.target.value)} className={inp} />
        </label>
      )}
      <div className={f.temporary ? "flex flex-col gap-3" : "grid gap-3 sm:grid-cols-2"}>
        <label>
          <span className={lab}>New password</span>
          <input type="password" autoComplete="new-password" value={f.next} onChange={(e) => f.setNext(e.target.value)} className={inp} />
        </label>
        <label>
          <span className={lab}>Type it again</span>
          <input type="password" autoComplete="new-password" value={f.again} onChange={(e) => f.setAgain(e.target.value)} className={inp} />
        </label>
      </div>
      <ul className="m-0 list-none p-0 text-[13px]">
        {f.rules.map((r) => (
          <li key={r.label} className={r.ok ? "text-[#2f7d4f]" : "text-muted"}>
            {r.ok ? "✓" : "○"} {r.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
