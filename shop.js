// The page. Stock, bag and checkout are in commerce.js; words and pictures in catalogue.js; settings in config.js.
import { config } from "./config.js";
import { catalogue } from "./catalogue.js";
import { loadShop, createBag, checkout, cartIsGone, isLive } from "./commerce.js";

const $ = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const CART = "c5l-cart";
const store = (() => { try { return window.localStorage; } catch { return null; } })();
const remember = (key, value) => { try { value ? store?.setItem(key, value) : store?.removeItem(key); } catch { /* storage is off */ } };
const recall = (key) => { try { return store?.getItem(key); } catch { return null; } };

/** Builds an element. Text only ever goes in as text, never as markup. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
const dollars = (cents) => new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
const priceOf = (product) => {
  const all = product.variants.map((v) => v.price);
  return (Math.min(...all) === Math.max(...all) ? "" : "From ") + dollars(Math.min(...all));
};
const picOf = (product, cls = "", loading = "lazy") => el("span", { class: `pic ${cls}` }, el("img", { src: product.photos[0].small, alt: "", width: 600, height: 750, loading, decoding: "async" }));
const things = (n) => `${n} ${n === 1 ? "thing" : "things"}`;
const soldOut = (product) => product.variants.every((v) => v.stock === 0);
const say = (text) => { $("say").textContent = text; };

for (const a of document.querySelectorAll("[data-email]")) {
  a.href = `mailto:${config.email}`;
  if (!a.textContent) a.textContent = config.email;
}
$("lead").textContent = `${dollars(config.post.flat)} postage Australia-wide, free over ${dollars(config.post.freeOver)}`;
$("post-line").textContent = `${dollars(config.post.flat)} postage anywhere in Australia, free over ${dollars(config.post.freeOver)}`;
$("preview-note").hidden = isLive(config) || !config.preview;

let shop;
try {
  shop = await loadShop(config, catalogue);
} catch (error) {
  console.error(error);
  document.body.classList.add("down");
  $("trouble").hidden = false;
  $("trouble").append(el("p", {}, "The shop isn’t loading right now. Try again, or email us and we’ll take your order."),
    el("button", { class: "button", type: "button", onclick: () => location.reload() }, "Try again"));
  throw error;
}
const { products } = shop;
// Nothing on sale yet: the page says so, and offers an email when it opens.
document.body.classList.toggle("soon", !products.length);
for (const part of document.querySelectorAll("[data-when]")) part.hidden = part.dataset.when !== (products.length ? "open" : "soon");
// The mug in the snow and the stitching are mockups until there are real photos.
const pictured = products.length > 0 && (config.preview || config.realPhotos);
document.body.classList.toggle("pictured", pictured);
$("subscribe").href = `mailto:${config.email}?subject=${encodeURIComponent("Tell me when the shop opens")}`;

const byHandle = new Map(products.map((p) => [p.handle, p]));
const bag = createBag(products, config.post, store);
const chosen = new Map(products.map((p) => [p.handle, p.variants.length === 1 ? p.variants[0] : null]));

if (shop.policies.length) {
  $("policies").append(...shop.policies.map((p) => el("a", { href: p.url }, p.name)));
  $("policies").hidden = false;
}

/* Everything we sell, all in view --------------------------------------------------------------------------- */

const lowNote = (stock) => (stock === null || stock > 3 ? null : stock === 0 ? "Sold out" : `Only ${stock} left`);

const tiles = new Map(products.map((product, i) => {
  const single = product.variants.length === 1 ? product.variants[0] : null;
  const pic = picOf(product, "", i < 2 ? null : "lazy");
  // With a mouse, the second photo shows on hover: the back of a mug, the stitching on a hat.
  if (product.photos[1] && matchMedia("(hover: hover)").matches) pic.append(el("img", { class: "other", src: product.photos[1].small, alt: "", width: 600, height: 750, loading: "lazy", decoding: "async" }));
  const note = soldOut(product) ? "Sold out" : single && lowNote(single.stock);
  const add = !soldOut(product) && el("button", { type: "button", class: "quick", onclick: () => {
    if (!single) return openItem(product);
    if (putIn(single, 1)) fly(pic); else openItem(product);
  } });
  $("shelf").append(el("li", {},
    el("button", { type: "button", class: "see", onclick: () => openItem(product) }, pic,
      el("strong", {}, product.title), el("span", { class: "cost" }, priceOf(product)), el("span", { class: "made" }, note ? el("em", {}, note) : product.made)),
    add));
  return [product, { pic, add, single }];
}));

