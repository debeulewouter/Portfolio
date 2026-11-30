import type { NextConfig } from "next";

// The site is exported as plain files (out/), so GitHub Pages can serve it without a server.
// Pages become work.html, me.html and contact.html: the same addresses as before.
const config: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  reactStrictMode: true,
  devIndicators: false,
  agentRules: false,
};

export default config;
