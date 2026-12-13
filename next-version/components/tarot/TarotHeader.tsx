"use client";

import Link from "next/link";
import { Drape } from "./Botanical";
import { usePathname } from "next/navigation";
import { DeckSelect } from "./DeckControls";

const LINKS = [
  { href: "/tarot", label: "Tiragem" },
  { href: "/tarot/biblioteca", label: "Biblioteca" },
  { href: "/tarot/sobre", label: "Sobre" },
];

// A brass rule under the link: drawn out from the centre on hover, full under
// the page you are on.
const underline =
  "bg-[linear-gradient(var(--color-brass),var(--color-brass))] bg-[position:50%_100%] bg-no-repeat pb-1 transition-[background-size,color] duration-300";

export default function TarotHeader() {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/tarot" ? pathname === "/tarot" : pathname.startsWith(href);

  return (
    <header className="mx-auto w-full max-w-[1200px] px-4 sm:px-10">
      {/* Phone: the title and the deck on one row, the sections below.
          Wider: title left, sections and deck right. */}
      <div className="relative flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-line-soft pb-3 pt-4 sm:pb-6 sm:pt-7">
        {/* The rule is a shelf edge: ivy lies along its end and falls over
            it, past the corner of whatever stands below on the right. Above
            the page's panels (z-10), so it brushes them rather than hiding. */}
        <div className="absolute -bottom-px right-0 z-10">
          <Drape run={64} drop={14} seed={4} leafScale={0.75} className="sm:hidden" />
          <Drape run={110} drop={150} seed={4} className="hidden sm:block" />
        </div>
        <Link href="/tarot" className="flex items-center sm:mr-auto">
          <span className="font-display text-brand italic text-parchment">Tarot</span>
        </Link>
        <DeckSelect className="sm:order-last" />
        <nav className="-ml-1 flex w-full gap-6 text-ui sm:ml-0 sm:w-auto sm:gap-7" aria-label="Seções">
          {LINKS.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`${underline} px-1 py-2 ${
                  active
                    ? "bg-[length:100%_1px] text-parchment"
                    : "bg-[length:0%_1px] text-sand hover:bg-[length:100%_1px] hover:text-parchment"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
