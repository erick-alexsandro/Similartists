/** @type {import('next').NextConfig} */
const nextConfig = {
  // D7: Do not enable Cache Components / `use cache`.
  // Plain HTTP Cache-Control + in-memory cache only.
   output: "standalone",
};

export default nextConfig;
