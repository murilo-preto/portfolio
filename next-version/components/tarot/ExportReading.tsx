"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Drawn } from "@/lib/tarot/draw";
import type { Layout } from "@/lib/tarot/types";
import ReadingSheet from "./ReadingSheet";
import ShareImage from "./ShareImage";
import { quietButton } from "./Controls";
import Icon from "./Icon";
import { blobToBase64, tarotApp } from "@/lib/tarot/native";

// Two ways out for a finished reading:
// - PDF: the whole <ReadingSheet>, meanings and all, is mounted on <body> as
//   .print-sheet, which tarot.css makes the only thing printed; the browser's
//   print dialog saves it as PDF.
// - PNG: <ShareImage>, the cards and their keywords at a phone's width, made
//   to be read in a chat, is rendered off-screen and pictured by html-to-image
//   (loaded on demand, so it costs nothing until used).
// In the Android app both go through its bridge instead (lib/tarot/native.ts).

function baseName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `tiragem-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function printReading(date: Date) {
  const app = tarotApp();
  if (app) app.print(baseName(date));
  else window.print();
}

async function waitForImages(node: HTMLElement) {
  await document.fonts.ready;
  await Promise.all(
    Array.from(node.querySelectorAll("img")).map((img) =>
      img.complete ? Promise.resolve() : img.decode().catch(() => undefined),
    ),
  );
}

/** On a phone the share sheet is how an image reaches the gallery; elsewhere, download. */
async function deliver(blob: Blob, name: string) {
  const app = tarotApp();
  if (app) {
    app.shareImage(await blobToBase64(blob), name);
    return;
  }
  const file = new File([blob], name, { type: "image/png" });
  const touch = window.matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Tiragem" });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      // Share refused for another reason: fall through to a download.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ExportReading({
  layout,
  cards,
  question,
  date,
}: {
  layout: Layout;
  cards: Drawn[];
  question: string;
  date: Date;
}) {
  const [making, setMaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pngRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!making) return;
    let cancelled = false;
    (async () => {
      try {
        const node = pngRef.current!;
        await waitForImages(node);
        const { toBlob } = await import("html-to-image");
        const blob = await toBlob(node, { pixelRatio: 2 });
        if (!blob) throw new Error("empty image");
        if (!cancelled) await deliver(blob, `${baseName(date)}.png`);
      } catch {
        if (!cancelled) setError("Não foi possível gerar a imagem. Tente de novo.");
      } finally {
        if (!cancelled) setMaking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [making, date]);

  const sheet = { layout, cards, question, date };

  return (
    <>
      <div className="flex flex-col items-center gap-1">
        <span className="label text-sand">Guardar esta tiragem</span>
        <div className="flex flex-wrap justify-center gap-1">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setMaking(true);
            }}
            disabled={making}
            className={quietButton}
          >
            <Icon name="download" />
            {making ? "Gerando imagem…" : "Imagem (PNG)"}
          </button>
          <button type="button" onClick={() => printReading(date)} className={quietButton}>
            <Icon name="print" />
            Imprimir ou PDF
          </button>
        </div>
        {error && (
          <p role="alert" className="text-small text-gold">
            {error}
          </p>
        )}
      </div>

      {createPortal(
        <div className="print-sheet hidden print:block">
          <ReadingSheet {...sheet} />
        </div>,
        document.body,
      )}

      {making &&
        createPortal(
          <div aria-hidden="true" className="share-sheet pointer-events-none fixed left-[-10000px] top-0 w-[540px]">
            <ShareImage ref={pngRef} layout={layout} cards={cards} question={question} />
          </div>,
          document.body,
        )}
    </>
  );
}
