# Job: photos (generate missing hero images)

Create one photorealistic AI hero image for each recipe that has **no photo**.

| | |
|---|---|
| Input | `data/jobs/photos/input/batch-NNN.json` |
| Output | `data/jobs/photos/output/batch-NNN/` (images plus `manifest.json`) |
| Schemas | [output](../schemas/photos.output.schema.json), [input](../schemas/photos.input.schema.json) |
| Validate | `node scripts/validate.mjs photos data/jobs/photos/output/batch-NNN` |
| Issue labels | `job/photos`, `status/ready`, `agent-ready` |
| Batch size | 50 recipes (59 batches, 2,909 recipes) |
| Reference | [`tools.json`](../data/reference/tools.json) serve items |
New here? Read the [README quickstart](../README.md#60-second-quickstart) first. If `validate.mjs` prints OK you followed this spec.

## Goal

PanPal hides recipes without a photo. Today that is **2,909 recipes: 1,419 in English and 1,490 in Indonesian**. A good hero image makes a recipe visible again. Because the images are AI-generated they are always labelled "AI image" in the app, and the owner reviews every batch before importing it.

## Input

```json
{ "recipe_id": 18201, "slug": "…", "title": "Thai Red Curry Soup", "title_original": "…", "language": "english",
  "source_name": "…", "source_url": "https://…", "view_count": 12, "description": "…",
  "ingredients": [{"amount":"8","unit":"oz","name":"rice noodles"}], "steps": ["…"] }
```

Read the **ingredients and steps**: the image must match what is actually in the recipe (noodles in a coconut-red-curry broth with onion, ginger and cilantro), not just the title.

## Output

Create the folder `data/jobs/photos/output/batch-NNN/` with:

- `<recipe_id>.webp` for each recipe: exactly **1080×1920**, WebP, at most **400 KB**, not animated.
- `manifest.json`:

```json
{ "job": "photos", "batch": "batch-001",
  "images": [ { "recipe_id": 18201, "file": "18201.webp", "model": "GPT Image 2.6 (Higgsfield gpt_image_2_6)",
                "prompt": "Thai red curry noodle soup served in a deep white ceramic soup bowl: …",
                "ai_generated": true, "serve_ware": "soup-bowl" } ],
  "skipped": [ { "recipe_id": 123, "reason": "ingredients and steps are empty, nothing to depict" } ],
  "notes": "free text" }
```

| Field | Meaning |
|---|---|
| `model` | The AI model **and where you ran it**. Required: the app discloses it. |
| `prompt` | The exact prompt you used (at least 30 characters). Reviewers use it to judge and to regenerate. |
| `ai_generated` | Always `true` |
| `serve_ware` | A `serve` slug from `tools.json` |
| `skipped` | Recipes you chose not to illustrate, with a reason. Every recipe of the batch must be in `images` or `skipped`. |

## Rules

1. Every recipe of the batch is either an image or a skip with a reason (junk, no ingredients, not food).
2. File name is exactly `<recipe_id>.webp`; no other files in the folder except `manifest.json`.
3. Dimensions **exactly 1080×1920** and size ≤ **400 KB**. Crop and resize your model's output (convert snippet below).
4. Never use a real photo from the web or from the source site, and never trace one. Everything is generated.
5. Follow the style guide below. In the prompt, name the dish, the serving piece, the key visible ingredients and garnish, list the raw ingredients that surround it, and add the composition and style lines.
6. No text/watermark/logo/people/hands in the image. The validator warns when the prompt mentions text, watermark or logo without a "no".
7. Depict the dish faithfully: a cake with frosting only if the recipe has frosting, a curry with the vegetables it lists.
8. Do not edit `input/`. One batch per pull request.

**Style guide (applies to every image)**

- Photorealistic editorial food photography, **9:16 portrait, 1080×1920 px**.
- Natural window light from the side, soft shadows, shallow depth of field, real texture. No studio flash look, no cartoon, no 3D-render look.
- The dish **as served**, in a fitting serving piece from [`tools.json`](../data/reference/tools.json) (`type: "serve"`): soup-bowl for soup, cake-stand for a layer cake, dessert-plate for cookies, and so on. Record the slug in `serve_ware`.
- **No text, captions, watermark or logo. No people, faces or hands. No brand names or packaging.**
- **Composition (styled food photography):** the dish sits in the **middle third** of the frame. The **top third and the bottom third are filled** with that recipe's own fresh raw ingredients, scattered naturally: herbs, chilies, lime, garlic, spices, vegetables and so on, taken from the recipe's ingredient list (and, for restyle, visible in or consistent with the reference). Add tasteful props such as linen, a wooden board, utensils and small bowls of sauces or spices.
- **No empty background bands** at the top or bottom of the frame. The frame is filled edge to edge, and the dish stays clearly recognizable.
- The app puts chips at the top and the title at the bottom of the image, so keep those areas free of text. They are still decorated with ingredients and props, not left empty.
- No extra food that is not in the recipe (or, for restyle, not in the recipe or the reference).

## Generating the images

Any model that gives photorealistic food is fine (state which). The samples used **GPT Image 2.6 through Higgsfield** at `resolution: 2k`, `aspect_ratio: 9:16`, `quality: medium`, about 1.75 credits each. That gives 1520×2688, which is converted like this:

```python
# Any tool is fine as long as the result is exactly 1080x1920 WebP under the size limit.
from PIL import Image
import os
def to_webp(src, dst, max_kb):
    im = Image.open(src).convert("RGB")
    w, h = im.size
    cw = round(h * 1080 / 1920)                  # crop to 9:16 first (trims a few pixels if the model made 1520x2688)
    x = (w - cw) // 2
    im = im.crop((x, 0, x + cw, h)).resize((1080, 1920), Image.LANCZOS)
    for q in range(90, 40, -4):                   # lower quality until it fits
        im.save(dst, "WEBP", quality=q, method=6)
        if os.path.getsize(dst) <= max_kb * 1000 - 10000: break
```

Prompt template:

```
<Dish> served in a <serve piece> in the center: <what it looks like, key ingredients, garnish>.
Composition: the dish sits in the middle third of the frame. The top third and the bottom third are filled with the recipe's own
fresh raw ingredients scattered naturally (<list them from the ingredient list: herbs, chilies, lime, garlic, spices, ...>),
plus tasteful props such as linen, a wooden board, utensils and small bowls.
Photorealistic high-end styled food photography, 9:16 vertical portrait, natural window light from the side, shallow depth of field,
appetizing. Props continue to the frame edges. No empty background bands at the top or bottom.
No text, no watermark, no logos, no people, no hands.
```

## Worked examples

Three real samples are in [`examples/photos/batch-001.sample/`](../examples/photos/batch-001.sample/) (manifest included; it passes the validator).

| Thai Red Curry Soup (18201) | Peanut Butter Cookies (30546) | Cabbage Egg Drop Soup (15043) |
|---|---|---|
| <img src="../examples/photos/batch-001.sample/18201.webp" width="220"> | <img src="../examples/photos/batch-001.sample/30546.webp" width="220"> | <img src="../examples/photos/batch-001.sample/15043.webp" width="220"> |

Manifest entry for the first one:

```json
{ "recipe_id": 18201, "file": "18201.webp", "model": "GPT Image 2.6 (Higgsfield gpt_image_2_6)",
  "prompt": "Thai red curry noodle soup in a deep white ceramic soup bowl in the center: ... Composition: the dish sits in the middle third of the frame. The top third and the bottom third are filled with the recipe's own fresh raw ingredients scattered naturally ... no empty background bands at the top or bottom. No text, no watermark, no logos, no people, no hands.",
  "ai_generated": true, "serve_ware": "soup-bowl" }
```

## Common mistakes / FAQ

- **"The model returned 1520×2688 (or 1024×1792)."** Crop to exactly 9:16 and resize to 1080×1920 with the snippet above. Do not stretch.
- **"The file is over 400 KB."** Lower the WebP quality (the snippet does this) or simplify a very busy image. Do not shrink the dimensions.
- **"The title is Indonesian."** Use `title_original` and the ingredient list to understand the dish, and describe it in English in the prompt. Keep Indonesian serving traditions in mind: nasi dishes on a plate or in a rice bowl; sambal in a ramekin.
- **"The recipe is a bundle ('5 Easy Pork Marinade Recipes')."** Depict the common result (a plated, marinated pork dish) or skip it with a reason; do not generate a collage.
- **"Hands or people appear."** Regenerate. Hands and faces are not allowed.
- **"Can I regenerate until it looks right?"** Yes. Only the final image and its final prompt go in the PR.
- **"Which model?"** Whatever you have, if it looks photoreal and you disclose it in `model`.
- **"Does the image replace the recipe's source photo?"** There is none (that is why it is in this job). Restyle covers recipes that do have one.

## Check and submit

```bash
node scripts/validate.mjs photos data/jobs/photos/output/batch-NNN   # exit code 0 = OK
```

Then open a pull request that adds only that folder, titled `photos: batch-NNN`, with `Closes #<issue number>` in the body. CI runs the same validator. Warnings do not fail CI, but read them: they often point at real mistakes. See [CONTRIBUTING.md](../CONTRIBUTING.md).
