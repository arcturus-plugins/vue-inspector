// Dev-only stand-in for `wxt/browser` so the panel store/InspectorPane can mount
// in a plain vite page without an extension host. A mutable resolver mimics the
// background/content bridge: panel calls `runtime.sendMessage`, the resolver
// returns the canned `{ result }` the real runtime would reply.
type Resolver = (message: any) => any;
let resolver: Resolver | null = null;

export function __setResolver(fn: Resolver) {
  resolver = fn;
}

export const browser = {
  runtime: {
    onMessage: { addListener() {}, removeListener() {} },
    sendMessage: async (message: any) => (resolver ? resolver(message) : { ok: true }),
  },
  tabs: { query: async () => [{ id: 1, active: true, url: "https://about.gitlab.com" }] },
  devtools: undefined,
} as any;

export default browser;
