# Job: ingredients (normalize)

Turn each messy ingredient line into clean, structured data: quantity, unit, name, canonical ingredient and grams.

| | |
|---|---|
| Input | `data/jobs/ingredients/input/batch-NNN.json` |
| Output | `data/jobs/ingredients/output/batch-NNN.json` |
| Schemas | [output](../schemas/ingredients.output.schema.json), [input](../schemas/ingredients.input.schema.json) |
| Validate | `node scripts/validate.mjs ingredients data/jobs/ingredients/output/batch-NNN.json` |
| Issue labels | `job/ingredients`, `status/ready`, `agent-ready` |
| Batch size | 250 recipes (95 batches) |
| Reference | [`ingredient-map.json`](../data/reference/ingredient-map.json) (221 canonical slugs), [`units.json`](../data/reference/units.json) (units) |
New here? Read the [README quickstart](../README.md#60-second-quickstart) first. If `validate.mjs` prints OK you followed this spec.

## Goal

Scraped ingredient lines are inconsistent ("1 cup (123g) whole wheat flour or white whole-wheat flour (spooned & leveled)", "2 g arlic cloves"). PanPal needs consistent data for scaling servings, ingredient icons, the pantry feature, nutrition and shopping lists. For every line you produce the same fields every time.

## Input

```json
{ "recipe_id": 20762, "slug": "…", "title": "…", "source_name": "…", "source_url": "https://…", "servings": 7, "view_count": 1241,
  "ingredients": [ { "amount": "1", "unit": "cup", "name": "(123g) whole wheat flour or white whole-wheat flour (spooned & leveled)" } ] }
```

These are the English-catalog recipes. `amount`, `unit` and `name` are strings exactly as scraped, so they can be wrong or misplaced (units inside the name, amounts inside the name, HTML entities, prices such as `($0.89)`). Input lines are numbered 0, 1, 2, … in order.

## Output

```json
{ "job": "ingredients", "batch": "batch-001",
  "recipes": [ { "recipe_id": 20762,
    "ingredients": [ { "index": 0, "qty": 1, "unit": "cup", "name": "whole wheat flour", "canonical": "whole-wheat-flour",
                       "grams": 123, "prep": "or white whole-wheat flour; spooned and leveled" } ],
    "notes": "optional" } ] }
```

| Field | Meaning |
|---|---|
| `index` | Position of the input line. Output has exactly as many lines as the input, in the same order. |
| `qty` | Number (decimal, `0.25` not `1/4`) or `null` when there is no amount |
| `qty_max` | Only for ranges ("2-3 cups" → `qty 2`, `qty_max 3`). Must not be smaller than `qty`. |
| `unit` | One id from [`units.json`](../data/reference/units.json): tsp, tbsp, cup, floz, pint, quart, gallon, ml, l, g, kg, oz, lb, piece, clove, slice, can, jar, package, bunch, head, stalk, sprig, pinch, dash, stick, sheet, strip, drop, handful, inch, cm, `to-taste`, or `""` for plain counts ("2 eggs") |
| `name` | The ingredient only, in English, lower case unless a proper noun, no quantity, no unit, no price, no HTML entities, no brackets |
| `canonical` | The best slug from `ingredient-map.json` (the schema lists all 221). Use `generic-jar` only when nothing fits. |
| `grams` | Estimated weight of the whole line in grams, or `null` when you cannot say |
| `prep` | Optional: preparation or alternative, short ("minced", "or frozen, thawed") |
| `optional` | Optional boolean, `true` for "optional", "for garnish", "for serving" |

## Rules

1. **Same number of lines, same order.** Never merge or split input lines. If a line is really two ingredients ("salt and pepper") keep it one line and note it.
2. **Fix misplaced data.** A unit stuck in the name ("2 g arlic cloves" is really 2 cloves of garlic with the "g" cut off the word) goes in the right field; say so in the recipe `notes`.
3. **Weights in brackets win.** "1 cup (123g) flour" → `qty 1, unit cup, grams 123`. Metric hints ("240ml") are not needed once you have grams.
4. **Grams:** weights convert exactly (oz 28.35, lb 453.6). Volumes convert with a sensible density (1 cup all-purpose flour ≈ 125 g, 1 cup sugar ≈ 200 g, 1 cup water or milk ≈ 240 g, 1 tbsp butter ≈ 14 g). Counts ("1 onion") use a typical weight only if you are confident, otherwise `null`. A `null` is better than a bad guess; a weight unit with `grams: null` raises a warning.
5. **to-taste lines:** `unit "to-taste"`, `qty null`.
6. **Alternatives:** keep the first choice as `name` and put the alternative in `prep` ("or white whole-wheat flour").
7. **canonical** is about the real ingredient: `all-purpose-flour` for "plain flour", `lemon` for lemon juice or zest, `tahini` for sesame paste. See `ingredient-map.json` for the match patterns that PanPal itself uses; where it and your judgement differ, trust your judgement and mention it in the notes.
8. **Fallback:** `generic-jar` produces a warning so that the owner can see which ingredients are missing from the map. Do not use it just because the match is not exact; use it when nothing is close (sofrito, fondant, dashi).
9. No HTML entities and no prices in `name` (these are hard errors).

## Worked examples

### Example 1: brackets, alternatives, optional lines

**Healthy Whole Wheat Oatmeal Pancakes** (recipe_id 20762)

| # | amount | unit | name |
|---|---|---|---|
| 0 | 1 | cup | (123g) whole wheat flour or white whole-wheat flour (spooned &amp; leveled) |
| 1 | 1/2 | cup | (43g) old-fashioned whole rolled oats or quick oats (not instant) |
| 2 | 1/4 | teaspoon | salt |
| 3 | 2 | teaspoons | baking powder |
| 4 | 1 | teaspoon | ground cinnamon |
| 5 | 1 |  | large egg or 2 egg whites |
| 6 | 1 | cup | (240ml) milk* |
| 7 | 2 | Tablespoons | packed light or dark brown sugar |
| 8 | 1/4 | cup | (63g) Greek yogurt* |
| 9 | 1 | teaspoon | pure vanilla extract |
| 10 |  |  | optional: 1/2 cup add-ins like chocolate chips or fruit |

Output:

```json
{
  "recipe_id": 20762,
  "ingredients": [
    {
      "index": 0,
      "qty": 1,
      "unit": "cup",
      "name": "whole wheat flour",
      "canonical": "whole-wheat-flour",
      "grams": 123,
      "prep": "or white whole-wheat flour; spooned and leveled"
    },
    {
      "index": 1,
      "qty": 0.5,
      "unit": "cup",
      "name": "old-fashioned rolled oats",
      "canonical": "oats",
      "grams": 43,
      "prep": "or quick oats; not instant"
    },
    {
      "index": 2,
      "qty": 0.25,
      "unit": "tsp",
      "name": "salt",
      "canonical": "salt",
      "grams": 1.5
    },
    {
      "index": 3,
      "qty": 2,
      "unit": "tsp",
      "name": "baking powder",
      "canonical": "baking-powder",
      "grams": 9.6
    },
    {
      "index": 4,
      "qty": 1,
      "unit": "tsp",
      "name": "ground cinnamon",
      "canonical": "cinnamon",
      "grams": null
    },
    {
      "index": 5,
      "qty": 1,
      "unit": "",
      "name": "large egg",
      "canonical": "egg",
      "grams": null,
      "prep": "or 2 egg whites"
    },
    {
      "index": 6,
      "qty": 1,
      "unit": "cup",
      "name": "milk",
      "canonical": "milk",
      "grams": 240
    },
    {
      "index": 7,
      "qty": 2,
      "unit": "tbsp",
      "name": "brown sugar",
      "canonical": "brown-sugar",
      "grams": 26.6,
      "prep": "packed; light or dark"
    },
    {
      "index": 8,
      "qty": 0.25,
      "unit": "cup",
      "name": "Greek yogurt",
      "canonical": "yogurt",
      "grams": 63
    },
    {
      "index": 9,
      "qty": 1,
      "unit": "tsp",
      "name": "pure vanilla extract",
      "canonical": "vanilla-extract",
      "grams": null
    },
    {
      "index": 10,
      "qty": 0.5,
      "unit": "cup",
      "name": "add-ins chocolate chips or fruit",
      "canonical": "chocolate-chips",
      "grams": null,
      "optional": true
    }
  ]
}
```

Notes on this one: line 0 takes the 123 g from the brackets; line 5 keeps "large egg" and puts the alternative in `prep`; line 6 loses the stray `*`; line 10 is an optional add-in with an amount hidden in the name, so it becomes `qty 0.5, unit cup, optional true`.

### Example 2: broken source text

**Chinese Tea Eggs** (recipe_id 5865)

| # | amount | unit | name |
|---|---|---|---|
| 0 | 12 |  | eggs |
| 1 | 4 | cups | water |
| 2 | 6 | tablespoons | low-sodium soy sauce |
| 3 | 3 | tablespoons | Chinese pu-erh tea leaf |
| 4 | 1 |  | stick  cinnamon |
| 5 | 1 |  | star anise |
| 6 | 6 | clove | s |
| 7 | ½ | teaspoon | Chinese five-spice powder |
| 8 | 1 | teaspoon | sugar |

Output:

```json
{
  "recipe_id": 5865,
  "ingredients": [
    {
      "index": 0,
      "qty": 12,
      "unit": "",
      "name": "eggs",
      "canonical": "egg",
      "grams": null
    },
    {
      "index": 1,
      "qty": 4,
      "unit": "cup",
      "name": "water",
      "canonical": "water",
      "grams": 960
    },
    {
      "index": 2,
      "qty": 6,
      "unit": "tbsp",
      "name": "low-sodium soy sauce",
      "canonical": "soy-sauce",
      "grams": 90
    },
    {
      "index": 3,
      "qty": 3,
      "unit": "tbsp",
      "name": "Chinese pu-erh tea leaf",
      "canonical": "tea",
      "grams": 45
    },
    {
      "index": 4,
      "qty": 1,
      "unit": "stick",
      "name": "cinnamon",
      "canonical": "cinnamon",
      "grams": null
    },
    {
      "index": 5,
      "qty": 1,
      "unit": "",
      "name": "star anise",
      "canonical": "star-anise",
      "grams": null
    },
    {
      "index": 6,
      "qty": 6,
      "unit": "",
      "name": "whole cloves",
      "canonical": "clove",
      "grams": null,
      "prep": "source text reads '6 clove s'"
    },
    {
      "index": 7,
      "qty": 0.5,
      "unit": "tsp",
      "name": "Chinese five-spice powder",
      "canonical": "spice-blend",
      "grams": null
    },
    {
      "index": 8,
      "qty": 1,
      "unit": "tsp",
      "name": "sugar",
      "canonical": "sugar",
      "grams": 4.2
    }
  ]
}
```

Notes: line 4 is "1 stick cinnamon", with the unit stuck in the name; line 6 is "6 clove s" (a split word) and means 6 cloves, the spice, so `canonical` is `clove`, not `garlic`.

## Common mistakes / FAQ

- **"Is 'clove' the garlic unit or the spice?"** Look at the name. `unit: "clove"` with `name: "garlic"` is garlic; "whole cloves" or "ground cloves" is the spice (`canonical: "clove"`).
- **"The amount is '1' and the unit is 'large'."** Size words are not units. Use `unit ""` and put "large" at the start of the name or in `prep`.
- **"What about '2 (15 oz) cans'?"** `qty 2, unit can`, `grams` = 2 × 15 oz × 28.35 = 850, and `prep` "15 oz".
- **"Fractions and unicode."** Convert ½, 1 1/2, 1½ to decimals: 0.5, 1.5, 1.5.
- **"The line is a heading ('For the sauce:')."** Keep the line (same count!): `qty null, unit "", name "for the sauce", canonical generic-jar`, and put `"section heading"` in `prep`.
- **"Translating?"** Ingredients are already English in this job; the Indonesian recipes go through the [translate job](translate.md) first.
- **"My canonical is not in the list."** The schema validates against the list. Pick the closest slug, or `generic-jar`, and mention the gap in `notes` so the owner can extend the map.

## Check and submit

```bash
node scripts/validate.mjs ingredients data/jobs/ingredients/output/batch-NNN.json   # exit code 0 = OK
```

Then open a pull request that adds only that file, titled `ingredients: batch-NNN`, with `Closes #<issue number>` in the body. CI runs the same validator. Warnings do not fail CI, but read them: they often point at real mistakes. See [CONTRIBUTING.md](../CONTRIBUTING.md).
