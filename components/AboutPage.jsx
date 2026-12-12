import styles from "./AboutPage.module.css";

export default function AboutPage() {
  return (
    <div className={styles.pageWholeAbout} id="about">
      <div className={styles.aboutLandingPage}>
        <div className={styles.aboutImgText}>
          <h1>About</h1>
          <div className={styles.aboutImgParagraph}>
            <p>
              This project was made by Erick Alexsandro with the purpose of
              learning more about and how to use the MusicBrainz, ListenBrainz,
              Spotify and Wikipedia APIs. It was made using Next.js.
            </p>
            <p>
              It basically uses these APIs to get artists that are similar to
              the ones you search for. This way you can find new artists and
              albums that you might like and expand your music taste. Maybe even
              share them with your friends.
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
