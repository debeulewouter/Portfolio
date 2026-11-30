import type { Metadata } from "next";
import { Intro } from "@/components/site/intro";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { url: "/", title: "Wouter De Beule · Portfolio" },
};

export default function Home() {
  return <Intro />;
}
