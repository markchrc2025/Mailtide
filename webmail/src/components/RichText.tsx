"use client";
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";

export type RichHandle = {
  /** Runs a formatting command on the selection (bold, insertUnorderedList, foreColor, ...). */
  exec: (command: string, value?: string) => void;
  insertText: (text: string) => void;
  focus: (atStart?: boolean) => void;
  root: () => HTMLDivElement | null;
  /** Tell the composer the content changed after a direct change to the page. */
  changed: () => void;
};

/**
 * The message body: an editable area that keeps simple formatting.
 * It remembers where the cursor was, so ribbon commands still act there after a click elsewhere.
 */
const RichText = forwardRef<RichHandle, { id?: string; initialHtml: string; onChange: (html: string) => void; label: string; placeholder?: string }>(function RichText(
  { id, initialHtml, onChange, label, placeholder },
  ref,
) {
  const el = useRef<HTMLDivElement>(null);
  const range = useRef<Range | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // The content is set once; after that the page itself holds what was typed.
  useLayoutEffect(() => {
    if (el.current) el.current.innerHTML = initialHtml;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const keep = () => {
      const s = document.getSelection();
      if (s && s.rangeCount && el.current && el.current.contains(s.anchorNode)) range.current = s.getRangeAt(0).cloneRange();
    };
    document.addEventListener("selectionchange", keep);
    return () => document.removeEventListener("selectionchange", keep);
  }, []);

  const emit = () => el.current && onChangeRef.current(el.current.innerHTML);
  const restore = () => {
    const node = el.current;
    if (!node) return;
    node.focus();
    const s = document.getSelection();
    if (s && range.current && node.contains(range.current.startContainer)) {
      s.removeAllRanges();
      s.addRange(range.current);
    }
  };

  useImperativeHandle(ref, () => ({
    exec(command, value) {
      restore();
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand(command, false, value);
      emit();
    },
    insertText(text) {
      restore();
      document.execCommand("insertText", false, text);
      emit();
    },
    focus(atStart) {
      const node = el.current;
      if (!node) return;
      node.focus();
      if (atStart) {
        const s = document.getSelection();
        const r = document.createRange();
        r.setStart(node, 0);
        r.collapse(true);
        s?.removeAllRanges();
        s?.addRange(r);
      }
    },
    root: () => el.current,
    changed: emit,
  }));

  return (
    <div
      id={id}
      ref={el}
      role="textbox"
      aria-multiline="true"
      aria-label={label}
      data-placeholder={placeholder}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      onInput={emit}
      onPaste={(e) => {
        // Pasted content comes in as plain text, so nothing from another page is carried into the email.
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      }}
      className="mt-rich min-h-[220px] flex-1 px-4 py-3 text-[14.5px] leading-relaxed text-ink outline-none focus-visible:outline-none"
    />
  );
});
export default RichText;
