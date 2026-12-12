import "./globals.css";

import localFont from "next/font/local";

const argentumSansBlack = localFont({
  src: "../public/fonts/ArgentumSans-Black.otf",
  variable: "--font-argentum-sans-black",
  weight: "900",
  style: "normal",
  display: "swap",
});

const argentumSansBold = localFont({
  src: "../public/fonts/ArgentumSans-Bold.otf",
  variable: "--font-argentum-sans-bold",
  weight: "700",
  style: "normal",
  display: "swap",
});

const argentumSansRegular = localFont({
  src: "../public/fonts/ArgentumSans-Regular.otf",
  variable: "--font-argentum-sans-regular",
  weight: "400",
  style: "normal",
  display: "swap",
});

const argentumSansLight = localFont({
  src: "../public/fonts/ArgentumSans-Light.otf",
  variable: "--font-argentum-sans-light",
  weight: "300",
  style: "normal",
  display: "swap",
});

export const metadata = {
  title: "Similartists",
  icons: "/logo.png",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${argentumSansBlack.className} ${argentumSansBold.className} ${argentumSansRegular.className} ${argentumSansLight.className}`}
    >
      <body>{children}</body>
    </html>
  );
}
