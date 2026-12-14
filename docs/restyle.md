# Job: restyle (recreate existing photos in 9:16)

Recreate a recipe's **existing photo** as a more appetizing, higher-standard 9:16 image, using the current photo as the reference.

| | |
|---|---|
| Input | `data/jobs/restyle/input/batch-NNN.json` |
| Output | `data/jobs/restyle/output/batch-NNN/` (images plus `manifest.json`) |
| Schemas | [output](../schemas/restyle.output.schema.json), [input](../schemas/restyle.input.schema.json) |
| Validate | `node scripts/validate.mjs restyle data/jobs/restyle/output/batch-NNN` |
| Issue labels | `job/restyle`, `status/ready`, `agent-ready` |
| Batch size | 50 recipes (866 batches, 43,280 recipes), most popular first |
| Reference | [`tools.json`](../data/reference/tools.json) serve items |
New here? Read the [README quickstart](../README.md#60-second-quickstart) first. If `validate.mjs` prints OK you followed this spec.

## Goal

Many current photos are small, dark, square or cropped badly (some are 225×225). The app now uses a 9:16 layout, with chips on top and the title at the bottom. You produce an image-to-image recreation that keeps the **same dish** but with better plating, light and framing. The owner compares before/after side by side before replacing anything; the original photo stays stored.

## Input

```json
{ "recipe_id": 20762, "slug": "…", "title": "Healthy Whole Wheat Oatmeal Pancakes", "source_name": "Sally's Baking Addiction",
  "source_url": "https://…", "view_count": 1241,
  "reference_url": "https://…/Whole-Wheat-Pancakes-4-225x225.jpg",
  "key_ingredients": ["whole wheat flour", "salt", "baking powder", "large egg", "milk", "greek yogurt"] }
```

`reference_url` is the current photo. Download it and use it as the reference (image-to-image) in your tool. `key_ingredients` is a best-effort list from the recipe: use it to check that the new image still shows the right things. It can contain glitches.

## Output

Folder `data/jobs/restyle/output/batch-NNN/` containing `<recipe_id>.webp` (exactly **1080×1920**, WebP, at most **500 KB**, not animated) and `manifest.json`:

```json
{ "job": "restyle", "batch": "batch-001",
  "images": [ { "recipe_id": 20762, "file": "20762.webp", "model": "GPT Image 2.6 (Higgsfield gpt_image_2_6)",
                "prompt": "Whole wheat oatmeal pancakes stacked on a ceramic dinner plate …", "ai_generated": true,
                "serve_ware": "dinner-plate",
                "reference_url": "https://…/Whole-Wheat-Pancakes-4-225x225.jpg" } ],
  "skipped": [ { "recipe_id": 1, "reason": "reference image is not a food photo" } ],
  "notes": "" }
```

`reference_url` must **equal** the input value exactly; the reviewer uses it to show the before image.

## Rules

1. Same dish, same key ingredients and garnish as the reference. You may improve plating, props, angle and light; you may **not** change the recipe (no berries on pancakes that have none in the reference or recipe, no different cake).
2. 9:16, 1080×1920, ≤ 500 KB, WebP. Same crop/resize recipe as in the [photos job](photos.md#generating-the-images).
3. Use the reference as an image input to the model (image-to-image / "image reference"), not just as inspiration in text.
4. Natural light, shallow depth of field, fitting serve piece (`serve_ware` from `tools.json`). Compose as styled food photography: dish in the middle third, the recipe's own fresh raw ingredients and tasteful props filling the top and bottom thirds (see the style guide).
5. No text, watermark, logo, people or hands. If the reference has a watermark or text, **do not copy it**.
6. Disclose `model` and the exact `prompt`. Mark every entry `ai_generated: true`.
7. Every recipe of the batch is an image or a `skipped` entry with a reason (dead reference link, not a food photo, recipe unrecognizable).
8. One batch per pull request; do not edit inputs.

**Style guide (applies to every image)**

- Photorealistic editorial food photography, **9:16 portrait, 1080×1920 px**.
- Natural window light from the side, soft shadows, shallow depth of field, real texture. No studio flash look, no cartoon, no 3D-render look.
- The same dish **as in the reference**, now **as served**, in a fitting serving piece from [`tools.json`](../data/reference/tools.json) (`type: "serve"`): soup-bowl for soup, cake-stand for a layer cake, dessert-plate for cookies, and so on. Record the slug in `serve_ware`.
- **No text, captions, watermark or logo. No people, faces or hands. No brand names or packaging.**
- **Composition (styled food photography):** the dish sits in the **middle third** of the frame. The **top third and the bottom third are filled** with that recipe's own fresh raw ingredients, scattered naturally: herbs, chilies, lime, garlic, spices, vegetables and so on, taken from the recipe's ingredient list (and, for restyle, visible in or consistent with the reference). Add tasteful props such as linen, a wooden board, utensils and small bowls of sauces or spices.
- **No empty background bands** at the top or bottom of the frame. The frame is filled edge to edge, and the dish stays clearly recognizable.
- The app puts chips at the top and the title at the bottom of the image, so keep those areas free of text. They are still decorated with ingredients and props, not left empty.
- No extra food that is not in the recipe (or, for restyle, not in the recipe or the reference).

## Worked examples

The before/after contact sheet is `examples/restyle/before-after.jpg`. Real before/after pairs are in [`examples/restyle/batch-001.sample/`](../examples/restyle/batch-001.sample/) (`before/<id>.jpg` is the reference, `<id>.webp` the result; the manifest passes the validator).

| | Before (reference) | After |
|---|---|---|
| Whole Wheat Oatmeal Pancakes (20762), the reference is only 225×225 | <img src="../examples/restyle/batch-001.sample/before/20762.jpg" width="160"> | <img src="../examples/restyle/batch-001.sample/20762.webp" width="200"> |
| Gazpacho (10664) | <img src="../examples/restyle/batch-001.sample/before/10664.jpg" width="160"> | <img src="../examples/restyle/batch-001.sample/10664.webp" width="200"> |
| Chocolate Spider Layer Cake (15313) | <img src="../examples/restyle/batch-001.sample/before/15313.jpg" width="160"> | <img src="../examples/restyle/batch-001.sample/15313.webp" width="200"> |

Prompt pattern used (reference attached as the image reference):

```
<Dish, with its visible key ingredients and garnish, plated on <serve piece>, in the center of the frame, as in the reference>.
Surrounding raw ingredients from the recipe, scattered naturally on linen and a wooden board: <list them>, filling the top and
bottom thirds of the frame with props.
Recreate the dish in the reference photo as a more appetizing, higher-standard styled food photograph in 9:16 vertical portrait.
Keep the same dish, the same key ingredients and garnish as the reference, so the dish is clearly recognizable; upgrade the plating
and styling, with natural window light and shallow depth of field.
Composition: the dish sits in the middle third of the frame. The top third and the bottom third are filled with the recipe's own
fresh raw ingredients scattered naturally, plus tasteful props such as linen, a wooden board, utensils and small bowls.
No empty background bands at the top or bottom of the frame. No text, no watermark, no logos, no people, no hands.
```

## Common mistakes / FAQ

- **"The reference is tiny or blurry."** Fine, that is why we restyle. Describe the dish from the title and `key_ingredients` too, and keep what you can clearly see.
- **"The model adds extras (berries, syrup, a spider)."** Acceptable only if they belong to the recipe or the reference. Otherwise regenerate or edit the prompt.
- **"The reference link is dead (404)."** Skip with the reason `reference unavailable`; the owner will move such recipes to the photos job.
- **"The reference shows people or hands."** Make the new image without them.
- **"The reference contains text or a logo."** Never reproduce it.
- **"Higgsfield or another service?"** Any model that accepts an image reference works. With Higgsfield you first import the reference URL as media, then pass the returned media id as an image reference.
- **"Does the validator check that it looks like the original?"** No, a human reviews side by side. The validator checks format, size, dimensions, manifest and coverage.

## Check and submit

```bash
node scripts/validate.mjs restyle data/jobs/restyle/output/batch-NNN   # exit code 0 = OK
```

Then open a pull request that adds only that folder, titled `restyle: batch-NNN`, with `Closes #<issue number>` in the body. CI runs the same validator. Warnings do not fail CI, but read them: they often point at real mistakes. See [CONTRIBUTING.md](../CONTRIBUTING.md).
