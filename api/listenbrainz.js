export default async function handler(req, res) {
  const qs = new URLSearchParams(req.query).toString();
  const r = await fetch(`https://labs.api.listenbrainz.org/similar-artists/json?${qs}`);
  res.status(r.status).json(await r.json());
}