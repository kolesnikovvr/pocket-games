// Names, short lines and looks. How the eggs move is in src/eggs.rs, in the same order.
export const PLACES = ["Cabbage Rows", "Puddle End", "Cracked Patio", "Dropped Ice Cream", "Toadstool Ring", "Shed Roof", "The Last Egg"];
export const LENGTHS = [105, 150, 180, 210, 235, 260, 330];

// body, main colour, second colour, eyes, eye size, legs, top, mouth, pattern, tail, gait
const c = (name, line, body, a, b, eyes, es, legs, top, mouth, pat, tail, gait) => ({ name, line, body, a, b, eyes, es, legs, top, mouth, pat, tail, gait });
export const KINDS = [
  c("Plodge", "Walks as if the floor is new.", "pear", "#FFC73A", "#FFF1C2", 2, 1, 2, "none", "flat", "belly", "stub", "waddle"),
  c("Tuffle", "Has one hair. Combs it.", "tall", "#F2616A", "#FFD3C9", 2, 0.8, 2, "hair", "grin", "stripes", "none", "waddle"),
  c("Bibbin", "Very small. Very sure.", "ball", "#7ED0F2", "#FFFFFF", 1, 1.7, 2, "none", "tooth", "belly", "none", "hop"),
  c("Gribwell", "Leans on things that are not there.", "cone", "#2F9E6E", "#FFE27A", 3, 0.7, 4, "leaf", "grin", "spots", "curl", "wobble"),
  c("Drubble", "Drips, even indoors.", "drop", "#4F8DF0", "#BFE3FF", 2, 1, 0, "none", "o", "belly", "none", "slide"),
  c("Sploon", "Longer than expected, then longer.", "long", "#FF9DBB", "#FFFFFF", 2, 0.8, 6, "antenna", "flat", "stripes", "stub", "waddle"),
  c("Wettle", "Sinks on purpose.", "box", "#33479B", "#8FC7E8", 2, 0.9, 2, "none", "tooth", "spots", "fin", "wobble"),
  c("Old Puddock", "Was old when it hatched.", "blob", "#5FA35A", "#E4F0A8", 2, 1.3, 4, "brows", "wide", "spots", "none", "hop"),
  c("Chiplet", "Comes with its own corners.", "shard", "#FFFFFF", "#4F8DF0", 1, 1.4, 2, "none", "flat", "stripes", "none", "hop"),
  c("Grouton", "Emotionally, it holds the patio together.", "box", "#C9A48C", "#8A5B52", 2, 0.7, 4, "none", "wide", "bricks", "none", "wobble"),
  c("Klonk", "Named itself on arrival.", "ball", "#8E8AA8", "#D8D4E8", 2, 1, 0, "bolt", "o", "none", "none", "roll"),
  c("Saucerine", "Only goes out in pairs. There is one.", "disc", "#FFE9F0", "#F2616A", 2, 0.8, 3, "cup", "grin", "spots", "none", "slide"),
  c("Slurb", "Melting, but slowly.", "drop", "#FF7FAE", "#FFE0EC", 2, 1.1, 0, "cherry", "grin", "none", "none", "slide"),
  c("Brrnard", "Cold feet. All six.", "blob", "#BFE8F5", "#FFFFFF", 2, 0.9, 6, "hat", "tooth", "belly", "none", "waddle"),
  c("Wafferly", "Crisp at the edges.", "box", "#E9A24C", "#B8692C", 2, 0.9, 2, "none", "grin", "checks", "none", "hop"),
  c("Neapolitoad", "Three flavours, one opinion.", "blob", "#F7B7C8", "#7A4A3A", 2, 1.5, 4, "none", "wide", "layers", "none", "hop"),
  c("Boingle", "Has never finished a step.", "ball", "#FF8A3D", "#FFE27A", 2, 1.2, 1, "antenna", "grin", "belly", "spring", "bounce"),
  c("Sporrit", "Sneezes, and then there are more.", "pear", "#B48AE8", "#F3E8FF", 3, 0.6, 2, "cap", "o", "spots", "none", "hop"),
  c("Fumbrella", "Opens when it rains, or when asked.", "tall", "#F2483F", "#FFFFFF", 2, 0.8, 1, "brolly", "flat", "none", "none", "wobble"),
  c("Morelia", "Full of holes. Nothing falls out.", "cone", "#A9744F", "#5B3A2E", 5, 0.5, 2, "none", "tooth", "spots", "none", "bounce"),
  c("Rattlewick", "Something inside is loose. It is fine.", "tall", "#5D8C9C", "#FFC73A", 2, 1, 2, "bolt", "teeth", "stripes", "key", "shake"),
  c("Gustard", "Blown here by mistake. Stayed.", "cloud", "#FFF4B8", "#FFFFFF", 2, 1, 2, "none", "o", "none", "none", "float"),
  c("Tinnet", "Rust-proof. Not rain-proof.", "box", "#9FB8C2", "#E0826A", 1, 1.8, 4, "antenna", "teeth", "bricks", "key", "wobble"),
  c("Weathercoq", "Points north when embarrassed.", "disc", "#F2483F", "#FFC73A", 2, 0.9, 2, "crest", "beak", "layers", "arrow", "waddle"),
];

// What breaks eggs, in the order of `cause` in src/sim.rs: headline, how to avoid it, short name, the sign that warns of it.
export const CAUSES = [
  ["Broken", "", "", 3],
  ["Thistles did it", "Quick tap just before them.", "Thistles", 2],
  ["Too fast over the edge", "Red sign: hold behind to brake.", "Ledges", 3],
  ["It met a wafer", "Brake at the top of the slide, not at the bottom.", "Wafers", 3],
  ["A hard landing", "Ease off before a drop.", "Landings", 3],
  ["Too slow for the ramp", "Blue sign: keep pulling.", "Ramps", 4],
  ["The wind threw it", "When it whistles, brake.", "Wind", 3],
  ["It kicked itself loose", "It shakes first. Slow down then.", "Kicks", 3],
];
export const WOOL = [1, 1, 1.5, 2, 3, 5];

export const LINES = [
  { name: "Rope", icon: "rope", items: [["Rubber band", "Stretches. Soft tugs, long flings."], ["Cotton reel", "Let go and it winds the egg in."], ["Heave-ho knot", "Hops go higher and much further."]] },
  { name: "Ride", icon: "ride", items: [["Teaspoon", "Slides, does not tumble. Slides a lot."], ["Button wheels", "Fast. Has no brakes. You are the brakes."], ["Pen springs", "Faster still. Swallows bumps, not ledges."]] },
  { name: "Padding", icon: "pad", items: [["Sock", "Grips and softens."], ["Marshmallow", "The egg bounces."], ["Crisp packet", "Saves one terrible landing per haul."]] },
  { name: "Legs", icon: "legs", items: [["Drawing-pin boots", "Dig in harder, even on ice."], ["Wings, unfolded", "Hop again in the air. Keep holding to glide."], ["Leg day", "Faster and stronger. Mostly faster."]] },
  { name: "Helper", icon: "help", items: [["Moth on call", "Catches a falling egg, then needs a rest."], ["Party balloon", "The egg weighs less."], ["Cousin Dot", "Pushes from behind when it gets slow."]] },
];
export const YARD_HELP = ["+3% crumbs", "+2% tougher shells", "+2% stronger pull", "+5% crumbs"];
