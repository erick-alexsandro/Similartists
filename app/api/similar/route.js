import { findSimilarArtists } from "../../../lib/server/similar.js";

/**
 * GET /api/similar?name=<string>
 *
 * BFF endpoint: collapses ~40 provider requests into one, keeps Spotify
 * secrets server-side, and returns the matched artist panel plus up to 10
 * enriched similar artists.
 *
 * Contract (§6.3):
 *   200  → { query, matched, artist, similar, partial, warnings }
 *          Cache-Control: public, s-maxage=86400, stale-while-revalidate=604800
 *   400  → INVALID_NAME
 *   404  → ARTIST_NOT_FOUND / NO_SIMILAR_DATA
 *   429  → RATE_LIMITED (+Retry-After)
 *   502  → UPSTREAM_ERROR
 *   Errors → Cache-Control: no-store
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const name = searchParams.get("name");

  // BUG-11: reject empty/whitespace/over-long names at the boundary.
  if (!name || !name.trim() || name.trim().length > 100) {
    return new Response(
      JSON.stringify({
        error: {
          code: "INVALID_NAME",
          message: "Provide a valid artist name (1-100 characters)",
        },
      }),
      {
        status: 400,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      }
    );
  }

  let result;
  try {
    result = await findSimilarArtists(name.trim());
  } catch (err) {
    const code = err.code || "UPSTREAM_ERROR";

    let status;
    let message;

    switch (code) {
      case "EMPTY_NAME":
      case "NAME_TOO_LONG":
        status = 400;
        message = "Invalid artist name";
        break;
      case "ARTIST_NOT_FOUND":
        status = 404;
        message = `The music databases couldn't find an artist matching "${name.trim()}". Please check the spelling and try again.`;
        break;
      case "NO_SIMILAR_DATA":
        status = 404;
        message = `The music databases don't have similar-artist data for "${name.trim()}". Please try a different artist.`;
        break;
      case "RATE_LIMITED":
        status = 429;
        message = "Upstream rate limited. Please retry later.";
        break;
      default:
        status = 502;
        message = "Upstream error";
        break;
    }

    const headers = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    };

    if (code === "RATE_LIMITED" && err.retryAfter) {
      headers["Retry-After"] = String(err.retryAfter);
    }

    return new Response(
      JSON.stringify({ error: { code, message } }),
      { status, headers }
    );
  }

  return new Response(JSON.stringify(result), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      // Disable CDN caching (s-maxage=0) — in-memory cache handles 24h TTL per instance.
      // Prevents CDN cache key issues with query params.
      "Cache-Control": "private, s-maxage=0, stale-while-revalidate=604800",
    },
  });
}
