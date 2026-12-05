"use client";

import { useState } from "react";

import type { Contradiction } from "@/lib/l1-invariants";
import type { CapBasis, CoinRow } from "@/lib/types";

import CoinModal from "./coin-modal";
import Funnel from "./funnel";
import HorizonStrip from "./horizon-strip";
import RankTable from "./rank-table";

type CapMeta = Record<
  CapBasis,
  { label: string; definition: string; fieldPath: string }
>;

/**
 * One selection, shared by every view. Clicking a coin anywhere opens the modal
 * for it, so the three sections never disagree about what you are looking at.
 */
export default function Workspace({
  rows,
  contradictions,
  capMeta,
}: {
  rows: CoinRow[];
  contradictions: Contradiction[];
  capMeta: CapMeta;
}) {
  const [active, setActive] = useState<CoinRow | null>(null);
  const [open, setOpen] = useState(false);

  const inspect = (row: CoinRow) => {
    setActive(row);
    setOpen(true);
  };

  return (
    <>
      <Funnel rows={rows} contradictions={contradictions} onSelect={inspect} />
      <HorizonStrip
        rows={rows}
        selectedId={active?.id ?? null}
        onSelect={inspect}
      />
      <RankTable rows={rows} selectedId={active?.id ?? null} onSelect={inspect} />
      <CoinModal
        row={open ? active : null}
        capMeta={capMeta}
        onClose={() => setOpen(false)}
      />
    </>
  );
}