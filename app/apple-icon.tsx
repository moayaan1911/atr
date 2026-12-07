import { ImageResponse } from "next/og";

import { wormholeRings } from "@/components/wormhole";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const BOX = 180;
const RINGS = wormholeRings({ count: 7, box: BOX, fill: 0.9 });

/**
 * The home screen icon. Same tunnel as the tab icon, generated instead of drawn
 * because iOS insists on a raster copy at its own size.
 * @returns The rendered icon.
 */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: "#0b0d10",
          position: "relative",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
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
              border: `${ring.stroke === 2 ? 3 : 2}px solid ${ring.color}`,
              opacity: ring.opacity,
              transform: `rotate(${ring.rotate}deg)`,
            }}
          />
        ))}

        <div
          style={{
            display: "flex",
            position: "absolute",
            left: BOX / 2 - 15,
            top: BOX / 2 - 15,
            width: 30,
            height: 30,
            borderRadius: "50%",
            background: "linear-gradient(140deg, #f0fdfa, #67e8f9 55%, #38bdf8)",
          }}
        />
      </div>
    ),
    { ...size },
  );
}
