/** @type {import('next').NextConfig} */
const nextConfig = {
  // D7: Do not enable Cache Components / `use cache`.
  // Plain HTTP Cache-Control + in-memory cache only.
  output: "standalone",

  async redirects() {
    return [
      {
        source: "/:path*",
        destination: "https://https://similartists.netlify.app/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;