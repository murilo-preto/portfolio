"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/tarot", label: "Tiragem" },
  { href: "/tarot/biblioteca", label: "Biblioteca" },
];

export default function TarotHeader() {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/tarot" ? pathname === "/tarot" : pathname.startsWith(href);

  return (
    <header className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-[#3a2c20] px-4 py-5 sm:px-10 sm:py-7">
      <Link href="/tarot" className="flex items-baseline gap-3.5 no-underline">
        <span className="font-display text-[26px] italic text-parchment sm:text-[30px]">
          Caderno de Tarot
        </span>
        <span className="label hidden text-sand sm:inline">Estudos</span>
      </Link>
      <nav className="flex gap-7 text-[17px]" aria-label="Seções">
        {LINKS.map((link) => {
          const active = isActive(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "border-b border-brass pb-1 text-parchment"
                  : "border-b border-transparent pb-1 text-sand hover:text-parchment"
              }
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
