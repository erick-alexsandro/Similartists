import "./globals.css";
import NavBar from "../components/NavBar.jsx";

export const metadata = {
  title: "Similartists",
  icons: "/logo.png",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <NavBar />
        <main>{children}</main>
      </body>
    </html>
  );
}
