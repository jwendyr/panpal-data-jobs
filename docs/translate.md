# Job: translate (to English)

Translate recipes that are not in English into natural American English, **keeping the original untouched**.

| | |
|---|---|
| Input | `data/jobs/translate/input/batch-NNN.json` |
| Output | `data/jobs/translate/output/batch-NNN.json` |
| Schemas | [output](../schemas/translate.output.schema.json), [input](../schemas/translate.input.schema.json) |
| Validate | `node scripts/validate.mjs translate data/jobs/translate/output/batch-NNN.json` |
| Issue labels | `job/translate`, `status/ready`, `agent-ready` |
| Batch size | 250 recipes (79 batches, 19,726 recipes) |
New here? Read the [README quickstart](../README.md#60-second-quickstart) first. If `validate.mjs` prints OK you followed this spec.

## Goal

About 19.7k recipes exist only in Indonesian (15.3k written in Indonesian, 4.4k that were English recipes machine-translated into Indonesian). PanPal's English site cannot show them. You produce English text; the owner imports it into **separate English fields** next to the original, so nothing is overwritten. That is why the output has the English fields beside `recipe_id` and never contains the original text.

## Input

```json
{ "recipe_id": 46102, "slug": "…", "title": "Ayam Goreng Telur (ala masakan padang)", "source_name": "…", "source_url": "https://…" ,
  "origin": "indonesian",                         // or "english-origin-machine-translated-to-indonesian"
  "title_original": "…", "description_original": "…", "description_en_existing": null,
  "ingredients": [ {"amount":"1/2","unit":"kg","name":"ayam"} ], "steps": ["…"] }
```

- `origin: "indonesian"`: originally Indonesian (often a home cook's post). `title`, `title_original` are the same.
- `origin: "english-origin-machine-translated-to-indonesian"`: the recipe was English first. `title` and sometimes `description_en_existing` and some ingredient lines still hold the English original. **Reuse them** when they exist, and translate the rest back.

## Output

```json
{ "job": "translate", "batch": "batch-001",
  "recipes": [ { "recipe_id": 46102,
    "title_en": "Padang-Style Fried Egg Chicken (Ayam Goreng Telur)",
    "description_en": "…",
    "ingredients_en": [ { "amount": "1/2", "unit": "kg", "name": "chicken" } ],
    "steps_en": [ "…" ],
    "notes": "optional" } ] }
```

## Rules

1. **Same structure, same count.** `ingredients_en` has exactly one entry per input ingredient line and `steps_en` exactly one string per input step, in order. Never merge or split.
2. **Natural, simple American English** that a home cook would write: "stir until combined", not word-for-word Indonesian. Keep the author's voice and any emoji.
3. **Units** become English: gram → g, sdm → tbsp, sdt → tsp, siung → cloves, butir/biji → "" (count) or piece, lembar → sheets/leaves, ruas → "thumb-size pieces" (say so in the name). Keep the amount string as is (`"1/2"`). Metric stays metric; do not convert measurements.
4. **Ingredient names** are English, lower case: "ayam" → chicken, "bawang merah" → shallots, "bawang putih" → garlic, "kecap manis" → sweet soy sauce, "santan" → coconut milk, "cabe rawit" → bird's eye chilies. Where no English word exists keep the Indonesian word with a gloss: "terasi" → "shrimp paste (terasi)", "daun salam" → "Indonesian bay leaves (daun salam)".
5. **Dish names:** keep the Indonesian dish name and add an English gloss when helpful: "Sayur Asem (Sour Vegetable Soup)". For generic titles translate fully ("Kue Coklat Tanpa Oven" → "No-Oven Chocolate Cake").
6. **Existing English wins:** if `description_en_existing` is a real English description (not Indonesian text copied into the field) copy it; same for English ingredient lines. Strip price annotations such as `($0.89)` from ingredient names.
7. **No invention.** Do not add steps, quantities or ingredients. If the source is incomplete, translate what is there.
8. **Decode HTML entities** (&amp; &#8217;) to normal characters. Entities left in the output are an error.
9. `notes` is for translator decisions that a reviewer should see (ambiguous words, broken source text).
10. Foreign words you could not translate stay as they are; the validator warns about leftover Indonesian function words (dan, yang, untuk, dengan, hingga, lalu …) so check those.

## Worked examples

### Example 1: Indonesian text, no English at all

**title:** Kue Coklat Tanpa Oven dengan Bahan Sederhana / **origin:** english-origin-machine-translated-to-indonesian

- title_original: Kue Coklat Tanpa Oven dengan Bahan Sederhana
- description_original: Resep kue coklat yang mudah dibuat tanpa oven, dengan bahan yang sederhana dan mudah di dapat.
- description_en_existing: Resep kue coklat yang mudah dibuat tanpa oven, dengan bahan yang sederhana dan mudah di dapat.
- ingredients: 200 gram tepung protein rendah | 100 gram gula pasir | 30 gram cokelat bubuk | 1 sdt baking powder | 100 ml susu cair | 50 ml minyak sayur | 1 butir telur | 0.5 sdt garam
- steps: 4 (Campur tepung, gula, cokelat bubuk, dan baking powder di mangkok.)

Output:

```json
{
  "recipe_id": 27751,
  "title_en": "No-Oven Chocolate Cake with Simple Ingredients",
  "description_en": "An easy chocolate cake recipe made without an oven, using simple ingredients that are easy to find.",
  "ingredients_en": [
    {
      "amount": "200",
      "unit": "g",
      "name": "cake flour (low-protein flour)"
    },
    {
      "amount": "100",
      "unit": "g",
      "name": "granulated sugar"
    },
    {
      "amount": "30",
      "unit": "g",
      "name": "cocoa powder"
    },
    {
      "amount": "1",
      "unit": "tsp",
      "name": "baking powder"
    },
    {
      "amount": "100",
      "unit": "ml",
      "name": "milk"
    },
    {
      "amount": "50",
      "unit": "ml",
      "name": "vegetable oil"
    },
    {
      "amount": "1",
      "unit": "",
      "name": "egg"
    },
    {
      "amount": "0.5",
      "unit": "tsp",
      "name": "salt"
    }
  ],
  "steps_en": [
    "Mix the flour, sugar, cocoa powder, and baking powder in a bowl.",
    "Add the milk, oil, and egg, and stir until evenly combined.",
    "Pour the batter into a microwave-safe container.",
    "Microwave for 2-3 minutes, or until cooked through."
  ],
  "notes": "Origin is English machine-translated to Indonesian and no English original is stored; translated back to natural English."
}
```

### Example 2: English origin, English still available

**title:** Parsley Pesto Pasta with Peas / **origin:** english-origin-machine-translated-to-indonesian

- title_original: Pasta Pesto Peterseli dengan Kacang Polong
- description_original: Pasta Pesto Peterseli dengan Kacang Polong memiliki rasa super cerah dan segar yang cocok untuk musim semi dan musim panas. Sajikan sebagai hidangan u…
- description_en_existing: Parsley pesto pasta with peas offers a bright and refreshing flavor, perfect for spring and summer. It can be served as a main course or alongside roa…
- ingredients: 1 bunch flat leaf Italian Parsley (about 2-3 cups, loosely packed) ($0.89) | 1 fresh lemon ($0.43) | 1/2 cup grated or shredded Parmesan ($0.88) | 2 cloves garlic ($0.16) | garam dan merica ($0,05) | 1/4 cup olive oil ($0.52) | 1 lb . Semacam spageti* ($1,99) | 1 cup frozen peas ($0.38)
- steps: 5 (Bilas peterseli dengan baik untuk menghilangkan kotoran atau kotoran, …)

Output:

```json
{
  "recipe_id": 77,
  "title_en": "Parsley Pesto Pasta with Peas",
  "description_en": "Parsley pesto pasta with peas offers a bright and refreshing flavor, perfect for spring and summer. It can be served as a main course or alongside roasted dishes.",
  "ingredients_en": [
    {
      "amount": "1",
      "unit": "bunch",
      "name": "flat leaf Italian parsley (about 2-3 cups, loosely packed)"
    },
    {
      "amount": "1",
      "unit": "",
      "name": "fresh lemon"
    },
    {
      "amount": "1/2",
      "unit": "cup",
      "name": "grated or shredded Parmesan"
    },
    {
      "amount": "2",
      "unit": "cloves",
      "name": "garlic"
    },
    {
      "amount": "",
      "unit": "",
      "name": "salt and pepper"
    },
    {
      "amount": "1/4",
      "unit": "cup",
      "name": "olive oil"
    },
    {
      "amount": "1",
      "unit": "lb",
      "name": "pasta, any short or long shape"
    },
    {
      "amount": "1",
      "unit": "cup",
      "name": "frozen peas"
    }
  ],
  "steps_en": [
    "Rinse the parsley well to remove any dirt, then pat it dry with a clean, lint-free towel. Trim the ends of the stems and put the rest, leaves and stems, in the bowl of a food processor.",
    "Zest and juice the lemon. Add half of the zest and about 2 tablespoons of juice to the food processor, along with the Parmesan, the peeled garlic cloves, and a little fresh pepper (about 15 turns of the pepper mill).",
    "Pulse until everything is finely chopped and combined. With the processor running, drizzle in the olive oil in a thin stream as the mixture comes together. Once the oil is mixed in, add salt to taste. I added about 1/4 tsp.",
    "Bring a pot of water to a boil for the pasta. Once boiling, add the pasta and cook until al dente. At the end of the cooking time, add the frozen peas and stir to combine. Leave the peas in the hot water with the pasta for about a minute, then drain the pasta and peas in a colander.",
    "Let the pasta cool until it no longer gives off much steam. Transfer the drained pasta to a bowl and add the parsley pesto. Toss to combine and serve warm. Sprinkle a pinch of the remaining lemon zest over each serving."
  ],
  "notes": "Title and description already existed in English (english-origin recipe), copied unchanged. Price annotations like ($0.89) removed from ingredient names; ingredient 7 ('Semacam spageti') translated as 'pasta, any short or long shape'."
}
```

Why: title and description are English already, so they are copied. Ingredient lines that were still English are copied without prices; "garam dan merica" → "salt and pepper"; the odd line ". Semacam spageti*" ("a kind of spaghetti") becomes "pasta, any short or long shape" with a note. The steps are only in Indonesian, so they are translated back into natural English.

## Common mistakes / FAQ

- **"description is empty in the source."** Then `description_en` may be an empty string. If the source has any description the validator refuses an empty translation.
- **"The Indonesian is slang ('ndak', 'dr', 'tp', 'bks')."** Translate the meaning: bks = package (bungkus), secukupnya = to taste / as needed, ungkep = simmer in spices.
- **"Should amounts change (e.g. 'sdm' = tbsp)?"** No, only the unit word. 1 sdm = 1 tbsp in this data.
- **"Where does the original go?"** Nowhere. The output has no original text; PanPal already has it.
- **"A recipe is not food (spam) or unreadable."** Translate faithfully anyway and describe the problem in `notes`. The owner decides.
- **"May I translate in several chunks and merge?"** Yes, but only one final `batch-NNN.json` is accepted per batch.

## Check and submit

```bash
node scripts/validate.mjs translate data/jobs/translate/output/batch-NNN.json   # exit code 0 = OK
```

Then open a pull request that adds only that file, titled `translate: batch-NNN`, with `Closes #<issue number>` in the body. CI runs the same validator. Warnings do not fail CI, but read them: they often point at real mistakes. See [CONTRIBUTING.md](../CONTRIBUTING.md).
