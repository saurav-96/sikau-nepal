/** @type {import('next').NextConfig} */
const isStaticExport = process.env.SIKAU_STATIC_EXPORT === 'true';
const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim();
const basePath = rawBasePath && rawBasePath !== '/' ? rawBasePath.replace(/\/+$/, '') : '';

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  ...(isStaticExport
    ? {
        output: 'export',
        trailingSlash: true,
      }
    : {}),
  ...(basePath
    ? {
        basePath,
        assetPrefix: `${basePath}/`,
      }
    : {}),
};

export default nextConfig;
