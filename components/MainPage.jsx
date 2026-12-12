import Link from "next/link";
import MagnifyIcon from "./icons/MagnifyIcon.jsx";
import AboutPage from "./AboutPage.jsx";
import styles from "./MainPage.module.css";

export default function MainPage() {
  return (
    <main className={styles.page}>
      <div className={styles.mainPage}>
        <div className={styles.mainPageInviteTitle}>
          <div className={styles.mainPageText}>
            <h1 className={styles.mainPageTitle}>
              Find similar artists to your favorites with just one click...
            </h1>
            <p className={styles.mainPageSubtitle}>and a couple of typings</p>
          </div>
          <div className={styles.mainPageButton}>
            <Link href="/search">Find</Link>
            <MagnifyIcon />
          </div>
        </div>
      </div>
      <AboutPage />
    </main>
  );
}
