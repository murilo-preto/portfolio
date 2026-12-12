import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, EB_Garamond } from "next/font/google";
import "./tarot.css";
import TarotHeader from "@/components/tarot/TarotHeader";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
});

const garamond = EB_Garamond({
  variable: "--font-eb-garamond",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: {
    default: "Caderno de Tarot",
    template: "%s · Caderno de Tarot",
  },
  description: "Estudos de Tarot: simule tiragens e consulte o significado das 78 cartas.",
};

export const viewport: Viewport = {
  themeColor: "#140F0B",
};

// Its own root layout, like (main) and namu: none of the portfolio's chrome
// or theme reaches this section.
export default function TarotLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${cormorant.variable} ${garamond.variable}`}>
      <body>
        <TarotHeader />
        {children}
      </body>
    </html>
  );
}
