#!/usr/bin/env node
// PanPal data-job validator. Zero dependencies (Node 18+).
//   node scripts/validate.mjs <job> <output-file-or-dir> [--sample] [--quiet]
// job: tools | translate | ingredients | tagging   -> output is a .json file  data/jobs/<job>/output/batch-NNN.json
//      photos | restyle                            -> output is a directory data/jobs/<job>/output/batch-NNN/ (manifest.json + <recipe_id>.webp)
// --sample: allow a subset of the input batch (files in examples/). Every recipe_id must still exist in the input.
// Exit code 0 = no errors (warnings are allowed), 1 = errors, 2 = bad usage.
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { validateSchema } from "./lib/minischema.mjs";
import { webpInfo } from "./lib/webp.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const [job, target] = args.filter((a) => !a.startsWith("--"));
const JSON_JOBS = ["tools", "translate", "ingredients", "tagging"];
const IMG_JOBS = ["photos", "restyle"];
if (![...JSON_JOBS, ...IMG_JOBS].includes(job) || !target) {
  console.error("usage: node scripts/validate.mjs <tools|translate|ingredients|tagging|photos|restyle> <output file or dir> [--sample]");
  process.exit(2);
}
const SAMPLE = flags.has("--sample");
const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const refs = (p) => readJson(join(ROOT, "data/reference", p));

function finish(label, n, total) {
  for (const w of warnings.slice(0, 200)) console.log("WARN  " + w);
  if (warnings.length > 200) console.log("WARN  ... " + (warnings.length - 200) + " more warnings");
  for (const e of errors.slice(0, 200)) console.log("ERROR " + e);
  if (errors.length > 200) console.log("ERROR ... " + (errors.length - 200) + " more errors");
  console.log((errors.length ? "FAIL " : "OK   ") + label + ": " + n + "/" + total + " recipes, " + errors.length + " errors, " + warnings.length + " warnings");
  process.exit(errors.length ? 1 : 0);
}

// ---- locate batch + input
const isDir = IMG_JOBS.includes(job);
if (!existsSync(target)) { console.error("not found: " + target); process.exit(2); }
if (isDir !== statSync(target).isDirectory()) { console.error(job + " output must be " + (isDir ? "a directory containing manifest.json" : "a .json file")); process.exit(1); }
const base = isDir ? basename(target.replace(/\/+$/, "")) : basename(target);
const m = base.match(/^(batch-\d{3})(\.sample)?(\.json)?$/);
if (!m) { console.error("bad name " + JSON.stringify(base) + ": must be batch-NNN" + (isDir ? "" : ".json") + (SAMPLE ? " (or batch-NNN.sample)" : "")); process.exit(1); }
const batch = m[1];
if (m[2] && !SAMPLE) { console.error("a .sample name needs the --sample flag (samples live in examples/, real outputs in data/jobs/" + job + "/output/)"); process.exit(1); }
const inPath = join(ROOT, "data/jobs", job, "input", batch + ".json");
if (!existsSync(inPath)) { console.error("no input batch " + batch + " exists for job " + job + " (expected " + inPath.replace(ROOT + "/", "") + ")"); process.exit(1); }
const input = readJson(inPath);
const want = new Map(input.recipes.map((r) => [r.recipe_id, r]));

