/** @type {import('next').NextConfig} */
const nextConfig = {
  // Required for Docker multi-stage build (copies only server.js + deps).
  output: 'standalone',
};

export default nextConfig;
