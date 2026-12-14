"use client";

import { useState, useRef } from "react";
import styles from "./FinderStyles.module.css";

export default function Finder() {
  const [artistName, setArtistName] = useState("");
  const [artistTitle, setArtistTitle] = useState("");
  const [artistImage, setArtistImage] = useState("");
  const [artistImageWidth, setArtistImageWidth] = useState(null);
  const [artistImageHeight, setArtistImageHeight] = useState(null);
  const [artistDescription, setArtistDescription] = useState("");
  const [artists, setArtists] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isInputHiding, setIsInputHiding] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const toastTimer = useRef(null);

  const clearToastTimer = () => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
  };

  const resetState = () => {
    setIsInputHiding(false);
    setIsLoading(false);
    setArtistImageWidth(null);
    setArtistImageHeight(null);
    setIsSearching(false);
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
    if (isSearching) return;
    const trimmed = artistName.trim();
    if (!trimmed) return;
    setIsLoading(true);
    setIsSearching(true);
    setIsInputHiding(true);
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
    } catch (error) {
      showError(
        "The music APIs are temporarily unavailable. Please try again later."
      );
    } finally {
      resetState();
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
      {errorMessage && (
        <div className={`${styles.toast} ${styles.errorToast}`} role="alert" aria-live="polite">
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
      {artists.length === 0 && (
        <div className={styles.searchContainer}>
          <div className={`${styles.finderBox} ${isInputHiding ? styles.fader : ""}`}>
            <input
              onKeyUp={handleKeyUp}
              value={artistName}
              onChange={(event) => setArtistName(event.target.value)}
              type="text"
              placeholder="Search for an artist"
              disabled={isSearching}
            />
          </div>
        </div>
      )}
      <div className={styles.finderPage}>
        {artists.length > 0 && (
          <div className={styles.finderResult}>
            <div className={styles.searchedArtist}>
              <div className={styles.finderSearchedContainer}>
                {renderImage(artistImage, "finderArtistImage", "artist-image", artistImageWidth, artistImageHeight)}
                <h1 className={styles.finderArtistTitle}>{artistTitle}</h1>
                <p className={styles.finderArtistDescription}>
                  {artistDescription}
                </p>
              </div>
            </div>
            <div className={styles.finderResultArtists}>
              {artists.map((artist, index) => (
                <div key={artist.mbid ?? `similar-${index}`} className={styles.artistCard}>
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
          <div className={styles.finderResult}>
            <div className={styles.searchedArtist}>
              <div className={styles.finderSearchedContainer}>
                <div className={`${styles.skeleton} ${styles.finderArtistImage}`} />
                <div className={`${styles.skeleton} ${styles.finderArtistTitle}`} />
                <div className={`${styles.skeleton} ${styles.finderArtistDescription}`} />
              </div>
            </div>
            <div className={styles.finderResultArtists}>
              {[...Array(10)].map((_, n) => (
                <div key={n} className={styles.artistCard}>
                  <div className={styles.artistSingleCard}>
                    <div className={`${styles.skeleton} ${styles.artistImage}`} />
                    <div className={styles.artistInfo}>
                      <div className={`${styles.skeleton} ${styles.artistTitle}`} />
                      <div className={`${styles.skeleton} ${styles.artistDescription}`} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
