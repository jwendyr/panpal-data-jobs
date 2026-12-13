#!/usr/bin/env node
// Generates schemas/*.schema.json from the reference files. Run: node scripts/build-schemas.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const rd = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const tools = rd("data/reference/tools.json").tools.map((t) => t.slug);
const canon = [...new Set([...rd("data/reference/ingredient-map.json").rules.map((r) => r.slug), rd("data/reference/ingredient-map.json").fallback])];
const units = rd("data/reference/units.json").units;
const tags = rd("data/reference/tags.json").facets;
const serve = rd("data/reference/tools.json").tools.filter((t) => t.type === "serve").map((t) => t.slug);
const S = (extra = {}) => ({ type: "string", ...extra });
const I = (extra = {}) => ({ type: "integer", ...extra });
const head = (job, title, extra) => ({
  $schema: "http://json-schema.org/draft-07/schema#", title, type: "object", required: ["job", "batch", "recipes"],
  properties: { job: { const: job }, batch: S({ pattern: "^batch-[0-9]{3}$" }), ...extra.props },
});
const out = {};
const ing = { type: "object", required: ["amount", "unit", "name"], properties: { amount: S(), unit: S(), name: S() } };
const common = { recipe_id: I({ minimum: 1 }), slug: S(), title: S({ minLength: 1 }), source_name: S(), source_url: { type: ["string", "null"] }, servings: { type: ["integer", "null"] }, view_count: { type: ["integer", "null"] } };
const inp = (job, extraProps, req = []) => ({
  $schema: "http://json-schema.org/draft-07/schema#", title: job + " input batch", type: "object", required: ["job", "batch", "count", "recipes"],
  properties: { job: { const: job }, batch: S(), count: I(), order: S(), generated: S(), recipes: { type: "array", minItems: 1, items: { type: "object", required: ["recipe_id", "title", "source_name", "source_url", ...req], properties: { ...common, ...extraProps } } } },
});
// ---- inputs
out["tools.input"] = inp("tools", { ingredients: { type: "array", items: ing }, steps: { type: "array", items: S() } }, ["ingredients", "steps"]);
out["translate.input"] = inp("translate", { origin: S({ enum: ["indonesian", "english-origin-machine-translated-to-indonesian"] }), title_original: S(), description_original: { type: ["string", "null"] }, description_en_existing: { type: ["string", "null"] }, ingredients: { type: "array", items: ing }, steps: { type: "array", items: S() } }, ["origin", "ingredients", "steps"]);
out["ingredients.input"] = inp("ingredients", { ingredients: { type: "array", items: ing } }, ["ingredients"]);
out["tagging.input"] = inp("tagging", { description: { type: ["string", "null"] }, prep_time_min: { type: ["integer", "null"] }, cook_time_min: { type: ["integer", "null"] }, total_time_min: { type: ["integer", "null"] }, difficulty: { type: ["string", "null"] }, nutrition_per_serving: { type: "object" }, ingredients: { type: "array", items: ing }, steps: { type: "array", items: S() } }, ["ingredients", "steps"]);
out["photos.input"] = inp("photos", { title_original: S(), language: S({ enum: ["english", "indonesian"] }), description: { type: ["string", "null"] }, ingredients: { type: "array", items: ing }, steps: { type: "array", items: S() } }, ["language", "ingredients", "steps"]);
out["restyle.input"] = inp("restyle", { reference_url: S({ pattern: "^https?://" }), key_ingredients: { type: "array", items: S() } }, ["reference_url"]);
// ---- outputs
out["tools.output"] = { ...head("tools", "tools output", {}), properties: { job: { const: "tools" }, batch: S({ pattern: "^batch-[0-9]{3}$" }), recipes: { type: "array", items: { type: "object", additionalProperties: false, required: ["recipe_id", "tools"], properties: { recipe_id: I({ minimum: 1 }), tools: { type: "array", maxItems: 30, items: { type: "object", additionalProperties: false, required: ["slug", "role", "required", "steps"], properties: { slug: S({ enum: tools }), role: S({ enum: ["prep", "serve"] }), required: { type: "boolean" }, steps: { type: "array", minItems: 1, uniqueItems: true, items: I({ minimum: 0 }) }, notes: S() } } }, notes: S() } } } } };
out["translate.output"] = { ...head("translate", "translate output", {}), properties: { job: { const: "translate" }, batch: S({ pattern: "^batch-[0-9]{3}$" }), recipes: { type: "array", items: { type: "object", additionalProperties: false, required: ["recipe_id", "title_en", "description_en", "ingredients_en", "steps_en"], properties: { recipe_id: I({ minimum: 1 }), title_en: S({ minLength: 2, maxLength: 160 }), description_en: S({ maxLength: 800 }), ingredients_en: { type: "array", items: { type: "object", additionalProperties: false, required: ["amount", "unit", "name"], properties: { amount: S(), unit: S(), name: S({ minLength: 1 }) } } }, steps_en: { type: "array", items: S({ minLength: 1 }) }, notes: S() } } } } };
out["ingredients.output"] = { ...head("ingredients", "ingredients output", {}), properties: { job: { const: "ingredients" }, batch: S({ pattern: "^batch-[0-9]{3}$" }), recipes: { type: "array", items: { type: "object", additionalProperties: false, required: ["recipe_id", "ingredients"], properties: { recipe_id: I({ minimum: 1 }), ingredients: { type: "array", items: { type: "object", additionalProperties: false, required: ["index", "qty", "unit", "name", "canonical", "grams"], properties: { index: I({ minimum: 0 }), qty: { type: ["number", "null"], minimum: 0 }, qty_max: { type: ["number", "null"], minimum: 0 }, unit: S({ enum: units }), name: S({ minLength: 1 }), canonical: S({ enum: canon }), grams: { type: ["number", "null"], minimum: 0 }, prep: { type: ["string", "null"] }, optional: { type: "boolean" } } } }, notes: S() } } } } };
const arr = (f) => ({ type: "array", minItems: f.min, maxItems: f.max, uniqueItems: true, items: S({ enum: f.values }) });
const tagProps = {};
for (const [k, f] of Object.entries(tags)) tagProps[k] = f.type === "array" ? arr(f) : f.type === "boolean" ? { type: "boolean" } : S({ enum: f.values });
const evid = (vals) => ({ type: "object", additionalProperties: false, properties: Object.fromEntries(vals.map((v) => [v, { type: "array", minItems: 1, items: S({ minLength: 2 }) }])) });
out["tagging.output"] = { ...head("tagging", "tagging output", {}), properties: { job: { const: "tagging" }, batch: S({ pattern: "^batch-[0-9]{3}$" }), recipes: { type: "array", items: { type: "object", additionalProperties: false, required: ["recipe_id", "tags", "evidence"], properties: { recipe_id: I({ minimum: 1 }), tags: { type: "object", additionalProperties: false, required: Object.keys(tags), properties: tagProps }, evidence: { type: "object", additionalProperties: false, required: ["diet", "allergens"], properties: { diet: evid(tags.diet.values), allergens: evid(tags.allergens.values) } }, notes: S() } } } } };
const imgBase = (job, extraReq, extraProps) => ({ $schema: "http://json-schema.org/draft-07/schema#", title: job + " manifest", type: "object", additionalProperties: false, required: ["job", "batch", "images"], properties: { job: { const: job }, batch: S({ pattern: "^batch-[0-9]{3}$" }), images: { type: "array", items: { type: "object", additionalProperties: false, required: ["recipe_id", "file", "model", "prompt", "ai_generated", "serve_ware", ...extraReq], properties: { recipe_id: I({ minimum: 1 }), file: S({ pattern: "^[0-9]+\\.webp$" }), model: S({ minLength: 2 }), prompt: S({ minLength: 30 }), ai_generated: { const: true }, serve_ware: S({ enum: serve }), ...extraProps } } }, skipped: { type: "array", items: { type: "object", additionalProperties: false, required: ["recipe_id", "reason"], properties: { recipe_id: I({ minimum: 1 }), reason: S({ minLength: 5 }) } } }, notes: S() } });
out["photos.output"] = imgBase("photos", [], {});
out["restyle.output"] = imgBase("restyle", ["reference_url"], { reference_url: S({ pattern: "^https?://" }) });
mkdirSync(join(ROOT, "schemas"), { recursive: true });
for (const [k, v] of Object.entries(out)) writeFileSync(join(ROOT, "schemas", k + ".schema.json"), JSON.stringify(v, null, 1) + "\n");
console.log("wrote", Object.keys(out).length, "schemas");
