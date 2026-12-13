import type { Metadata } from "next";
import Link from "next/link";
import { DECKS } from "@/lib/tarot/decks";
import { LaurelRule, PressedFern } from "@/components/tarot/Botanical";

export const metadata: Metadata = {
  title: "Sobre",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="label text-sepia-label">{title}</h2>
      {children}
    </section>
  );
}

export default function AboutPage() {
  const illustrated = DECKS.filter((deck) => deck.illustrated);

  return (
    <main className="mx-auto max-w-[760px] px-4 pb-8 pt-6 sm:px-10 sm:pt-10">
      <article className="rise paper relative flex flex-col gap-8 overflow-hidden rounded-md bg-parchment px-6 py-8 text-prose text-sepia shadow-[0_24px_50px_rgba(0,0,0,0.5)] sm:px-10 sm:py-10">
        {/* A frond pressed in the notebook, in the corner the title leaves free. */}
        <PressedFern className="absolute -right-4 -top-12 h-[170px] w-[110px] rotate-[200deg] sm:-top-8 sm:right-4 sm:h-[220px] sm:w-[140px]" />
        <h1 className="relative font-display text-title font-semibold">Sobre</h1>

        <Section title="O caderno">
          <p>
            Um lugar para estudar Tarot fazendo leituras. Na{" "}
            <Link href="/tarot" className="text-wine underline underline-offset-4">
              tiragem
            </Link>
            , você monta um layout, revela as cartas uma a uma e lê o significado de cada uma dentro
            da posição em que caiu. Na{" "}
            <Link href="/tarot/biblioteca" className="text-wine underline underline-offset-4">
              biblioteca
            </Link>
            , consulta as 78 cartas, com o sentido normal e o invertido lado a lado.
          </p>
          <p>
            Nada é salvo: cada tiragem existe só enquanto a página está aberta. Apenas o baralho
            escolhido fica guardado no seu navegador.
          </p>
        </Section>

        <LaurelRule tone="paper" />

        <Section title="Os textos">
          <p>
            Os significados seguem a tradição Rider-Waite-Smith, com a Força como VIII e a Justiça
            como XI, e foram escritos para este caderno, não copiados de livros.
          </p>
        </Section>

        <LaurelRule tone="paper" />

        <Section title="Créditos">
          <ul className="flex flex-col gap-3">
            {illustrated.map((deck) => (
              <li key={deck.id}>
                {deck.credit!.map((part, i) =>
                  part.href ? (
                    <a
                      key={i}
                      href={part.href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-wine underline underline-offset-4"
                    >
                      {part.text}
                    </a>
                  ) : (
                    <span key={i}>{part.text}</span>
                  ),
                )}
              </li>
            ))}
          </ul>
          <p className="text-small text-sepia-soft">
            Imagens obtidas da coleção{" "}
            <a
              href="https://github.com/mixvlad/TarotCards"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4"
            >
              mixvlad/TarotCards
            </a>{" "}
            e reduzidas para a web.
          </p>
        </Section>

        <LaurelRule tone="paper" />

        <Section title="Dedicatória">
          <figure className="flex flex-col gap-2">
            <blockquote className="font-display text-voice italic text-sepia lining-nums">
              Feito com muito carinho pra minha Naninha S2
            </blockquote>
            <figcaption className="self-end font-display text-voice italic text-sepia-mid">
              — Muri
            </figcaption>
          </figure>
        </Section>
      </article>
    </main>
  );
}
