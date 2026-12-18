<div align="center">
<img src="github-assets/logo.png" width="75">

<h1>Similartists</h1>

<p>
  A web application that helps you discover new artists similar to your favorites using the MusicBrainz / ListenBrainz datahost and the Spotify API.
</p>
</div>

![Example](github-assets/similartists.gif)

<p align="center">You can access it at <a href="https://similartists.netlify.app/">https://similartists.netlify.app/</a></p>

## Features

- Get similar artists recommendations
- View artist details (short Wikipedia description)
- Open the artist on Spotify
- Clean and intuitive user interface
  
## Technologies

- Next.js (App Router) + React
- MusicBrainz + ListenBrainz Labs (similar artists)
- Deezer API (related artists fallback)
- Spotify API (artist images + links)
- Wikipedia API (artist descriptions)
- Supabase (shared result cache)
- Resilience: bounded retries with backoff, per-provider circuit breakers and timeouts
- Vitest (unit tests) + Playwright (e2e / visual tests)

### Available scripts

| Script | Purpose |
|---|---|
| `pnpm run dev` | Start Next.js dev server (API routes included) |
| `pnpm run build` | Build for production |
| `pnpm run start` | Start the production server locally |
| `pnpm run test` | Run unit tests (vitest) |
| `pnpm run test:e2e` | Run e2e tests (Playwright) |
| `pnpm run lint` | Run ESLint |

## Routes

| Route | Purpose |
|---|---|
| `/` | Landing page (MainPage + About section) |
| `/search` | Artist search (Finder component, calls `GET /api/similar?name=`) |
| `/api/similar` | BFF endpoint: one browser request per search, aggregates MusicBrainz → ListenBrainz → Spotify + Wikipedia |

## API keys you need

| Service | Key needed? | Where to get it | Notes |
|---|---|---|---|
| Spotify | Client ID + Client Secret | https://developer.spotify.com/dashboard | Used for artist images and Spotify links. Stored as server-side env vars only. |
| MusicBrainz | None | — | Resolves artist name → MBID. The proxy sends a `User-Agent` header. |
| ListenBrainz Labs | None | https://labs.api.listenbrainz.org | Used for similar-artist recommendations. No key required. |
| Deezer | None | https://developers.deezer.com | Fallback for related artists and artist images when MusicBrainz/ListenBrainz or Spotify come up short. No key required. |
| Wikipedia | None | https://en.wikipedia.org/w/api.php | Used for short artist descriptions. No key required. |

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Acknowledgments

- [MusicBrainz](https://musicbrainz.org/) and [ListenBrainz Labs](https://labs.api.listenbrainz.org) for similar-artist data
- [Spotify API](https://developer.spotify.com/documentation/web-api) for artist images and links
- [Wikipedia API](https://en.wikipedia.org/w/api.php) for artist descriptions

## Contact me

Erick Alexsandro - [Email](mailto:erickalexsandrocontato@gmail.com)
