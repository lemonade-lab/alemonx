export const inject = ["webServer"];

export function apply(ctx) {
  const { ALX_ROBOT_ENDPOINT: endpoint, ALX_ROBOT_TOKEN: token } = process.env;
  delete process.env.ALX_ROBOT_ENDPOINT;
  delete process.env.ALX_ROBOT_TOKEN;
  ctx.effect(() =>
    ctx.webServer.register({
      kind: "exact",
      path: "/alemonx/robot",
      auth: "required",
      async resource(request) {
        if (!endpoint || !token) return new Response(null, { status: 503 });
        try {
          const response = await fetch(endpoint, {
            headers: { Authorization: "Bearer " + token },
            redirect: "error",
            signal: AbortSignal.any([
              request.signal,
              AbortSignal.timeout(12000),
            ]),
          });
          if (!response.ok) return new Response(null, { status: 502 });
          return Response.json(await response.json(), {
            headers: { "Cache-Control": "no-store" },
          });
        } catch {
          return new Response(null, { status: 503 });
        }
      },
    }),
  );
}
