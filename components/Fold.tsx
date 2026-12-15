"use client";

import { useCallback, useSyncExternalStore, type ReactNode } from "react";

/** 見出しを押すと開け閉めできる囲み。開け閉めは端末に覚える（キー fanza_folds_v1）。 */
const FOLD_KEY = "fanza_folds_v1";
const FOLD_EVENT = "fanza-folds";

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(FOLD_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(FOLD_EVENT, cb);
  };
}

function readAll(): Record<string, boolean> {
  try {
    const v = JSON.parse(localStorage.getItem(FOLD_KEY) ?? "{}") as unknown;
    return v && typeof v === "object" ? (v as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function useFold(id: string, defaultOpen = true): [boolean, () => void] {
  const open = useSyncExternalStore(
    subscribe,
    () => {
      const v = readAll()[id];
      return typeof v === "boolean" ? v : defaultOpen;
    },
    () => defaultOpen,
  );
  const toggle = useCallback(() => {
    const all = readAll();
    const current = typeof all[id] === "boolean" ? all[id] : defaultOpen;
    all[id] = !current;
    try {
      localStorage.setItem(FOLD_KEY, JSON.stringify(all));
    } catch {
      // 保存できない端末では開け閉めを覚えない
    }
    window.dispatchEvent(new Event(FOLD_EVENT));
  }, [id, defaultOpen]);
  return [open, toggle];
}

type Props = {
  id: string;
  title: ReactNode;
  /** 見出しの右に出す小さな情報（件数など）。閉じていても見える。 */
  meta?: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
};

export function Fold({ id, title, meta, defaultOpen = true, className = "", children }: Props) {
  const [open, toggle] = useFold(id, defaultOpen);
  return (
    <section className={`space-y-3 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="flex min-w-0 items-center gap-1.5 text-left text-sm font-semibold text-neutral-100 hover:text-white"
        >
          <span aria-hidden className={`text-[10px] text-neutral-500 transition-transform ${open ? "rotate-90" : ""}`}>▶</span>
          {title}
          {!open ? <span className="text-[11px] font-normal text-neutral-500">（たたみ中）</span> : null}
        </button>
        {meta ? <div className="text-xs text-neutral-500">{meta}</div> : null}
      </div>
      {open ? children : null}
    </section>
  );
}
