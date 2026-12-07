/**
 * Coin metadata, from the keyless public endpoint CMC publishes.
 *
 * No API key, no signup, 1 credit per 250 coins if a key is used at all. The
 * response carries the logo, the description, the official links and the tags,
 * which is exactly what the modal needs beyond the numbers we already hold.
 */

const KEYLESS =
  "https://pro-api.coinmarketcap.com/public-api/v2/cryptocurrency/info";

interface CmcInfo {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  logo: string;
  description?: string;
  category?: string;
  tags?: string[];
  date_added?: string;
  urls?: {
    website?: string[];
    twitter?: string[];
    reddit?: string[];
    technical_doc?: string[];
    source_code?: string[];
  };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const numeric = Number(id);

  if (!Number.isInteger(numeric) || numeric <= 0) {
    return Response.json({ error: "a numeric coin id is required" }, { status: 400 });
  }

  try {
    // Metadata barely moves, so it is held for the same two hours as the scan.
    const response = await fetch(`${KEYLESS}?id=${numeric}`, {
      headers: { accept: "application/json" },
      next: { revalidate: 7200 },
    });

    if (!response.ok) {
      return Response.json(
        { error: `metadata unavailable, upstream said ${response.status}` },
        { status: 502 }
      );
    }

    const payload = (await response.json()) as {
      data?: Record<string, CmcInfo>;
    };
    const entry = payload.data?.[String(numeric)];

    if (!entry) {
      return Response.json({ error: "no metadata for this id" }, { status: 404 });
    }

    return Response.json({
      id: entry.id,
      name: entry.name,
      symbol: entry.symbol,
      slug: entry.slug,
      logo: entry.logo,
      description: (entry.description ?? "").slice(0, 900),
      website: entry.urls?.website?.[0] ?? null,
      twitter: entry.urls?.twitter?.[0] ?? null,
      reddit: entry.urls?.reddit?.[0] ?? null,
      tags: (entry.tags ?? []).slice(0, 8),
      dateAdded: entry.date_added ?? null,
    });
  } catch {
    return Response.json({ error: "metadata request failed" }, { status: 502 });
  }
}