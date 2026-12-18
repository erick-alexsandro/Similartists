"use client";

import { useState, useRef } from "react";
import styles from "./FinderStyles.module.css";
import FooterComponent from "./FooterComponent.jsx";

export default function Finder() {
  const [artistName, setArtistName] = useState("");
  const [artistTitle, setArtistTitle] = useState("");
  const [artistImage, setArtistImage] = useState("");
  const [artistImageWidth, setArtistImageWidth] = useState(null);
  const [artistImageHeight, setArtistImageHeight] = useState(null);
  const [artistDescription, setArtistDescription] = useState("");
  const [artists, setArtists] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const toastTimer = useRef(null);

  const clearToastTimer = () => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
  };

  const handleDismiss = () => {
    clearToastTimer();
    setErrorMessage(null);
  };

  const handleRetry = () => {
    clearToastTimer();
    setErrorMessage(null);
    search();
  };

  const showError = (message) => {
    clearToastTimer();
    setErrorMessage(message);
    toastTimer.current = setTimeout(() => setErrorMessage(null), 5000);
  };

  const search = async () => {
    if (isLoading) return;
    const trimmed = artistName.trim();
    if (!trimmed) return;
    setIsLoading(true);
    setArtists([]);
    try {
      const response = await fetch(
        `/api/similar?name=${encodeURIComponent(trimmed)}`
      );
      if (response.status === 404) {
        const errorData = await response.json().catch(() => ({}));
        showError(
          errorData.error?.message ||
            `No similar artists found for ${artistName}`
        );
        return;
      }

      if (response.status === 429) {
        const retryAfter = response.headers.get("Retry-After");
        showError(
          retryAfter
            ? `The music APIs are rate-limiting us right now. Please try again in ${retryAfter} second(s).`
            : "The music APIs are rate-limiting us right now. Please try again later."
        );
        return;
      }

      if (!response.ok) {
        showError(
          "The music APIs are temporarily unavailable. Please try again later."
        );
        return;
      }
      const data = await response.json();
      setArtistTitle(data.matched?.name ?? "");
      setArtistImage(data.artist?.image ?? "");
      setArtistImageWidth(data.artist?.imageWidth ?? null);
      setArtistImageHeight(data.artist?.imageHeight ?? null);
      setArtistDescription(data.artist?.description ?? "");
      setArtists(data.similar ?? []);
    } catch {
      showError(
        "The music APIs are temporarily unavailable. Please try again later."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyUp = (event) => {
    if (event.key === "Enter") search();
  };

  const renderImage = (src, className, alt, width, height) => {
    if (src) {
      // next/image is intentionally not used (§1.3 default: avoid Vercel image quota);
      // right-sized Spotify image URLs with width/height/loading are used instead.
      // eslint-disable-next-line @next/next/no-img-element
      return <img src={src} alt={alt} className={styles[className]} width={width} height={height} loading="lazy" />;
    }
    return <div className={`${styles[className]} ${styles.noImg}`} />;
  };

  return (
    <div>
      <div className={styles.loadingStatus} role="status">
        {isLoading ? "Loading similar artists for " + artistName.trim() + "." : ""}
      </div>
      {errorMessage && (
        <div className={`${styles.toast} ${styles.errorToast}`} role="alert" aria-live="polite" data-testid="error-toast">
          <span className={styles.toastMessage}>
            {errorMessage}
          </span>
          <div className={styles.toastActions}>
            <button type="button" className={styles.toastDismiss} onClick={handleDismiss}>
              Dismiss
            </button>
            <button type="button" className={styles.toastRetry} onClick={handleRetry}>
              Try again
            </button>
          </div>
        </div>
      )}
      {!isLoading && artists.length === 0 && (
        <div className={styles.searchContainer} data-testid="search-container">
          <div className={styles.finderBox}>
            <input
              onKeyUp={handleKeyUp}
              value={artistName}
              onChange={(event) => setArtistName(event.target.value)}
              type="text"
              placeholder="Search for an artist"
              aria-label="Search for an artist"
              autoFocus
              data-testid="search-input"
            />
          </div>
        </div>
      )}
      {(artists.length > 0 || isLoading) && (
        <div className={styles.finderPage} data-testid="finder-page" aria-busy={isLoading}>
          {!isLoading && (
            <div className={styles.finderResult} data-testid="finder-result">
              <div className={styles.searchedArtist} data-testid="searched-artist">
                <div className={styles.finderSearchedContainer}>
                  {renderImage(artistImage, "finderArtistImage", "artist-image", artistImageWidth, artistImageHeight)}
                  <h1 className={styles.finderArtistTitle}>{artistTitle}</h1>
                  <p className={styles.finderArtistDescription}>
                    {artistDescription}
                  </p>
                </div>
              </div>
              <div className={styles.finderResultArtists} data-testid="finder-result-artists">
                {artists.map((artist, index) => (
                  <div key={artist.mbid ?? `similar-${index}`} className={styles.artistCard} data-testid="artistCard">
                    <a
                      href={artist.spotifyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <div className={styles.artistSingleCard}>
                        {renderImage(artist.image, "artistImage", artist.name, artist.imageWidth, artist.imageHeight)}
                        <div className={styles.artistInfo}>
                          <h3>{artist.name}</h3>
                        </div>
                      </div>
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
          {isLoading && (
            <div className={[styles.finderResult, styles.loadingResult].join(" ")} data-testid="finder-result-loading" aria-hidden="true">
              <div className={styles.searchedArtist} data-testid="searched-artist-loading">
                <div className={styles.finderSearchedContainer}>
                  <div className={`${styles.skeleton} ${styles.finderArtistImage}`} />
                  <div className={`${styles.skeleton} ${styles.finderArtistTitle}`} />
                  <div className={styles.finderArtistDescription} data-testid="artist-description-loading">
                    <div className={styles.skeleton} />
                    <div className={styles.skeleton} />
                    <div className={styles.skeleton} />
                  </div>
                </div>
              </div>
              <div className={styles.finderResultArtists} data-testid="finder-result-artists-loading">
                {Array.from({ length: 10 }, (_, n) => (
                  <div key={n} className={styles.artistCard}>
                    <div className={styles.artistSingleCard}>
                      <div className={`${styles.skeleton} ${styles.artistImage}`} />
                      <div className={styles.artistInfo}>
                        <div className={`${styles.skeleton} ${styles.artistTitle}`} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {!isLoading && artists.length > 0 && <FooterComponent />}
    </div>
  );
}
