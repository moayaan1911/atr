import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { wormholeRings } from "@/components/wormhole";
import { SITE } from "@/lib/seo";

export const alt = "Audit the Rank: the finality of coin ranks";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Copy on the left, tunnel on the right: these two widths plus the padding are the whole card. */
const COPY_WIDTH = 600;
const BOX = 440;
const RINGS = wormholeRings({ count: 16, box: BOX });

/**
 * Reads the two font files the card is set in. Satori cannot parse woff2, so the
 * assets are uncompressed woff copies kept out of the browser bundle; if they are
 * ever missing the card still renders in the built-in face rather than failing.
 * @returns Fonts ready for the image renderer.
 */
function loadFonts() {
  try {
    const regular = readFileSync(join(process.cwd(), "assets/bricolage-400.woff"));
    const bold = readFileSync(join(process.cwd(), "assets/bricolage-700.woff"));

    return [
      { name: "Bricolage", data: regular, weight: 400 as const, style: "normal" as const },
      { name: "Bricolage", data: bold, weight: 700 as const, style: "normal" as const },
    ];
  } catch {
    return [];
  }
}

/**
 * The social card. Title and subtitle on the left, the tunnel on the right, and
 * nothing on it that a reader could take for a quote or a claim.
 * @returns The rendered card.
 */
export default function Image() {
  // Read synchronously on purpose: an awaited read made this route render on
  // demand, which meant drawing a PNG for every crawler that asked for the card.
  const fonts = loadFonts();

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: "#0b0d10",
          padding: "76px 80px",
          position: "relative",
          fontFamily: fonts.length > 0 ? "Bricolage" : undefined,
        }}
      >
        <div
          style={{
            display: "flex",
            position: "absolute",
            right: 40,
            top: -60,
            width: 720,
            height: 720,
            borderRadius: "50%",
            background: "linear-gradient(140deg, rgba(56,189,248,0.16), rgba(192,132,252,0.05))",
          }}
        />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: COPY_WIDTH,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 15, letterSpacing: 5, color: "#5eead4" }}>
              COINMARKETCAP TOP 500
            </div>

            <div
              style={{
                display: "flex",
                marginTop: 26,
                fontSize: 80,
                fontWeight: 700,
                letterSpacing: -2.5,
                lineHeight: 1,
                color: "#f4f7fa",
              }}
            >
              {SITE.name}
            </div>

            <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginTop: 30, fontSize: 32 }}>
              <div style={{ display: "flex", color: "#98a2b3" }}>The</div>
              <div style={{ display: "flex", color: "#f472b6", fontWeight: 700 }}>FINALITY</div>
              <div style={{ display: "flex", color: "#98a2b3" }}>of Coin Ranks</div>
            </div>

            <div
              style={{
                display: "flex",
                width: 132,
                height: 2,
                marginTop: 38,
                background: "linear-gradient(90deg, #5eead4, rgba(94,234,212,0))",
              }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 17, color: "#6c7784" }}>
            <div style={{ display: "flex" }}>four market caps</div>
            <div style={{ display: "flex", color: "#2b323b" }}>/</div>
            <div style={{ display: "flex" }}>four implied ranks</div>
            <div style={{ display: "flex", color: "#2b323b" }}>/</div>
            <div style={{ display: "flex" }}>one contradiction count</div>
          </div>
        </div>

        <div style={{ display: "flex", position: "relative", width: BOX, height: BOX, marginLeft: "auto" }}>
          {RINGS.map((ring) => (
            <div
              key={ring.key}
              style={{
                display: "flex",
                position: "absolute",
                left: ring.left,
                top: ring.top,
                width: ring.width,
                height: ring.height,
                borderRadius: "50%",
                border: `${ring.stroke}px solid ${ring.color}`,
                opacity: ring.opacity,
                transform: `rotate(${ring.rotate}deg)`,
              }}
            />
          ))}

          <div
            style={{
              display: "flex",
              position: "absolute",
              left: BOX / 2 - 26,
              top: BOX / 2 - 26,
              width: 52,
              height: 52,
              borderRadius: "50%",
              background: "linear-gradient(140deg, #f0fdfa, #67e8f9 55%, #38bdf8)",
              boxShadow: "0 0 90px 26px rgba(56,189,248,0.42)",
            }}
          />
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
