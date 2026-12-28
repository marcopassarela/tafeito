const api = process.env.API_URL ?? "http://localhost:4000";
// o navegador fala só com o site; o Next repassa /api para a API (cookie no mesmo domínio)
export default {
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${api}/:path*` }];
  },
};