// ---- load output
let out;
let manifestPath;
if (isDir) {
  manifestPath = join(target, "manifest.json");
  if (!existsSync(manifestPath)) { console.error("missing " + manifestPath); process.exit(1); }
  try { out = readJson(manifestPath); } catch (e) { console.error("manifest.json is not valid JSON: " + e.message); process.exit(1); }
} else {
  try { out = readJson(target); } catch (e) { console.error("output is not valid JSON: " + e.message); process.exit(1); }
}
const schema = readJson(join(ROOT, "schemas", job + ".output.schema.json"));
for (const e of validateSchema(out, schema)) err("schema " + e);
if (out && out.batch !== batch) err('"batch" must be "' + batch + '" (got ' + JSON.stringify(out && out.batch) + ")");
if (out && typeof out === "object") {
  // coverage / duplicates
  const list = (isDir ? [...(out.images || []), ...(out.skipped || [])] : out.recipes) || [];
  const seen = new Set();
  for (const r of list) {
    if (!r || !Number.isInteger(r.recipe_id)) continue;
    if (!want.has(r.recipe_id)) err("recipe " + r.recipe_id + " is not in input " + batch);
    if (seen.has(r.recipe_id)) err("recipe " + r.recipe_id + " appears more than once");
    seen.add(r.recipe_id);
  }
  if (!SAMPLE) {
    const missing = [...want.keys()].filter((id) => !seen.has(id));
    if (missing.length) err(missing.length + " recipe(s) from " + batch + " are missing from the output, first ids: " + missing.slice(0, 10).join(", "));
  }
  if (SAMPLE && seen.size === 0) err("a sample needs at least one recipe");
  var covered = seen.size;
}
const total = input.recipes.length;

function eachOut(fn) {
  for (const r of out.recipes || []) {
    if (!r || !want.has(r.recipe_id)) continue;
    fn(r, want.get(r.recipe_id));
  }
}

function checkTools() {
  const vocab = new Map(refs("tools.json").tools.map((t) => [t.slug, t]));
  eachOut((r, src) => {
    const at = "recipe " + r.recipe_id;
    const n = src.steps.length;
    const keys = new Set();
    let serves = 0;
    for (const t of r.tools || []) {
      const def = vocab.get(t.slug);
      if (!def) continue; // schema already reported
      if (def.type !== t.role && !(t.role === "serve" && def.can_serve)) err(at + ": " + t.slug + " is a " + def.type + " tool and cannot be listed with role " + t.role);
      for (const s of t.steps || []) if (Number.isInteger(s) && s >= n) err(at + ": " + t.slug + " step " + s + " out of range (this recipe has steps 0.." + (n - 1) + ")");
      const k = t.role + ":" + t.slug;
      if (keys.has(k)) err(at + ": " + k + " is listed twice (merge the steps)");
      keys.add(k);
      if (t.role === "serve") serves++;
    }
    if (!(r.tools || []).length) warn(at + ": no tools listed");
    else if (serves === 0) warn(at + ": no serving ware (role serve)");
    if ((r.tools || []).length > 14) warn(at + ": more than 14 tools; keep only meaningful ones");
  });
}

const ID_WORDS = /\b(dan|dengan|yang|untuk|hingga|sampai|masukkan|tambahkan|aduk|panaskan|tumis|lalu|secukupnya|bawang|tepung|gula|garam|telur|ayam|daging|santan|kecap|sendok|siung|iris|cincang|potong|goreng|rebus)\b/i;
function checkTranslate() {
  eachOut((r, src) => {
    const at = "recipe " + r.recipe_id;
    if (r.ingredients_en.length !== src.ingredients.length) err(at + ": ingredients_en has " + r.ingredients_en.length + " lines, input has " + src.ingredients.length + " (keep the same lines in the same order)");
    if (r.steps_en.length !== src.steps.length) err(at + ": steps_en has " + r.steps_en.length + " steps, input has " + src.steps.length + " (do not merge or split steps)");
    if (src.description_original || src.description_en_existing) { if (!r.description_en.trim()) err(at + ": description_en is empty but the input has a description"); }
    if (/&#?\w+;/.test(r.title_en + " " + r.description_en + r.steps_en.join(" ") + r.ingredients_en.map((x) => x.name).join(" "))) err(at + ": HTML entity left in the text (decode &amp; &#039; and similar)");
    if (ID_WORDS.test(r.title_en.replace(/\([^)]*\)/g, " "))) warn(at + ": title_en may still be Indonesian: " + r.title_en);
    r.ingredients_en.forEach((g, i) => { if (ID_WORDS.test(g.name + " " + g.unit)) warn(at + ": ingredients_en[" + i + "] may still be Indonesian: " + g.name); });
    r.steps_en.forEach((s, i) => { if ((s.match(ID_WORDS) || []).length >= 2 && /\b(dan|yang|untuk|dengan|hingga|lalu)\b/i.test(s)) warn(at + ": steps_en[" + i + "] may still be Indonesian"); });
    r.steps_en.forEach((s, i) => { const a = (src.steps[i] || "").length; if (a > 80 && s.length < a * 0.3) warn(at + ": steps_en[" + i + "] is much shorter than the source step"); });
  });
}

