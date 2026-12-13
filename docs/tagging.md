# Job: tagging (controlled vocabulary)

Label every recipe with cuisine, course, diet, allergens, main protein, method, difficulty, occasion, season, kid-friendliness and budget, using a **fixed vocabulary**, and back the diet and allergen claims with evidence from the ingredient list.

| | |
|---|---|
| Input | `data/jobs/tagging/input/batch-NNN.json` |
| Output | `data/jobs/tagging/output/batch-NNN.json` |
| Schemas | [output](../schemas/tagging.output.schema.json), [input](../schemas/tagging.input.schema.json) |
| Validate | `node scripts/validate.mjs tagging data/jobs/tagging/output/batch-NNN.json` |
| Issue labels | `job/tagging`, `status/ready`, `agent-ready` |
| Batch size | 250 recipes (95 batches) |
| Vocabulary | [`data/reference/tags.json`](../data/reference/tags.json) |
New here? Read the [README quickstart](../README.md#60-second-quickstart) first. If `validate.mjs` prints OK you followed this spec.

## Goal

PanPal's filters (Diet, Allergy, cuisine, course, quick/easy, …) need reliable tags for all 23.5k English recipes. The `diet` and `allergens` ids are exactly those of the app's Diet and Allergy filters. A wrong allergen tag can hurt someone, so these two facets need evidence.

## Input

```json
{ "recipe_id": 7903, "slug": "…", "title": "…", "source_name": "…", "source_url": "https://…", "servings": 2, "view_count": 316,
  "description": "…", "prep_time_min": 5, "cook_time_min": null, "total_time_min": 5,
  "difficulty": "beginner",                                        // the source's rating, may be wrong
  "nutrition_per_serving": { "calories": 284, "protein_g": 9, "carbs_g": 19, "fat_g": 21, "fiber_g": null, "sodium_mg": null, "sugar_g": null },
  "ingredients": [ { "amount": "3", "unit": "Tbsp", "name": "Japanese sesame paste (neri goma)" } ],
  "steps": [ "…" ] }
```

## Output

```json
{ "job": "tagging", "batch": "batch-001",
  "recipes": [ { "recipe_id": 7903,
    "tags": { "cuisine": ["japanese"], "course": ["sauce-condiment"], "diet": ["pescatarian", "no-pork", "no-beef", "dairy-free", "halal"],
              "allergens": ["fish", "sesame", "soy", "wheat"], "main_protein": "none", "method": ["assemble"],
              "difficulty": "beginner", "occasion": ["weeknight"], "season": ["any"], "kid_friendly": true, "budget": "budget" },
    "evidence": { "diet": { "pescatarian": ["no restricted ingredient"] }, "allergens": { "fish": ["dashi"], "soy": ["soy sauce"] } },
    "notes": "optional" } ] }
```

## The facets

| Facet | Type | Allowed values (see `tags.json`) |
|---|---|---|
| `cuisine` | 1–2 ids | american, southern-us, tex-mex, mexican, italian, french, mediterranean, greek, middle-eastern, indian, chinese, japanese, korean, thai, vietnamese, indonesian, filipino, cajun-creole, caribbean, spanish, german, british, african, hawaiian, fusion, other |
| `course` | 1–3 ids | breakfast, brunch, appetizer, soup, salad, main, side, snack, dessert, bread, sauce-condiment, drink |
| `diet` | 0–11 ids | vegetarian, vegan, pescatarian, halal, no-pork, no-beef, no-seafood, gluten-free, dairy-free, low-carb, keto |
| `allergens` | 0–8 ids | peanuts, dairy, eggs, wheat, shellfish, soy, fish, sesame |
| `main_protein` | one id | chicken, turkey, beef, pork, lamb, fish, shellfish, egg, tofu-tempeh, legumes, dairy, nuts-seeds, none |
| `method` | 1–3 ids | bake, roast, grill, broil, saute-stir-fry, pan-fry, deep-fry, air-fry, boil, steam, simmer-stew, braise, slow-cooker, pressure-cooker, sous-vide, microwave, no-cook, blend, chill-freeze, assemble |
| `difficulty` | one id | beginner, intermediate, advanced (re-check the source's rating, do not copy it blindly) |
| `occasion` | 0–3 ids | weeknight, meal-prep, party, potluck, holiday, thanksgiving, christmas, easter, halloween, valentines, super-bowl, fourth-of-july, game-day, picnic-bbq, date-night, lunchbox, comfort-food |
| `season` | 0–2 ids | spring, summer, fall, winter, any |
| `kid_friendly` | boolean | `true` unless spicy, alcoholic, or an acquired taste |
| `budget` | one id | budget, moderate, splurge |

(The vocabulary file is the source of truth; the schema enforces it.)

## Rules

1. **Diet is a positive claim.** Include a diet id only if the recipe qualifies for it as written. When in doubt leave it out; a missing tag is safe, a wrong one is not.
2. **Allergens are "contains".** Include an allergen when any ingredient line contains it, including hidden sources: soy sauce → soy **and** wheat; Worcestershire and dashi → fish; mayonnaise → eggs; bread, pasta, flour → wheat; butter, cream, cheese, yogurt → dairy; tahini → sesame.
3. **Evidence.** Every diet id and every allergen needs `evidence`: a list of short quotes that **appear in the ingredient lines** (case and punctuation ignored). For allergens quote the ingredient that contains it. For diet claims quote the lines that matter, or use `["no restricted ingredient"]` when nothing relevant is in the recipe. Evidence for something you did not tag is an error.
4. **Consistency, checked by the validator** (errors): vegan implies vegetarian, pescatarian, dairy-free, no-pork, no-beef, no-seafood; vegetarian implies pescatarian, no-pork, no-beef, no-seafood; pescatarian implies no-pork and no-beef; keto implies low-carb. dairy-free cannot go with allergen dairy, gluten-free not with wheat, vegan/vegetarian not with fish or shellfish allergens, vegan not with dairy/eggs.
5. **Keyword cross-checks** (warnings): the validator also scans the ingredients for meat, fish, dairy, eggs, pork, alcohol and so on and warns when your tags disagree. A warning can be a false positive (explain it in `notes`), but never ignore one about an allergen.
6. **Uncertain ingredients.** Marshmallows and gelatin → not vegetarian. Wine, sherry or mirin → not halal. Granola, soy sauce, oats → do not claim gluten-free. Put the reasoning in `notes`.
7. **main_protein** is the dominant protein; `none` for desserts, vegetable dishes and sauces. Eggs in cake batter are not the "main protein".
8. **method** is how the dish is cooked, most important first. No-cook assembly → `no-cook` or `assemble`.
9. **difficulty** uses steps, techniques and time, not only the source's value.
10. **Counts:** respect the min/max in the table.

## Worked examples

### Example 1: a condiment with a hidden fish ingredient

**How to Make Sesame Sauce (Goma Dare)** (recipe_id 7903), 5 min, source difficulty beginner

Ingredients: 3 Tbsp Japanese sesame paste (neri goma); 4 tsp sugar; 1 Tbsp soy sauce; 4 tsp rice vinegar (unseasoned); 2 Tbsp dashi (Japanese soup stock); ⅛ tsp Diamond Crystal kosher salt

11 steps; first: If you‘re here for the old version of my Sesame Sauce recipe, please see the Notes at the end of the…

Output:

```json
{
  "recipe_id": 7903,
  "tags": {
    "cuisine": [
      "japanese"
    ],
    "course": [
      "sauce-condiment"
    ],
    "diet": [
      "pescatarian",
      "no-pork",
      "no-beef",
      "dairy-free",
      "halal"
    ],
    "allergens": [
      "fish",
      "sesame",
      "soy",
      "wheat"
    ],
    "main_protein": "none",
    "method": [
      "assemble"
    ],
    "difficulty": "beginner",
    "occasion": [
      "weeknight"
    ],
    "season": [
      "any"
    ],
    "kid_friendly": true,
    "budget": "budget"
  },
  "evidence": {
    "diet": {
      "pescatarian": [
        "no restricted ingredient"
      ],
      "no-pork": [
        "no restricted ingredient"
      ],
      "no-beef": [
        "no restricted ingredient"
      ],
      "dairy-free": [
        "no restricted ingredient"
      ],
      "halal": [
        "no restricted ingredient"
      ]
    },
    "allergens": {
      "fish": [
        "dashi"
      ],
      "sesame": [
        "sesame paste"
      ],
      "soy": [
        "soy sauce"
      ],
      "wheat": [
        "soy sauce"
      ]
    }
  },
  "notes": "Dashi is fish stock, so vegetarian, vegan and no-seafood are not tagged. main_protein is none because dashi is a minor flavoring."
}
```

Dashi is fish stock, so `fish` is an allergen, and the recipe cannot be vegetarian, vegan or no-seafood (but it is pescatarian). Soy sauce gives soy **and** wheat, so there is no gluten-free.

### Example 2: when to *not* claim a diet

**Chocolate Spider Layer Cake Recipe** (recipe_id 15313), 115 min, source difficulty advanced

Ingredients: 2 cups heavy cream; 13 oz dark chocolate (chopped); 1¾ cups all-purpose flour; ¾ cup unsweetened cocoa powder; 1½ tsp baking powder; 1½ tsp baking soda; 1 tsp salt; 2 cup granulated sugar; 2 large eggs; 1 cup milk; ½ cup neutral oil (vegetable oil); 2 tsp pure vanilla extract; 1 cup boiling water; 16 chocolate pocky sticks; 6 large white marshmallows; Red and black fondant (for eyes); Chocolate sprinkles (for spider hair)

23 steps; first: Heat the cream to a boil.

Output:

```json
{
  "recipe_id": 15313,
  "tags": {
    "cuisine": [
      "american"
    ],
    "course": [
      "dessert"
    ],
    "diet": [
      "no-seafood"
    ],
    "allergens": [
      "dairy",
      "eggs",
      "wheat"
    ],
    "main_protein": "none",
    "method": [
      "bake",
      "assemble"
    ],
    "difficulty": "advanced",
    "occasion": [
      "halloween",
      "party"
    ],
    "season": [
      "fall"
    ],
    "kid_friendly": true,
    "budget": "moderate"
  },
  "evidence": {
    "diet": {
      "no-seafood": [
        "no restricted ingredient"
      ]
    },
    "allergens": {
      "dairy": [
        "heavy cream",
        "milk"
      ],
      "eggs": [
        "large eggs"
      ],
      "wheat": [
        "all purpose flour"
      ]
    }
  },
  "notes": "Marshmallows normally contain gelatin, so vegetarian, pescatarian, halal, no-pork and no-beef are deliberately not claimed."
}
```

Marshmallows normally contain gelatin, so only the claim that is certainly true (no seafood) is made. The note explains the omissions for the reviewer.

## Common mistakes / FAQ

- **"Which cuisine for a generic recipe?"** `american` for typical US home cooking, `other` if nothing fits. Use two cuisines only for real fusion.
- **"Is honey vegan?"** No. Do not tag vegan with honey, dairy or eggs.
- **"Peanut butter / almond milk / coconut milk."** Peanut butter is `peanuts`. Plant milks are not `dairy`. Coconut is not a tree-nut allergen in this vocabulary (there is no tree-nut id).
- **"keto and low-carb."** low-carb needs a recipe that is clearly low in carbohydrates (use `nutrition_per_serving.carbs_g`, roughly ≤ 20 g); keto is stricter (≤ 10 g net). Leave both out if unsure.
- **"Evidence quote not found."** Copy a few words from the ingredient line exactly; do not paraphrase. Quote only from the input lines, not from the title or steps.
- **"No season applies."** Use `["any"]`.

## Check and submit

```bash
node scripts/validate.mjs tagging data/jobs/tagging/output/batch-NNN.json   # exit code 0 = OK
```

Then open a pull request that adds only that file, titled `tagging: batch-NNN`, with `Closes #<issue number>` in the body. CI runs the same validator. Warnings do not fail CI, but read them: they often point at real mistakes. See [CONTRIBUTING.md](../CONTRIBUTING.md).
