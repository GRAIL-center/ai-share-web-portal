/** @type {import('next').NextConfig} */
const nextConfig = {
  // When portal gate is used, app/api/[...path] proxies to backend with token.
  // When gate is off, proxy still used; set BACKEND_URL if backend is not localhost:8000.
};

module.exports = nextConfig;
