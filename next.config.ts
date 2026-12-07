import type { NextConfig } from "next";

/** Development needs `unsafe-eval` for React's debugging help. Production does not. */
const isDev = process.env.NODE_ENV === "development";

/**
 * The policy the app runs under, written without a nonce on purpose.
 *
 * Next's own guidance is that a nonce has to be minted per view, which forces
 * dynamic rendering, which would give up the partial prerender this page is built
 * around, and it also means adding a proxy file to inject it. The app ships no
 * inline script of its own and React escapes everything it renders, so the inline
 * allowance is spent on the framework's bootstrap rather than on application
 * code. That makes `script-src` a defence in depth setting here, not an XSS
 * barrier, and this note is here so nobody reads more into it than it is worth.
 *
 * Every other directive does real work: nothing may frame the page, nothing may
 * be embedded as an object, form posts go nowhere, and images and connections are
 * pinned to this host plus the static logo host the coin table reads from.
 */
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://s2.coinmarketcap.com",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

/** Sent on every route. The framing directives are what stop clickjacking. */
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  /* The framework stops advertising itself with an X-Powered-By header. */
  poweredByHeader: false,

  async headers() {
    return [{ source: "/(.*)", headers: SECURITY_HEADERS }];
  },

  /* Part of the caching model this page is built on: the shell prerenders and the
     scan streams in behind Suspense. Kept deliberately, see the audit note. */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;