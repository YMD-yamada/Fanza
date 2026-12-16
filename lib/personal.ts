"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * 使う人ごとの「いつもの設定」を端末に覚えておく小さな道具。
 * サーバーには送らない（ログインしていなくても使える）。
 */
const PREFIX = "yorunavi_";

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function write<T>(key: string, value: T) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // 容量オーバーやプライベートブラウズでは覚えないだけ
  }
}

/** useState と同じ使い方で、前回の値を覚えている状態 */
export function useRemembered<T>(key: string, initial: T): [T, (next: T) => void, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setTimeout(() => {
      setValue(read(key, initial));
      setReady(true);
    }, 0);
    // 初回だけ読む
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = useCallback(
    (next: T) => {
      setValue(next);
      write(key, next);
    },
    [key],
  );

  return [value, update, ready];
}

/**
 * 「前に開いたときから増えたもの」に NEW を付けるための記録。
 * 初めて開いたときは何も NEW にしない（全部 NEW だと意味がないため）。
 */
export function useSeen(key: string) {
  const [seen, setSeen] = useState<Set<string> | null>(null);

  useEffect(() => {
    setTimeout(() => {
      const stored = read<string[] | null>(`seen_${key}`, null);
      setSeen(stored ? new Set(stored) : new Set(["__first__"]));
    }, 0);
  }, [key]);

  const isNew = useCallback(
    (id: string) => Boolean(seen && !seen.has("__first__") && !seen.has(id)),
    [seen],
  );

  const remember = useCallback(
    (ids: string[]) => {
      const prev = read<string[]>(`seen_${key}`, []);
      const merged = Array.from(new Set([...ids, ...prev])).slice(0, 800);
      write(`seen_${key}`, merged);
    },
    [key],
  );

  return { isNew, remember, ready: seen !== null };
}

/** よく使うものを上に出すための回数記録 */
export function bumpUsage(key: string, name: string) {
  const counts = read<Record<string, number>>(`usage_${key}`, {});
  counts[name] = (counts[name] ?? 0) + 1;
  write(`usage_${key}`, counts);
}

export function readUsage(key: string): Record<string, number> {
  return read<Record<string, number>>(`usage_${key}`, {});
}
