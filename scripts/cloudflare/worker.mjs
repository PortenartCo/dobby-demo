const recipeOrigin = "https://dobby.dobby-famille.workers.dev";

function privateResponse(response) {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store");
  headers.set("Referrer-Policy", "no-referrer");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== recipeOrigin) {
      return privateResponse(new Response(null, { status: 404 }));
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return privateResponse(new Response(null, {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      }));
    }

    // Keep the browser at the approved callback URL, with its original query.
    if (url.pathname === "/") {
      url.pathname = "/index.html";
      request = new Request(url, request);
    }
    return privateResponse(await env.ASSETS.fetch(request));
  },
};