/** The button turns into how many are in the bag. */
function drawTiles(items) {
  for (const [product, { add, single }] of tiles) {
    if (!add) continue;
    const n = items.filter((i) => i.product === product).reduce((sum, i) => sum + i.qty, 0);
    add.textContent = n ? `${n} in your bag` : single ? "Add to bag" : "Pick a size";
    add.classList.toggle("has", n > 0);
    add.setAttribute("aria-label", `${single ? "Add" : "Pick a size:"} ${product.title}${n ? `, ${n} in your bag` : ""}`);
  }
}

// Places on the page that open a product. One that isn't on sale stays hidden.
for (const button of document.querySelectorAll("[data-open]")) {
  const product = byHandle.get(button.dataset.open);
  if (!product) { button.closest(".frieze")?.setAttribute("hidden", ""); continue; }
  button.querySelector("[data-price]").textContent = priceOf(product);
  button.addEventListener("click", () => openItem(product));
  button.hidden = false;
}

/* One product, up close ------------------------------------------------------------------------------------- */

const item = $("item");
const strip = $("strip");
let open = null;

const handleInUrl = () => products.find((p) => `#${p.handle}` === location.hash);

function openItem(product) {
  const pic = tiles.get(product).pic;
  const show = () => {
    drawItem(product);
    if (!item.open) item.showModal();
    $("item-body").scrollTop = 0;
    strip.scrollLeft = 0;
  };
  // The photo you tapped grows into the big one, where the browser can do it.
  if (document.startViewTransition && !calm.matches && !item.open) {
    pic.style.viewTransitionName = "pic";
    const move = document.startViewTransition(() => {
      pic.style.viewTransitionName = "";
      show();
      strip.style.viewTransitionName = "pic";
    });
    move.finished.finally(() => { strip.style.viewTransitionName = ""; });
  } else show();
  // Its own address, so it can be shared and the phone's back button closes it.
  if (handleInUrl() !== product) history.pushState({ item: true }, "", `#${product.handle}`);
}
function followUrl() {
  const product = handleInUrl();
  if (product && !(item.open && open === product)) openItem(product);
  if (!product && item.open) item.close();
}
addEventListener("popstate", followUrl);
item.addEventListener("close", () => {
  if (history.state?.item) history.back();
  else if (handleInUrl()) history.replaceState(null, "", location.pathname + location.search);
});
item.addEventListener("click", (e) => { if (e.target === item) item.close(); });
$("item-close").addEventListener("click", () => item.close());

