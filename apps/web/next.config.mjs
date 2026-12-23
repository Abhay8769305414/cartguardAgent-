/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@cartguard/agent-core', '@cartguard/mcp-server', '@cartguard/browser-worker'],
};

export default nextConfig;
