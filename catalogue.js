// The words and pictures for each product, in the order they show on the page.
// Live: Shopify decides what is on sale, its photos, price, sizes and stock (matched on `handle`). A product added only in Shopify still shows up, at the end.
// Preview: the photos are mockups, `price` (cents) and `stock` here are examples, and the details need checking against the approved samples.
const photo = (name, alt) => ({ src: `img/${name}-1200.webp`, small: `img/${name}-600.webp`, alt });

export const catalogue = [
  {
    handle: "lodge-snow-mug", title: "Snow day mug", price: 3900, made: "Enamel on steel, 400 ml",
    line: "“Shut up. It’s snowing.” Say it with your coffee.",
    details: [["Holds", "400 ml"], ["Made of", "White enamel on steel, with a black rim"], ["In the hand", "Hold it in your right and the words face the room, the mountain faces you"], ["Care", "Dishwasher safe. Not for the microwave"]],
    photos: [
      photo("snow-mug", "A white enamel mug with a black rim that reads: Shut up. It’s snowing. Snow falls over soft hills and pines."),
      photo("snow-mug-peaks", "The other side of the mug: the two peaks of the Cirque 5 logo in front of an orange sunset, with snow falling."),
      photo("snow-mug-lodge", "The middle of the mug: a small lodge with lit windows and smoke from the chimney."),
      photo("snow-mug-fire", "The mug on a timber table by the fire."),
    ],
    variants: [{ id: "snow-mug", label: "", stock: 24 }],
  },
  {
    handle: "lodge-mug", title: "High country mug", price: 3900, made: "Enamel on steel, 400 ml",
    line: "Wombat, platypus, echidna and swamp wallaby, all the way around.",
    details: [["Holds", "400 ml"], ["Made of", "Cream enamel on steel, with a black rim"], ["Animals from", "John Gould’s Mammals of Australia, 1845 to 1863"], ["Care", "Dishwasher safe. Not for the microwave"]],
    photos: [
      photo("mug", "A cream enamel mug with a black rim. A wombat rests in the grass beside the round Cirque 5 mountain logo."),
      photo("mug-wallaby", "The right side of the mug: swamp wallabies and two echidnas under misty mountains."),
      photo("mug-platypus", "The left side of the mug: two platypus on a log by the water, then the wombat."),
      photo("mug-fire", "The mug on a timber table by the fire."),
    ],
    variants: [{ id: "mug", label: "", stock: 24 }],
  },
  {
    handle: "lodge-beanie", title: "Mountain beanie", price: 4000, made: "Rib knit, embroidered",
    line: "A thick charcoal rib with the mountain stitched on the cuff.",
    details: [["Made of", "Acrylic knit"], ["Logo", "Embroidered, not printed"], ["Size", "One size"], ["Care", "Hand wash cool and dry flat"]],
    photos: [photo("beanie", "A charcoal ribbed beanie with the round mountain logo embroidered on the folded cuff."), photo("beanie-close", "Close-up of the stitched mountain on the cuff.")],
    variants: [{ id: "beanie", label: "", stock: 10 }],
  },
  {
    handle: "lodge-cap", title: "Lodge cap", price: 4500, made: "Navy, embroidered",
    line: "Navy, with the mountain stitched on the front.",
    details: [["Logo", "Embroidered, not printed"], ["Fit", "Adjustable strap, one size"], ["Care", "Spot clean, dry in the shade"]],
    photos: [photo("cap", "A navy five-panel cap with the round mountain logo embroidered on the front."), photo("cap-close", "Close-up of the stitched mountain on the cap.")],
    variants: [{ id: "cap", label: "", stock: 10 }],
  },
];
