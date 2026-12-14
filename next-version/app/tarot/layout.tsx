import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, EB_Garamond } from "next/font/google";
import "./tarot.css";
import TarotHeader from "@/components/tarot/TarotHeader";
import TarotFooter from "@/components/tarot/TarotFooter";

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
    default: "Tarot",
    template: "%s · Tarot",
  },
  description: "Estudos de Tarot: simule tiragens e consulte o significado das 78 cartas.",
};

export const viewport: Viewport = {
  themeColor: "#140F0B",
};

// Its own root layout, like (main) and namu: none of the portfolio's chrome
// or theme reaches this section. data-scroll-behavior: the page scrolls
// smoothly to its sections (tarot.css), and this tells Next to turn that off
// while it changes routes, so arriving from a card page doesn't glide.
export default function TarotLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" data-scroll-behavior="smooth" className={`${cormorant.variable} ${garamond.variable}`}>
      <body>
        <div className="flex min-h-dvh flex-col overflow-x-clip">
          <TarotHeader />
          <div className="flex-1">{children}</div>
          <TarotFooter />
        </div>
      </body>
    </html>
  );
}
