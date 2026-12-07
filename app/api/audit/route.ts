/**
 * The live scan, served over HTTP.
 *
 * The key stays on the server, a completed scan is held in the process for
 * CACHE_TTL_MS so reloads do not keep spending credits, and a refusal answers
 * with the upstream status, the CMC error code and a readable reason instead of
 * an empty body.
 */

import {
  creditsFor,
  DEFAULT_LIMIT,
  MAX_LIMIT,
  scanLive,
  type ScanFailure,
} from "@/lib/scan-live";

/** Headers that keep every answer fresh, on success and on failure alike. */
const FRESH = { "cache-control": "no-store" } as const;

/**
 * Reads a positive whole number from a query parameter.
 * @param value Raw parameter value, or null when it was not sent.
 * @param fallback Value used when the parameter is absent.
 * @returns The parsed value, or null when it was sent but is unusable.
 */
function readInteger(value: string | null, fallback: number): number | null {
  if (value === null || value.trim().length === 0) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return null;
  return parsed;
}

/**
 * Reads a boolean flag from a query parameter.
 * @param value Raw parameter value, or null when it was not sent.
 * @returns True when the parameter is present and not an explicit false.
 */
function readFlag(value: string | null): boolean {
  if (value === null) return false;
  const normalised = value.trim().toLowerCase();
  return normalised.length > 0 && normalised !== "0" && normalised !== "false";
}

/**
 * Answers with a failure body and the status it belongs to.
 * @param failure Failure to serialise.
 * @returns A JSON response carrying the failure.
 */
function refuse(failure: ScanFailure): Response {
  return Response.json({ ok: false, failure }, { status: failure.status, headers: FRESH });
}

/**
 * Scans the top of the market and returns the audit as JSON.
 * @param request Incoming request. Accepts limit, start and refresh as query parameters.
 * @returns The report with its evidence, or the reason it could not be produced.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const limit = readInteger(url.searchParams.get("limit"), DEFAULT_LIMIT);
  const start = readInteger(url.searchParams.get("start"), 1);

  if (limit === null || start === null) {
    return refuse({
      kind: "bad_request",
      status: 400,
      code: null,
      title: "The query could not be read",
      detail: "limit and start must be whole numbers of at least 1 when they are sent.",
      remedy: `Call the route as /api/audit?limit=${DEFAULT_LIMIT}&start=1`,
    });
  }

  if (limit > MAX_LIMIT) {
    return refuse({
      kind: "bad_request",
      status: 400,
      code: null,
      title: "The page is larger than the endpoint allows",
      detail: `limit was ${limit}, and the largest page this route forwards is ${MAX_LIMIT}.`,
      remedy: `Ask for ${MAX_LIMIT} rows or fewer, at one credit per 250 rows.`,
    });
  }

  const refresh = readFlag(url.searchParams.get("refresh"));
  const outcome = await scanLive(limit, start, refresh);

  if (!outcome.ok) return refuse(outcome.failure);

  return Response.json(
    {
      ok: true,
      evidence: {
        ...outcome.report.evidence,
        creditsForThisPage: creditsFor(limit),
      },
      report: outcome.report.result,
    },
    { status: 200, headers: FRESH }
  );
}
