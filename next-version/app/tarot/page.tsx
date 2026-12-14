import type { Metadata } from "next";
import { LaurelRule } from "@/components/tarot/Botanical";
import Reading from "./Reading";
import Library from "./Library";
import About from "./About";

// The layout's title template reaches child segments only, not this page,
// which sits in the layout's own segment: so the title is written out.
export const metadata: Metadata = {
  title: { absolute: "Tarot" },
};

/** A rule between two sections, at the width of the page's content. */
function Divider() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-10 sm:py-16">
      <LaurelRule />
    </div>
  );
}

/**
 * The whole section is one page, read top to bottom: the reading, the library,
 * then the notes. The header's links scroll to each part by its id.
 */
export default function TarotPage() {
  return (
    <main>
      <section id="tiragem" aria-labelledby="tiragem-titulo">
        <h2 id="tiragem-titulo" className="sr-only">
          Tiragem
        </h2>
        <Reading />
      </section>
      <Divider />
      <section id="biblioteca" aria-labelledby="biblioteca-titulo">
        <Library />
      </section>
      <Divider />
      <section id="sobre" aria-labelledby="sobre-titulo">
        <About />
      </section>
    </main>
  );
}
