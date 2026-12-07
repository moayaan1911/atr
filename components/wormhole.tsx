/**
 * The mark. A tunnel of ellipses seen at an angle, brightest at the throat, with
 * a bright throat at the end of it. It is generated rather than drawn so the
 * social card and the app icon stay the same shape at any size.
 */

/** The palette the rings walk through, teal at the rim to pink at the throat. */
const RIM_COLORS = ["#5eead4", "#38bdf8", "#60a5fa", "#818cf8", "#c084fc", "#f472b6"];

/** One ring of the tunnel. */
export type Ring = {
  key: number;
  width: number;
  height: number;
  left: number;
  top: number;
  color: string;
  opacity: number;
  stroke: number;
  rotate: number;
};

/** How the tunnel is drawn. */
export type WormholeOptions = {
  /** How many rings to draw. */
  count: number;
  /** Square the tunnel has to stay inside, which the widest ring respects. */
  box: number;
  /** How much wider than tall each ring is, which is what makes it a tunnel and not a target. */
  perspective?: number;
  /** Share of the box the widest ring fills. */
  fill?: number;
};

/**
 * Builds the ring stack, throat first. The widest ring is sized so its width
 * never exceeds the box: a perspective that widened the rings beyond their box
 * is what made an earlier card overlap the headline.
 * @param options Count, box, perspective and fill.
 * @returns Rings positioned inside the box.
 */
export function wormholeRings({ count, box, perspective = 1.34, fill = 0.94 }: WormholeOptions): Ring[] {
  const centre = box / 2;
  const widestHeight = (box * fill) / perspective;

  return Array.from({ length: count }, (_, index) => {
    const step = count === 1 ? 0 : index / (count - 1);
    const height = widestHeight * (0.1 + step * 0.9);

    return {
      key: index,
      width: height * perspective,
      height,
      left: centre - (height * perspective) / 2,
      top: centre - height / 2,
      color: RIM_COLORS[index % RIM_COLORS.length],
      opacity: 0.92 - step * 0.74,
      stroke: index % 3 === 0 ? 2 : 1,
      rotate: -18 + index * 5,
    };
  });
}
