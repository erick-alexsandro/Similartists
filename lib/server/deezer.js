import "server-only";
import { fetchJson, FetchError } from "./http.js";
import { artistKey } from "./similar-cache.js";

const BASE_URL = "https://api.deezer.com";

export async function deezerRecommendations(name, fetchImpl, signal) {
  async function getArtists(path) {
    const data = await fetchJson(`${BASE_URL}${path}`, {
      source: "deezer", timeoutMs: 1500, signal,
    }, fetchImpl);
    if (!Array.isArray(data?.data) || data.error) {
      throw new FetchError("Invalid Deezer artist response", {
        code: "UPSTREAM_ERROR", source: "deezer",
      });
    }
    return data.data;
  }

  const matches = await getArtists(`/search/artist?q=${encodeURIComponent(name)}`);
  const matched = matches.find((entry) =>
    Number.isSafeInteger(entry?.id) && entry.id > 0 &&
    typeof entry.name === "string" && artistKey(entry.name) === artistKey(name)
  );
  if (!matched) return null;

  const similar = await getArtists(`/artist/${matched.id}/related?limit=25`);
  return { matched, similar };
}
