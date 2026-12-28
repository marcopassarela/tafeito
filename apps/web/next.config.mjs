import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const api = process.env.API_URL ?? "http://localhost:4000";

export default {
  outputFileTracingRoot: rootDir,

  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${api}/:path*`,
      },
    ];
  },
};
