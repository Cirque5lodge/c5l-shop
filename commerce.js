// Stock, the bag and checkout. No page code here, so it can be tested on its own.
// Live: product data is read from Shopify in the shopper's browser, and Shopify's own checkout takes the money.
// This site never sees a name, address or card.

const cents = (money) => Math.round(Number(money.amount) * 100);

async function shopify(config, query, variables = {}) {
  const { domain, publicToken, apiVersion } = config.shopify;
  const res = await fetch(`https://${domain}/api/${apiVersion}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Storefront-Access-Token": publicToken },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`Shopify answered ${res.status}`);
  const { data, errors } = await res.json();
  if (!data) throw new Error(errors?.[0]?.message || "Shopify sent no data");
  return data;
}

export const isLive = (config) => Boolean(config.shopify.domain);

const PRODUCTS = `query Shop @inContext(country: AU) {
  shop { refundPolicy { url } shippingPolicy { url } privacyPolicy { url } }
  products(first: 50) { nodes {
    handle title description
    images(first: 6) { nodes { altText src: url(transform: { maxWidth: 1080 }) small: url(transform: { maxWidth: 540 }) } }
    variants(first: 50) { nodes { id title availableForSale quantityAvailable price { amount } } }
  } }
}`;

const firstSentence = (text = "") => {
  const first = text.match(/^.*?[.!?](?=\s|$)/s)?.[0] || text;
  return first.length <= 90 ? first : `${first.slice(0, 88).replace(/\s+\S*$/, "")}…`;
};

/** Shopify's products in this page's shape. Words from `local` fill what Shopify leaves empty. */
export function mergeProducts(nodes, local) {
  const order = new Map(local.map((p, i) => [p.handle, i]));
  return nodes.filter((n) => n.variants.nodes.length)
    .map((n) => {
      const mine = local[order.get(n.handle)];
      const variants = n.variants.nodes.map((v) => ({
        id: v.id,
        label: v.title === "Default Title" ? "" : v.title,
        price: cents(v.price),
        // null: Shopify is not counting this one, or it may be sold past zero.
        stock: !v.availableForSale ? 0 : v.quantityAvailable > 0 ? v.quantityAvailable : null,
      }));
      return {
        handle: n.handle, title: n.title, variants,
        price: Math.min(...variants.map((v) => v.price)),
        // The line under the name has to stay short; the whole description opens underneath.
        line: mine?.line || firstSentence(n.description),
        made: mine?.made || "",
        about: n.description || "",
        details: mine?.details || [],
        // Only photos from Shopify: the ones in `local` are mockups. No photo there, not shown here.
        photos: n.images.nodes.map((i) => ({ src: i.src, small: i.small, alt: i.altText || n.title })),
      };
    })
    .filter((p) => p.photos.length)
    .sort((a, b) => (order.get(a.handle) ?? 99) - (order.get(b.handle) ?? 99));
}

export async function loadShop(config, local) {
  if (!isLive(config)) {
    if (!config.preview) return { policies: [], products: [] };
    return { policies: [], products: local.map((p) => ({ ...p, variants: p.variants.map((v) => ({ price: p.price, ...v })) })) };
  }
  const { shop, products } = await shopify(config, PRODUCTS);
  const policies = [["Postage", shop.shippingPolicy], ["Returns", shop.refundPolicy], ["Privacy", shop.privacyPolicy]]
    .filter(([, p]) => p).map(([name, p]) => ({ name, url: p.url }));
  return { policies, products: mergeProducts(products.nodes, local) };
}

/** The bag. Remembered on this device; what it holds is checked against stock each time. */
export function createBag(products, post, storage) {
  const KEY = "c5l-bag";
  const known = new Map(products.flatMap((product) => product.variants.map((variant) => [variant.id, { product, variant }])));
  const listeners = new Set();
  const lines = new Map();
  const most = (id) => { const { stock } = known.get(id).variant; return stock === null ? 20 : Math.min(stock, 20); };

  try {
    for (const [id, qty] of JSON.parse(storage?.getItem(KEY)) || []) {
      const n = known.has(id) && Number.isInteger(qty) ? Math.min(qty, most(id)) : 0;
      if (n > 0) lines.set(id, n);
    }
  } catch { /* nothing saved, or storage is off */ }

  function changed() {
    try { storage?.setItem(KEY, JSON.stringify([...lines])); } catch { /* storage is off: the bag lasts until the page closes */ }
    listeners.forEach((tell) => tell());
  }
  return {
    most,
    quantity: (id) => lines.get(id) || 0,
    /** Sets how many, held between 0 and what is in stock. Returns the number now in the bag. */
    set(id, qty) {
      if (!known.has(id) || !Number.isInteger(qty)) throw new Error("No such item");
      const n = Math.max(0, Math.min(qty, most(id)));
      if (n) lines.set(id, n); else lines.delete(id);
      changed();
      return n;
    },
    clear() { lines.clear(); changed(); },
    onChange(tell) { listeners.add(tell); },
    summary() {
      const items = [...lines].map(([id, qty]) => ({ id, qty, ...known.get(id), total: known.get(id).variant.price * qty }));
      const goods = items.reduce((sum, i) => sum + i.total, 0);
      const postage = !goods || goods >= post.freeOver ? 0 : post.flat;
      return { items, count: items.reduce((sum, i) => sum + i.qty, 0), goods, postage, total: goods + postage, toFreePost: Math.max(0, post.freeOver - goods) };
    },
  };
}

const CART = `mutation Checkout($input: CartInput!) @inContext(country: AU) {
  cartCreate(input: $input) { cart { id checkoutUrl } userErrors { message } warnings { code message } }
}`;

/** Hands the bag to Shopify. Returns the checkout address, or `short: true` if something sold out meanwhile. */
export async function checkout(config, items) {
  const { cartCreate } = await shopify(config, CART, {
    input: { buyerIdentity: { countryCode: "AU" }, lines: items.map((i) => ({ merchandiseId: i.id, quantity: i.qty })) },
  });
  if (cartCreate.userErrors.length || !cartCreate.cart) throw new Error(cartCreate.userErrors[0]?.message || "No checkout");
  return {
    id: cartCreate.cart.id, url: cartCreate.cart.checkoutUrl,
    short: (cartCreate.warnings || []).some((w) => /STOCK/.test(w.code)),
  };
}

/** Shopify forgets a cart once it is paid for, so a missing cart means the bag can be emptied. */
export async function cartIsGone(config, id) {
  const { cart } = await shopify(config, `query Gone($id: ID!) { cart(id: $id) { id } }`, { id });
  return cart === null;
}
