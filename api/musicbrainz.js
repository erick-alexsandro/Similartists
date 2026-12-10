export default async function handler(req, res) {
  const qs = new URLSearchParams(req.query).toString();
  const r = await fetch(`https://musicbrainz.org/ws/2/artist?${qs}`, {
    headers: { "User-Agent": "Similartists/1.0 (your-email@example.com)" },
  });
  res.status(r.status).json(await r.json());
}