function checkIngredients() {
  eachOut((r, src) => {
    const at = "recipe " + r.recipe_id;
    if (r.ingredients.length !== src.ingredients.length) { err(at + ": expected " + src.ingredients.length + " ingredient lines, got " + r.ingredients.length); return; }
    r.ingredients.forEach((g, i) => {
      const a = at + " line " + i;
      if (g.index !== i) err(a + ': "index" must be ' + i);
      if (/&#?\w+;/.test(g.name)) err(a + ': "name" still contains an HTML entity');
      if (/\$\s?\d/.test(g.name)) err(a + ': "name" still contains a price');
      if (g.qty_max != null && g.qty != null && g.qty_max < g.qty) err(a + ": qty_max is smaller than qty");
      if (g.unit === "to-taste" && g.qty != null) warn(a + ": to-taste lines normally have qty null");
      if (g.canonical === "generic-jar") warn(a + ": canonical is the fallback slug (" + JSON.stringify(src.ingredients[i].name).slice(0, 60) + ")");
      const raw = src.ingredients[i];
      if (g.qty == null && /\d/.test(raw.amount || "") ) warn(a + ": input amount " + JSON.stringify(raw.amount) + " but qty is null");
      if (g.grams == null && g.unit !== "to-taste" && g.qty != null && ["g", "kg", "oz", "lb"].includes(g.unit)) warn(a + ": weight unit but grams is null");
    });
  });
}

const TERMS = {
  meat: /\b(beef|pork|bacon|ham|sausage|lamb|veal|steak|ground meat|chorizo|prosciutto|pepperoni|salami|ribs|brisket|meatball|hot dog|gelatin|lard)\b|\bdaging\b/i,
  poultry: /\b(chicken|turkey|duck|poultry|drumstick|thigh)\b/i,
  fish: /\b(fish|salmon|tuna|cod|tilapia|halibut|anchov\w*|sardine|mackerel|trout|haddock|snapper|catfish|herring|fish sauce|worcestershire|dashi|bonito)\b/i,
  shellfish: /\b(shrimp|prawn|crab|lobster|clam|mussel|oyster|scallop|squid|calamari|octopus|crawfish)\b/i,
  dairy: /\b(milk|cheese|butter|cream|yogurt|yoghurt|ghee|whey|parmesan|mozzarella|cheddar|ricotta|mascarpone|half-and-half)\b/i,
  egg: /\b(eggs?|mayo|mayonnaise|meringue)\b/i,
  honey: /\bhoney\b/i,
  peanut: /\bpeanuts?\b/i,
  soy: /\b(soy|soya|tofu|tempeh|edamame|miso|tamari)\b/i,
  sesame: /\b(sesame|tahini)\b/i,
  wheat: /\b(wheat|flour|pasta|bread|breadcrumbs?|noodles?|spaghetti|macaroni|lasagna|couscous|semolina|panko|tortillas?|crackers?)\b/i,
  pork: /\b(pork|bacon|ham|prosciutto|pancetta|pepperoni|salami|chorizo|lard)\b/i,
  beef: /\b(beef|steak|brisket|veal|sirloin|ribeye)\b/i,
  alcohol: /\b(wine|beer|rum|bourbon|whiskey|vodka|sake|mirin|brandy|liqueur|tequila|champagne)\b/i,
};
const NOT = /(almond|coconut|soy|oat|rice|cashew|plant|vegan|dairy-free)\s+(milk|butter|cheese|cream|yogurt)|peanut butter|nut butter|cocoa butter|butternut|butter bean|butter lettuce|root beer|ginger beer|cream of tartar|eggplant|sugar-free|wine vinegar|rice flour|almond flour|coconut flour|gluten-free (flour|pasta|bread|noodles)|vegan (butter|cheese|mayo|egg)/gi;
function hits(lines, key) { return lines.filter((l) => TERMS[key].test(l.replace(NOT, " "))); }
function checkTagging() {
  const tags = refs("tags.json").facets;
  const norm = (s) => s.toLowerCase().replace(/&amp;|&#?\w+;/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  const IMPLIES = { vegan: ["vegetarian", "pescatarian", "dairy-free", "no-pork", "no-beef", "no-seafood"], vegetarian: ["pescatarian", "no-pork", "no-beef", "no-seafood"], pescatarian: ["no-pork", "no-beef"], keto: ["low-carb"] };
  eachOut((r, src) => {
    const at = "recipe " + r.recipe_id;
    const t = r.tags;
    if (!t) return;
    const diet = t.diet || [], all = t.allergens || [];
    for (const [d, imp] of Object.entries(IMPLIES)) if (diet.includes(d)) for (const x of imp) if (!diet.includes(x)) err(at + ': diet "' + d + '" implies "' + x + '" (add it)');
    if (diet.includes("dairy-free") && all.includes("dairy")) err(at + ": dairy-free contradicts allergen dairy");
    if (diet.includes("gluten-free") && all.includes("wheat")) err(at + ": gluten-free contradicts allergen wheat");
    if ((diet.includes("vegan") || diet.includes("vegetarian")) && (all.includes("fish") || all.includes("shellfish"))) err(at + ": vegetarian/vegan contradicts allergen fish/shellfish");
    if (diet.includes("vegan") && (all.includes("dairy") || all.includes("eggs"))) err(at + ": vegan contradicts allergen dairy/eggs");
    // evidence must quote real ingredient lines
    const lines = src.ingredients.map((i) => (i.amount + " " + i.unit + " " + i.name).trim());
    const nl = lines.map(norm);
    const ev = r.evidence || { diet: {}, allergens: {} };
    for (const [facet, vals] of [["diet", diet], ["allergens", all]]) {
      const e = ev[facet] || {};
      for (const v of vals) {
        if (!Array.isArray(e[v]) || !e[v].length) { err(at + ": missing evidence." + facet + "." + v); continue; }
        for (const q of e[v]) {
          if (norm(q) === "no restricted ingredient") { if (facet === "allergens") err(at + ": allergen " + v + " needs ingredient lines as evidence, not a placeholder"); continue; }
          const nq = norm(q);
          if (nq.length < 3 || !nl.some((l) => l.includes(nq))) err(at + ": evidence." + facet + "." + v + " " + JSON.stringify(q) + " does not appear in any ingredient line");
        }
      }
      for (const k of Object.keys(e)) if (!vals.includes(k)) err(at + ": evidence." + facet + "." + k + " is given but " + k + " is not tagged");
    }
    // keyword cross-checks (warnings: can have false positives)
    const w = (m) => warn(at + ": " + m);
    const meat = hits(lines, "meat").concat(hits(lines, "poultry"));
    if (diet.includes("vegetarian") && (meat.length || hits(lines, "fish").length || hits(lines, "shellfish").length)) w("tagged vegetarian but ingredients mention " + JSON.stringify((meat[0] || hits(lines, "fish")[0] || hits(lines, "shellfish")[0])));
    if (diet.includes("vegan") && (hits(lines, "dairy").length || hits(lines, "egg").length || hits(lines, "honey").length)) w("tagged vegan but ingredients mention dairy/egg/honey");
    if (diet.includes("pescatarian") && meat.length) w("tagged pescatarian but ingredients mention " + JSON.stringify(meat[0]));
    if (diet.includes("no-pork") && hits(lines, "pork").length) w("tagged no-pork but ingredients mention pork");
    if (diet.includes("no-beef") && hits(lines, "beef").length) w("tagged no-beef but ingredients mention beef");
    if (diet.includes("halal") && (hits(lines, "pork").length || hits(lines, "alcohol").length)) w("tagged halal but ingredients mention pork or alcohol");
    if (diet.includes("no-seafood") && (hits(lines, "fish").length || hits(lines, "shellfish").length)) w("tagged no-seafood but ingredients mention fish or shellfish");
    for (const [a, key] of [["dairy", "dairy"], ["eggs", "egg"], ["peanuts", "peanut"], ["soy", "soy"], ["sesame", "sesame"], ["wheat", "wheat"], ["fish", "fish"], ["shellfish", "shellfish"]]) {
      if (!all.includes(a) && hits(lines, key).length) w("allergen " + a + " not tagged but " + JSON.stringify(hits(lines, key)[0]) + " looks like it");
    }
    if (t.main_protein === "none" && (meat.length || hits(lines, "fish").length || hits(lines, "shellfish").length)) w("main_protein is none but the recipe has meat or seafood");
  });
}

function checkImages() {
  const cfg = job === "photos" ? { maxKb: 400, w: 1080, h: 1920 } : { maxKb: 500, w: 1080, h: 1920 };
  const serve = new Set(refs("tools.json").tools.filter((t) => t.type === "serve").map((t) => t.slug));
  const files = readdirSync(target).filter((f) => f !== "manifest.json");
  const listed = new Set();
  for (const im of out.images || []) {
    if (!want.has(im.recipe_id)) continue;
    const at = "recipe " + im.recipe_id;
    if (im.file !== im.recipe_id + ".webp") err(at + ': file must be "' + im.recipe_id + '.webp"');
    listed.add(im.file);
    const p = join(target, im.file);
    if (!existsSync(p)) { err(at + ": " + im.file + " is listed in the manifest but missing"); continue; }
    const buf = readFileSync(p);
    const info = webpInfo(buf);
    if (!info) { err(at + ": " + im.file + " is not a valid WebP file"); continue; }
    if (info.animated) err(at + ": animated WebP is not allowed");
    if (info.width !== cfg.w || info.height !== cfg.h) err(at + ": " + im.file + " is " + info.width + "x" + info.height + ", must be exactly " + cfg.w + "x" + cfg.h + " (9:16)");
    if (buf.length > cfg.maxKb * 1000) err(at + ": " + im.file + " is " + Math.round(buf.length / 1000) + " KB, limit is " + cfg.maxKb + " KB");
    if (job === "restyle" && want.get(im.recipe_id).reference_url !== im.reference_url) err(at + ": reference_url must equal the input reference_url");
    if (!serve.has(im.serve_ware)) err(at + ": serve_ware " + JSON.stringify(im.serve_ware) + " is not a serve item in tools.json");
    if (/(watermark|logo|text overlay)/i.test(im.prompt) && !/\bno\b[^.]*(watermark|logo|text)/i.test(im.prompt)) warn(at + ": prompt mentions watermark/logo/text without saying 'no'");
  }
  for (const f of files) {
    if (statSync(join(target, f)).isDirectory()) { if (SAMPLE) continue; err("unexpected folder " + f); continue; }
    if (!listed.has(f)) { if (SAMPLE && !/\.webp$/.test(f)) continue; err("file " + f + " is not listed in manifest.json"); }
  }
  if (!(out.images || []).length) warn("manifest has no images");
  if ((out.skipped || []).length) warn((out.skipped || []).length + " recipes skipped; the owner will reopen them");
}

// ---- per job checks
if (out && Array.isArray(out.recipes) || isDir) {
  if (job === "tools") checkTools();
  if (job === "translate") checkTranslate();
  if (job === "ingredients") checkIngredients();
  if (job === "tagging") checkTagging();
  if (isDir) checkImages();
}
finish(job + " " + batch + (SAMPLE ? " (sample)" : ""), covered || 0, total);

