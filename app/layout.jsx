import "./globals.css";
import NavBar from "../components/NavBar.jsx";
import FooterComponent from "../components/FooterComponent.jsx";

export const metadata = {
  title: "Similartists",
  icons: "/logo.png",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <NavBar />
        {children}
        <FooterComponent />
      </body>
    </html>
  );
}
