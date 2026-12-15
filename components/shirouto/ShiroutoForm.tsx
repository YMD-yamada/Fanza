"use client";

import { useRef, useState } from "react";

import { extractCodes, splitQueries } from "@/lib/shirouto/extract";

const MAX_LINES = 10;
const MAX_FILES = 20;

type Note = { name: string; found: string[]; how: string };

/** 動画の1コマ（0.5秒あたり）を画像にする。読めなければ null */
async function videoFrame(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("video"));
    });
    video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
    });
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ShiroutoForm({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function addLines(values: string[]) {
    if (values.length === 0) return;
    setText((prev) => splitQueries([prev, ...values].join("\n"), MAX_LINES).join("\n"));
  }

  async function onFiles(list: FileList | File[] | null) {
    if (!list || list.length === 0) return;
    const files = [...list].slice(0, MAX_FILES);
    const result: Note[] = [];
    // 文字の読み取り（OCR）は、ファイル名で見つからなかった写真・動画だけ。端末の中で動き、ファイルは送らない
    let worker: { recognize: (img: Blob) => Promise<{ data: { text: string } }>; terminate: () => Promise<unknown> } | null =
      null;
    try {
      for (const [i, file] of files.entries()) {
        const fromName = extractCodes(file.name);
        if (fromName.length > 0) {
          result.push({ name: file.name, found: fromName, how: "ファイル名" });
          continue;
        }
        const isVideo = file.type.startsWith("video/");
        const isImage = file.type.startsWith("image/");
        if (!isVideo && !isImage) {
          result.push({ name: file.name, found: [], how: "対応していない種類" });
          continue;
        }
        setBusy(`${i + 1}/${files.length} 件目の文字を読み取り中…（はじめは準備に少しかかります）`);
        const image = isVideo ? await videoFrame(file) : file;
        if (!image) {
          result.push({ name: file.name, found: [], how: "動画を開けませんでした" });
          continue;
        }
        if (!worker) {
          const { createWorker } = await import("tesseract.js");
          worker = await createWorker("eng");
        }
        const { data } = await worker.recognize(image);
        result.push({ name: file.name, found: extractCodes(data.text), how: isVideo ? "動画の最初の画面の文字" : "写真の文字" });
      }
    } catch {
      result.push({ name: "（読み取り）", found: [], how: "文字の読み取りに失敗しました" });
    } finally {
      await worker?.terminate();
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
    }
    setNotes(result);
    addLines(result.flatMap((r) => r.found));
  }

  const count = splitQueries(text, 100).length;

  return (
    <form action="/shirouto" method="get" className="flex flex-col gap-2">
      <textarea
        name="q"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => {
          const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/"));
          if (files.length > 0) {
            e.preventDefault();
            void onFiles(files);
          }
        }}
        rows={Math.min(Math.max(text.split("\n").length + 1, 3), MAX_LINES)}
        maxLength={3000}
        placeholder={"FANZAのURL・品番・作品名（1行に1つ、10件まで）\n例: SDMU-123"}
        className="min-w-0 rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-pink-500 focus:outline-none"
      />
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void onFiles(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-3 py-4 text-center transition-colors ${
          dragging ? "border-pink-400 bg-pink-500/10" : "border-neutral-700 bg-neutral-900/50"
        }`}
      >
        <p className="text-sm text-neutral-200">📎 写真・動画から品番を読み取る</p>
        <p className="text-[11px] text-neutral-500">ここにドラッグ、または上の入力欄に画像を貼り付けてもOK。まとめて20件まで</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={Boolean(busy)}
            className="rounded-xl bg-neutral-800 px-4 py-2.5 text-sm font-semibold text-neutral-100 hover:bg-neutral-700 disabled:opacity-50"
          >
            🖼 写真・動画を選ぶ
          </button>
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            disabled={Boolean(busy)}
            className="rounded-xl bg-neutral-800 px-4 py-2.5 text-sm font-semibold text-neutral-100 hover:bg-neutral-700 disabled:opacity-50"
          >
            📷 カメラで撮る
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => void onFiles(e.target.files)}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => void onFiles(e.target.files)}
        />
      </div>
      <button
        type="submit"
        disabled={Boolean(busy) || count === 0}
        className="rounded-xl bg-pink-600 px-4 py-3 text-sm font-semibold text-white hover:bg-pink-500 disabled:opacity-50"
      >
        {count > 1 ? `${Math.min(count, MAX_LINES)}件を調べる` : "調べる"}
      </button>
      {count > MAX_LINES ? <p className="text-xs text-amber-300">一度に調べられるのは10件までです。11件目からは外れます。</p> : null}
      {busy ? <p className="text-xs text-pink-300">{busy}</p> : null}
      {notes.length > 0 ? (
        <ul className="rounded-xl border border-neutral-800 bg-neutral-900 p-2 text-[11px] text-neutral-400">
          {notes.map((n, i) => (
            <li key={`${n.name}-${i}`} className="truncate">
              {n.found.length > 0 ? "✓" : "—"} {n.name}: {n.found.length > 0 ? `${n.found.join("、")}（${n.how}）` : `品番が見つかりませんでした（${n.how}）`}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-[11px] text-neutral-500">
        写真・動画はこの端末の中で、ファイル名と写っている文字（品番）だけを読みます。どこにも送らず、顔は見ません。
      </p>
    </form>
  );
}