function drawItem(product) {
  open = product;
  const { photos } = product;
  strip.replaceChildren(...photos.map((photo, n) => {
    const img = el("img", { src: photo.src, srcset: photo.small === photo.src ? null : `${photo.small} 600w, ${photo.src} 1200w`, sizes: "(min-width: 701px) 42rem, 100vw", alt: photo.alt, width: 1200, height: 1500, decoding: "async", draggable: "false" });
    if (!n) img.style.background = `url("${photo.small}") center / cover`;
    return img;
  }));
  $("picks").replaceChildren(...(photos.length > 1 ? photos : []).map((photo, n) => el("button", {
    type: "button", "aria-label": `Photo ${n + 1} of ${photos.length}`, "aria-current": n ? null : "true",
    onclick: () => strip.scrollTo({ left: n * strip.clientWidth, behavior: calm.matches ? "instant" : "smooth" }),
  }, el("img", { src: photo.small, alt: "", width: 96, height: 120 }))));
  $("what").replaceChildren(...[
    el("h2", { id: "item-h" }, product.title), el("p", { class: "price" }, priceOf(product)), el("p", { class: "line" }, product.line),
    product.about && el("p", { class: "about" }, product.about),
    product.details.length > 0 && el("dl", { class: "specs" }, product.details.map(([name, value]) => el("div", {}, el("dt", {}, name), el("dd", {}, value)))),
  ].filter(Boolean));
  drawBuy();
}
strip.addEventListener("scroll", () => {
  const at = Math.round(strip.scrollLeft / strip.clientWidth);
  [...$("picks").children].forEach((b, n) => { n === at ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"); });
}, { passive: true });

function sizeButtons(product, onpick, picked) {
  return product.variants.map((v) => el("button", {
    type: "button", class: "size", disabled: v.stock === 0, "aria-pressed": picked ? String(picked() === v) : null,
    "aria-label": v.stock === 0 ? `${v.label}, sold out` : `Size ${v.label}`, onclick: (e) => onpick(v, e.currentTarget),
  }, v.label));
}

function drawBuy() {
  const buy = $("buy");
  const product = open;
  const variant = chosen.get(product.handle);
  if (soldOut(product)) {
    const subject = encodeURIComponent(`Tell me when it’s back: ${product.title}`);
    buy.replaceChildren(el("p", { class: "fact" }, "Sold out for now"),
      el("a", { class: "button", href: `mailto:${config.email}?subject=${subject}` }, "Email me when it’s back"));
    return;
  }
  const pick = product.variants.length > 1 && el("div", { class: `pick${product.variants.some((v) => v.label.length > 4) ? " many" : ""}`, role: "group", "aria-label": "Size" },
    sizeButtons(product, (v) => {
      chosen.set(product.handle, v);
      const at = product.variants.indexOf(v);
      drawBuy();
      buy.querySelectorAll(".size")[at].focus({ preventScroll: true });
    }, () => variant));
  const low = variant && lowNote(variant.stock);
  const button = el("button", { type: "button", class: "button", onclick: () => {
    if (!variant) {
      pick.animate(calm.matches ? [] : [{ translate: "0" }, { translate: ".5rem" }, { translate: "-.4rem" }, { translate: "0" }], { duration: 280 });
      button.textContent = "Pick a size first";
      button.classList.add("ask");
      say("Pick a size first");
      return;
    }
    if (!putIn(variant, 1)) { button.textContent = "That’s all we have"; return; }
    // Back to browsing, with the thing you picked dropping into the bag.
    const from = strip.getBoundingClientRect();
    const photo = strip.children[Math.round(strip.scrollLeft / strip.clientWidth)] || strip.firstChild;
    item.close();
    fly(photo, from);
  } }, `Add to bag${low ? `, ${low.toLowerCase()}` : ""}`);
  buy.replaceChildren(...[pick, button, el("p", { class: "terms" }, `${dollars(config.post.flat)} postage, free over ${dollars(config.post.freeOver)}. `, el("a", { href: "#know-h" }, "Returns"))].filter(Boolean));
}

/** Adds one and tells screen readers. False if there are no more to add. */
function putIn(variant, qty) {
  const before = bag.quantity(variant.id);
  const after = bag.set(variant.id, before + qty);
  say(after > before ? `Added. ${things(bag.summary().count)} in your bag.` : "That’s all we have in stock.");
  return after > before;
}
/** The thing you added drops into the bag at the bottom. */
function fly(from, box = from.getBoundingClientRect()) {
  if (calm.matches) return;
  const a = box;
  const b = $("minis").getBoundingClientRect();
  const copy = el("img", { class: "fly", src: (from.matches("img") ? from : from.querySelector("img")).currentSrc, alt: "" });
  Object.assign(copy.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, objectFit: "cover", transformOrigin: "0 0" });
  document.body.append(copy);
  const x = b.left - a.left, y = innerHeight - 56 - a.top, s = 34 / a.width;
  copy.animate([
    { transform: "none", opacity: 1 },
    { transform: `translate(${x * .35}px, ${y * .2}px) scale(${(1 + s) / 2})`, opacity: 1, offset: .4 },
    { transform: `translate(${x}px, ${y}px) scale(${s})`, opacity: .4 },
  ], { duration: 520, easing: "cubic-bezier(.45,0,.3,1)" }).finished.finally(() => copy.remove());
}

/* The bag -------------------------------------------------------------------------------------------------- */

const sheet = $("bag");
let trouble = "";

function drawBag() {
  const sum = bag.summary();
  drawTiles(sum.items);
  $("bag-count").hidden = !sum.count;
  $("bag-count").textContent = sum.count;
  document.querySelector(".bag-button").setAttribute("aria-label", sum.count ? `Bag, ${things(sum.count)}` : "Bag");
  $("bar").classList.toggle("up", sum.count > 0);
  $("bar").inert = !sum.count;
  document.body.classList.toggle("has-bag", sum.count > 0);
  if (sum.count) {
    $("bar-text").textContent = `${things(sum.count)}, ${dollars(sum.goods)}`;
    $("minis").replaceChildren(...sum.items.slice(-3).map((i) => picOf(i.product)));
  }
  if (!sum.count) {
    $("bag-body").replaceChildren(el("div", { class: "empty" }, el("p", {}, "Nothing in here yet."), el("button", { type: "button", class: "button", onclick: () => sheet.close() }, "Back to the shop")));
    $("bag-foot").hidden = true;
    return;
  }
  const line = (item) => {
    const name = item.product.title + (item.variant.label ? `, ${item.variant.label}` : "");
    const change = (by) => (e) => {
      const which = e.currentTarget.dataset.key;
      trouble = "";
      bag.set(item.id, item.qty + by);
      (sheet.querySelector(`[data-key="${CSS.escape(which)}"]:not([disabled])`) || $("close")).focus();
      say(`${name}: ${bag.quantity(item.id) || "removed"}`);
    };
    return el("li", {}, picOf(item.product, "thumb"),
      el("div", {}, el("strong", {}, item.product.title), item.variant.label && el("small", {}, `Size ${item.variant.label}`), item.variant.label && el("br"),
        el("span", { class: "step" },
          el("button", { type: "button", "data-key": `${item.id}-`, "aria-label": item.qty === 1 ? `Remove ${name}` : `One less ${name}`, onclick: change(-1) }, "−"),
          el("b", { "aria-label": `${item.qty} in bag` }, String(item.qty)),
          el("button", { type: "button", "data-key": `${item.id}+`, "aria-label": `One more ${name}`, disabled: item.qty >= bag.most(item.id), onclick: change(1) }, "+"))),
      el("span", { class: "sum" }, dollars(item.total)));
  };
  const meter = el("div", { class: "meter" }, sum.toFreePost ? `${dollars(sum.toFreePost)} more and postage is free` : "Postage is free", el("i", { "aria-hidden": "true" }));
  meter.lastChild.style.setProperty("--full", Math.min(1, sum.goods / config.post.freeOver).toFixed(3));

  // One small thing to go with it: the cheapest one-size item not in the bag yet.
  const held = new Set(sum.items.map((i) => i.product));
  const extra = products.filter((p) => !held.has(p) && p.variants.length === 1 && !soldOut(p)).sort((a, b) => a.price - b.price)[0];
  const also = extra && el("ul", { class: "also" }, el("li", {}, picOf(extra, "thumb"), el("span", {}, el("strong", {}, extra.title), el("small", {}, dollars(extra.price))),
    el("button", { type: "button", class: "add", "aria-label": `Add ${extra.title} to bag`, onclick: () => { putIn(extra.variants[0], 1); $("close").focus(); } }, "Add")));

  $("bag-body").replaceChildren(...[meter, el("ul", { class: "lines" }, sum.items.map(line)), also].filter(Boolean));
  const pay = el("button", { type: "button", class: "button", onclick: () => goPay(pay) }, "Check out");
  $("bag-foot").hidden = false;
  $("bag-foot").replaceChildren(
    el("dl", { class: "sums" },
      el("div", {}, el("dt", {}, "Postage"), el("dd", {}, sum.postage ? dollars(sum.postage) : "Free")),
      el("div", { class: "all" }, el("dt", {}, "Total"), el("dd", {}, dollars(sum.total)))),
    pay, el("p", { class: `note${trouble ? " bad" : ""}`, role: trouble ? "alert" : null }, trouble || "You’ll pay on Shopify’s secure checkout."));
}

async function goPay(button) {
  if (!isLive(config)) {
    trouble = "This is a preview. Checkout opens with the shop.";
    return drawBag();
  }
  button.disabled = true;
  button.textContent = "Opening checkout…";
  try {
    const cart = await checkout(config, bag.summary().items);
    if (cart.short) {
      // Someone else got there first: read stock again and let the shopper see what changed.
      remember("c5l-short", "1");
      return location.reload();
    }
    remember(CART, cart.id);
    location.assign(cart.url);
  } catch (error) {
    console.error(error);
    trouble = "Checkout didn’t open. Try again, or email us and we’ll take your order.";
    drawBag();
  }
}

function openBag() { drawBag(); sheet.showModal(); }
for (const button of document.querySelectorAll("[data-open-bag]")) button.addEventListener("click", openBag);
$("close").addEventListener("click", () => sheet.close());
sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });
sheet.addEventListener("close", () => { trouble = ""; });
bag.onChange(drawBag);
// Coming back with the browser's back button can show a frozen "Opening checkout…"; draw it again.
addEventListener("pageshow", (e) => { if (e.persisted) drawBag(); });

/* Start ---------------------------------------------------------------------------------------------------- */

drawBag();

if (recall("c5l-short")) {
  remember("c5l-short", null);
  trouble = "Something sold out while you were shopping, so we’ve updated your bag.";
  openBag();
}
else followUrl();
const paid = recall(CART);
if (paid && isLive(config)) cartIsGone(config, paid).then((gone) => { if (gone) { bag.clear(); remember(CART, null); } }).catch(() => {});
