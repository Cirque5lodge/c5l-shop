// Everything that changes when the shop goes live.
// The page shows whatever is Active in Shopify. With nothing there, or `domain` empty, it says the shop opens soon.
// Only on this computer (npm start) does it fill the shelf with example products. Add ?opening to see the real thing.
const here = globalThis.location;
export const config = {
  preview: ["localhost", "127.0.0.1"].includes(here?.hostname) && !new URLSearchParams(here.search).has("opening"),
  // Turn on once dawn*.webp, beanie-stitch.webp and cap-stitch.webp are photos of the real things, not mockups.
  realPhotos: false,
  shopify: {
    domain: "",        // e.g. "cirque5lodge.myshopify.com"
    publicToken: "",   // Headless channel, Public access token. Made to be seen in a browser; never put a private one here.
    apiVersion: "2026-10",
  },
  // Shown on the page and used for the bag total. Must match the shipping rates set in Shopify.
  post: { flat: 1200, freeOver: 10000 },
  email: "info@cirque5lodge.com",
};
