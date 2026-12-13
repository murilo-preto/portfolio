import type { Metadata } from "next";
import Reading from "./Reading";

// The layout's title template reaches child segments only, not this page,
// which sits in the layout's own segment: so the suffix is written out.
export const metadata: Metadata = {
  title: { absolute: "Tiragem · Tarot" },
};

export default function TarotPage() {
  return <Reading />;
}
