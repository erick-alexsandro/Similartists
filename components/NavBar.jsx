import Link from "next/link";
import styles from "./NavBar.module.css";

export default function NavBar() {
  return (
    <nav className={styles.navbarContainer} data-testid="navbar">
      <div className={styles.navbarLogo}>
        <Link href="/">Similartists</Link>
      </div>
      <div className={styles.navbarOptions}>
        <Link className={styles.navbarItem} href="/search">
          Find
        </Link>
        <Link className={styles.navbarItem} href="/#about">
          About
        </Link>
      </div>
    </nav>
  );
}
