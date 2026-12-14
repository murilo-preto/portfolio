"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Drape } from "./Botanical";
import { usePathname } from "next/navigation";
import { DeckSelect } from "./DeckControls";

// The sections of /tarot, in page order. The links scroll to them; on a card
// page they lead back to /tarot, at that section.
const SECTIONS = [
  { id: "tiragem", label: "Tiragem" },
  { id: "biblioteca", label: "Biblioteca" },
  { id: "sobre", label: "Sobre" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

// A brass rule under the link: drawn out from the centre on hover, full under
// the section you are reading.
const underline =
  "bg-[linear-gradient(var(--color-brass),var(--color-brass))] bg-[position:50%_100%] bg-no-repeat pb-1 transition-[background-size,color] duration-300";
const currentLink = "bg-[length:100%_1px] text-parchment";
const otherLink = "bg-[length:0%_1px] text-sand hover:bg-[length:100%_1px] hover:text-parchment";

/**
 * The section being read: the last one whose top has risen past a line a
 * third of the way down the window, or the last section once the page can
 * scroll no further (Sobre is short, and its top may never reach that line).
 */
function currentSection(): SectionId {
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  if (atBottom) return SECTIONS[SECTIONS.length - 1].id;
  const line = window.innerHeight / 3;
  let current: SectionId = SECTIONS[0].id;
  for (const { id } of SECTIONS) {
    const el = document.getElementById(id);
    if (el && el.getBoundingClientRect().top <= line) current = id;
  }
  return current;
}

export default function TarotHeader() {
  const pathname = usePathname();
  const onPage = pathname === "/tarot";
  const onGame = pathname.startsWith("/tarot/jogo");
  const headerRef = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [spied, setSpied] = useState<SectionId>("tiragem");

  // The header stays at the top of the window. Its height goes to --header-h,
  // which the section scroll stops and the reading's sticky panel clear.
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--header-h", `${header.offsetHeight}px`);
    });
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--header-h");
    };
  }, []);

  useEffect(() => {
    const update = () => {
      setScrolled(window.scrollY > 8);
      if (onPage) setSpied(currentSection());
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [onPage]);

  const active: SectionId | null = onPage
    ? spied
    : pathname.startsWith("/tarot/biblioteca")
      ? "biblioteca"
      : null;

  return (
    // Clear at the top, where the candlelight shows through; the room's
    // colour once the page passes under it.
    <header
      ref={headerRef}
      data-chrome
      className={`sticky top-0 z-30 transition-colors duration-300 motion-reduce:transition-none ${
        scrolled ? "bg-ink" : "bg-transparent"
      }`}
    >
      <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-10">
        {/* Phone: the title and the deck on one row, the sections below.
            Wider: title left, sections and deck right. */}
        <div className="relative flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-line-soft pb-3 pt-4 sm:pb-6 sm:pt-7">
          {/* The rule is a shelf edge: ivy lies along its end and falls over
              it, past the corner of whatever stands below on the right. Above
              the page's panels (z-10), so it brushes them rather than hiding.
              It belongs to the top of the page: once the page scrolls, it
              fades, rather than hang over whatever passes beneath. */}
          <div
            className={`pointer-events-none absolute -bottom-px right-0 z-10 transition-opacity duration-300 motion-reduce:transition-none ${
              scrolled ? "opacity-0" : "opacity-100"
            }`}
          >
            <Drape run={64} drop={14} seed={4} leafScale={0.75} className="sm:hidden" />
            <Drape run={110} drop={150} seed={4} className="hidden sm:block" />
          </div>
          <Link href="/tarot#tiragem" className="flex items-center sm:mr-auto">
            <span className="font-display text-brand italic text-parchment">Tarot</span>
          </Link>
          <DeckSelect className="sm:order-last" />
          <nav className="-ml-1 flex w-full gap-6 text-ui sm:ml-0 sm:w-auto sm:gap-7" aria-label="Seções">
            {SECTIONS.map(({ id, label }) => {
              const current = active === id;
              return (
                <Link
                  key={id}
                  href={`/tarot#${id}`}
                  aria-current={current ? (onPage ? "location" : "page") : undefined}
                  className={`${underline} px-1 py-2 ${current ? currentLink : otherLink}`}
                >
                  {label}
                </Link>
              );
            })}
            {/* The game is a page of its own, not a part of /tarot. */}
            <Link
              href="/tarot/jogo"
              aria-current={onGame ? "page" : undefined}
              className={`${underline} px-1 py-2 ${onGame ? currentLink : otherLink}`}
            >
              Jogo
            </Link>
          </nav>
        </div>
      </div>
    </header>
  );
}
