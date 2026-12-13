"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./AboutVideo.module.css";

export default function AboutVideo() {
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const [isVideoLoading, setIsVideoLoading] = useState(true);
  const [descriptionPosition, setDescriptionPosition] = useState({
    left: "0px",
    top: "0px",
  });

  const handleVideoLoaded = () => {
    setIsVideoLoading(false);
  };

  // P-1: loadeddata may fire before React hydrates, leaving the skeleton forever.
  // On mount, check readyState via a ref and set loaded state if video already ready.
  // §7 Phase 4 item 6: start loading only near the viewport via IntersectionObserver
  // (preload="metadata" keeps the initial download small; play() is triggered when
  // the section scrolls near the viewport, pause() when it leaves).
  useEffect(() => {
    const video = videoRef.current;
    if (video && video.readyState >= 2) {
      setIsVideoLoading(false);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        const vid = videoRef.current;
        if (entry.isIntersecting) {
          vid?.play().catch(() => {}); // allow autoplay once near viewport
        } else {
          vid?.pause();
        }
      },
      { threshold: 0, rootMargin: "300px" }
    );

    const container = containerRef.current;
    if (container) observer.observe(container);

    return () => observer.disconnect();
  }, []);

  const updateDescriptionPosition = (event) => {
    const offsetX = 15;
    const offsetY = 15;

    setDescriptionPosition({
      left: `${event.clientX + offsetX}px`,
      top: `${event.clientY + offsetY}px`,
    });
  };

  return (
    <div className={styles.pageWholeAbout} id="about">
      <div className={styles.aboutLandingPage}>
        <div className={styles.videoSection} onMouseMove={updateDescriptionPosition}>
          <div className={styles.videoContainer} ref={containerRef}>
            {isVideoLoading && <div className={styles.videoSkeleton} />}
            <video
              ref={videoRef}
              className={`${styles.aboutVideo} ${
                isVideoLoading ? styles.hidden : ""
              }`}
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              onLoadedData={handleVideoLoaded}
            >
              <source src="/Similartists.mp4" type="video/mp4" />
            </video>
            {!isVideoLoading && <div className={styles.noiseOverlay} />}
          </div>
          <div
            className={styles.videoDescription}
            style={descriptionPosition}
          >
            <p>Respectively: Beabadoobee, Kendrick Lamar, Deftones, Julie.</p>
          </div>
        </div>
        <div className={styles.aboutImgText}>
          <h1>About</h1>
          <div className={styles.aboutImgParagraph}>
            <p>
              This project was made by Erick Alexsandro with the purpose of
              learning more about and how to use the MusicBrainz, ListenBrainz,
              Spotify and Wikipedia APIs. It was made using Next.js.
            </p>
            <p>
              It basically uses these APIs to get artists that are
              similar to the ones you search for. This way you can find new
              artists and albums that you might like and expand your music
              taste. Maybe even share them with your friends.
            </p>
          </div>
        </div>
      </div>
      <div className={styles.aboutText}>
        <p>
          The project is still in development, so there are still some bugs and
          missing features. If you find any bugs or have any suggestions, please
          let me know.
        </p>
      </div>
    </div>
  );
}
