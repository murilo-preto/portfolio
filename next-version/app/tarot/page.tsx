import type { Metadata } from "next";
import Reading from "./Reading";

export const metadata: Metadata = {
  title: "Tiragem",
};

export default function TarotPage() {
  return <Reading />;
}
