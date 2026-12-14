import type { Metadata } from "next";
import Quiz from "./Quiz";

export const metadata: Metadata = {
  title: "Jogo",
};

/**
 * The study game: rounds of questions on the cards' keywords, orientation,
 * element and number. Nothing is kept: a round lasts as long as the page.
 */
export default function JogoPage() {
  return (
    <main className="mx-auto max-w-[1200px] px-4 sm:px-10">
      <Quiz />
    </main>
  );
}
