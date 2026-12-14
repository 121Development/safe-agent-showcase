#!/usr/bin/env node
// Generates data/seed/customers.json and data/seed/orders.json deterministically.
// All people are invented. Emails use the reserved .example domain.
import { writeFileSync } from "node:fs";

const PRODUCTS = {
  "PI-HUB2": ["PI Hub 2", 1290], "PI-GLOW-E27": ["PI Glow E27 bulb", 199], "PI-GLOW-GU10": ["PI Glow GU10 spot", 179],
  "PI-PLUG": ["PI Plug Mini", 249], "PI-THERMO": ["PI Thermo", 549], "PI-SENSE": ["PI Sense motion sensor", 299],
  "PI-DOOR": ["PI Door contact sensor", 199], "PI-LEAK": ["PI Leak sensor", 249], "PI-CAM": ["PI Cam Indoor", 799],
  "PI-BELL": ["PI Doorbell", 1190], "PI-SMOKE": ["PI Smoke alarm", 399], "PI-LOCK": ["PI Lock", 2490], "PI-STARTER": ["PI Starter kit", 1790],
};
const NAMES = [
  ["Maja", "Lindqvist", "sv"], ["Oskar", "Berggren", "sv"], ["Elin", "Sjöholm", "sv"], ["Viktor", "Ekdahl", "sv"],
  ["Saga", "Nordling", "sv"], ["Hugo", "Wallin", "sv"], ["Alva", "Lundmark", "sv"], ["Nils", "Forsberg", "sv"],
  ["Ebba", "Strand", "sv"], ["Axel", "Holmgren", "sv"], ["Hanna", "Björkman", "sv"], ["Linnea", "Åberg", "sv"],
  ["Daniel", "Hart", "en"], ["Priya", "Natarajan", "en"], ["Tom", "Ashby", "en"], ["Grace", "Okafor", "en"],
  ["Liam", "Brennan", "en"], ["Sofia", "Marchetti", "en"], ["Noah", "Whitfield", "en"], ["Amira", "Haddad", "en"],
];
const STATUSES = ["delivered", "shipped", "processing", "delivered", "returned", "cancelled"];
const SKUS = Object.keys(PRODUCTS);

// Small deterministic PRNG so the files are reproducible.
let seed = 20261214;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const ascii = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const customers = [], orders = [];
let ref = 100101;
NAMES.forEach(([first, last, lang], i) => {
  const id = `cust-${String(i + 1).padStart(2, "0")}`;
  customers.push({ id, name: `${first} ${last}`, email: `${ascii(first)}.${ascii(last)}@mail.example`, lang });
  const n = 2 + (i % 3); // 2 to 4 orders each
  for (let k = 0; k < n; k++) {
    const lines = [];
    const count = 1 + Math.floor(rand() * 3);
    for (let j = 0; j < count; j++) {
      const sku = pick(SKUS);
      if (!lines.find((l) => l.sku === sku)) lines.push({ sku, name: PRODUCTS[sku][0], qty: 1 + Math.floor(rand() * 2) });
    }
    const goods = lines.reduce((s, l) => s + PRODUCTS[l.sku][1] * l.qty, 0);
    const day = 1 + Math.floor(rand() * 28);
    const month = k === n - 1 ? 12 : 9 + Math.floor(rand() * 3); // newest order in December
    const status = k === n - 1 ? pick(["processing", "shipped", "delivered"]) : pick(STATUSES);
    orders.push({
      id: `ord-${ref}`, customer_id: id, order_ref: `PI-${ref}`, status,
      placed_at: `2026-${String(month).padStart(2, "0")}-${String(Math.min(day, 13)).padStart(2, "0")}`,
      items: lines, total_sek: goods + (goods >= 499 ? 0 : 49),
    });
    ref += 1 + Math.floor(rand() * 7);
  }
});

writeFileSync(new URL("../data/seed/customers.json", import.meta.url), JSON.stringify(customers, null, 2) + "\n");
writeFileSync(new URL("../data/seed/orders.json", import.meta.url), JSON.stringify(orders, null, 2) + "\n");
console.log(`${customers.length} customers, ${orders.length} orders`);
