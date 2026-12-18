import ArrowBox from "./icons/ArrowBox.jsx";
import styles from "./FooterComponent.module.css";

export default function FooterComponent() {
  return (
    <footer className={styles.footer} data-testid="footer">
      <div className={styles.footerContent}>
        <div className={styles.footerTitle}>
          <div className={styles.footerTitleComponent}>
            <h1>Similartists</h1>
            <a
              href="mailto:contatoerickalexsandro@gmail.com"
              className={styles.mailLink}
            >
              <p className={styles.makeContact}>
                Make contact <ArrowBox />
              </p>
            </a>
          </div>
          <div className={styles.footerLinks}>
            <div className={styles.devMenu}>
              <p>Made by Eric Alex</p>
            </div>
            <div className={styles.menu}>
              <div className={styles.menuItem}>
                <p>Check other projects</p>
                <a href="https://github.com/erick-alexsandro" target="_blank">
                  Github
                </a>
              </div>
              <div className={styles.menuItem}>
                <p>See my profile</p>
                <a
                  href="https://www.linkedin.com/in/erick-alexsandro/"
                  target="_blank"
                >
                  LinkedIn
                </a>
              </div>
              <div className={styles.menuItem}>
                <p>Contact me through email</p>
                <a href="mailto:contatoerickalexsandro@gmail.com">
                  Contact me
                </a>
              </div>
              <div className={styles.menuItem}>
                <p>See my portfolio</p>
                <a href="https://ericalex.vercel.app/">
                  Eric Alex&apos;s Portfolio
                </a>
              </div>
              <div className={styles.menuItem}>
                <p>See the repository</p>
                <a href="https://github.com/erick-alexsandro/Similartists">
                  Github Repository
                </a>
              </div>
            </div>
          </div>
        </div>
        <div className={styles.footerCopy}>
          <p>
            © {new Date().getFullYear()} Similartists
          </p>
        </div>
      </div>
    </footer>
  );
}
