# Job: tools (cook + serve)

Say which tools you use to **cook** a recipe and which **serving ware** the finished dish goes on.

| | |
|---|---|
| Input | `data/jobs/tools/input/batch-NNN.json` |
| Output | `data/jobs/tools/output/batch-NNN.json` |
| Schemas | [output](../schemas/tools.output.schema.json), [input](../schemas/tools.input.schema.json) |
| Validate | `node scripts/validate.mjs tools data/jobs/tools/output/batch-NNN.json` |
| Issue labels | `job/tools`, `status/ready`, `agent-ready` |
| Batch size | 250 recipes (95 batches) |
| Reference | [`data/reference/tools.json`](../data/reference/tools.json) (76 tools) |
New here? Read the [README quickstart](../README.md#60-second-quickstart) first. If `validate.mjs` prints OK you followed this spec.

## Goal

PanPal shows a "Tools" strip on each recipe and a plated-dish picture built from the serving ware. So every recipe needs the preparation tools it really uses (`role: "prep"`) and one or more serving pieces (`role: "serve"`). Everything uses **one vocabulary**, `data/reference/tools.json`:

- `type: "prep"` tools are for cooking (skillet, oven, whisk, …): 58 of them.
- `type: "serve"` tools are plates, bowls, glasses and so on (dinner-plate, soup-bowl, cake-stand, …): 18 of them.
- `can_serve: true` marks prep tools that may also appear at the table.
- `aliases` list other names found in recipe text (`frying pan` → `skillet`).

(The MCP server calls the prep role `cook`. In the data jobs it is always `prep`.)

## Input

```json
{ "job": "tools", "batch": "batch-001", "count": 250, "order": "view_count DESC, recipe_id ASC",
  "recipes": [ { "recipe_id": 20762, "slug": "…", "title": "…", "source_name": "…", "source_url": "https://…",
                 "servings": 7, "view_count": 123, "ingredients": [{"amount":"1","unit":"cup","name":"…"}],
                 "steps": ["step 0 text", "step 1 text"] } ] }
```

`recipes` has one JSON object per line, so `head`, `grep` and `sed` work. `source_name` and `source_url` credit the original page. Twenty pilot recipes that are already done are left out (see `data/reference/pilot-recipe-tools.json`).

## Output

```json
{ "job": "tools", "batch": "batch-001",
  "recipes": [ { "recipe_id": 20762,
                 "tools": [ { "slug": "skillet", "role": "prep", "required": true, "steps": [2] },
                            { "slug": "dinner-plate", "role": "serve", "required": true, "steps": [3] } ],
                 "notes": "optional free text" } ] }
```

| Field | Meaning |
|---|---|
| `slug` | A slug from `tools.json` (the schema lists them all) |
| `role` | `prep` or `serve` |
| `required` | `true` if the recipe cannot be made without it, `false` if there is a common substitute or it is only a convenience |
| `steps` | 0-based indexes into the input `steps` where the tool is used (at least one). For `serve`: the step that plates or serves, or the last step. |
| tool `notes` | Optional. Always use it with `generic-tool` to say what the tool is |
| recipe `notes` | Optional free text for odd cases |

## Rules

1. **One entry per recipe in the batch.** The validator fails if a recipe is missing, duplicated or unknown.
2. List only tools the **steps or ingredients actually call for** ("preheat the oven", "whisk", "9x13 casserole dish"). Do not add a knife to every recipe because things get chopped; list `chefs-knife` only when it matters, with `required: false` if it is just chopping.
3. Use the **closest** slug. Aliases count ("frying pan" → `skillet`, "casserole dish" → `baking-dish`). If nothing fits use `generic-tool` and describe it in the tool's `notes` (for example "6-cup ring mold"). Never invent slugs; the schema rejects them.
4. Every recipe gets **at least one serve entry**: the piece the finished dish is served in or on (soup → `soup-bowl`, cake → `cake-stand`, cookies → `dessert-plate`, a dip → `ramekin` or `serving-bowl`, default → `dinner-plate`). A missing one is only a warning, but the PanPal image builder then falls back to a plain plate.
5. Do not list the same `role` + `slug` twice; merge the step numbers.
6. Keep it focused: more than 14 tools in one recipe triggers a warning.
7. Do not edit the input file or rename fields.

## Worked examples

### Example 1: a simple stovetop recipe

**Healthy Whole Wheat Oatmeal Pancakes** (recipe_id 20762)

Ingredients: 1 cup (123g) whole wheat flour or white whole-wheat flour (spooned &amp; leveled); 1/2 cup (43g) old-fashioned whole rolled oats or quick oats (not instant); 1/4 teaspoon salt; 2 teaspoons baking powder; 1 teaspoon ground cinnamon; 1 large egg or 2 egg whites; …

Steps (0-based):
- 0: In a large bowl, preferably with a pour spout, toss the flour, oats, salt, baking powder, …
- 1: In another large bowl, whisk the egg and milk together. Whisk in the brown sugar and yogur…
- 2: Heat a griddle or large skillet over medium heat. Coat generously with butter or nonstick …
- 3: Keep pancakes warm in a preheated 200°F (93°C) oven until all pancakes are cooked. Serve p…
- 4: Cover and store leftover pancakes in the refrigerator for up to 5 days.

Output:

```json
{
  "recipe_id": 20762,
  "tools": [
    {
      "slug": "mixing-bowl",
      "role": "prep",
      "required": true,
      "steps": [
        0,
        1
      ]
    },
    {
      "slug": "whisk",
      "role": "prep",
      "required": true,
      "steps": [
        1
      ]
    },
    {
      "slug": "skillet",
      "role": "prep",
      "required": true,
      "steps": [
        2
      ]
    },
    {
      "slug": "oven",
      "role": "prep",
      "required": false,
      "steps": [
        3
      ]
    },
    {
      "slug": "dinner-plate",
      "role": "serve",
      "required": true,
      "steps": [
        3
      ]
    }
  ],
  "notes": "Oven only keeps pancakes warm, so it is optional."
}
```

Why: bowls and whisk appear in steps 0–1, the griddle or skillet in step 2. The oven only keeps the pancakes warm (step 3), so `required` is `false`. Pancakes are served on a `dinner-plate`.

### Example 2: baking with an odd pan

**Chocolate Spider Layer Cake Recipe** (recipe_id 15313)

Ingredients: 2 cups heavy cream; 13 oz dark chocolate (chopped); 1¾ cups all-purpose flour; ¾ cup unsweetened cocoa powder; 1½ tsp baking powder; 1½ tsp baking soda; …

Steps (0-based):
- 0: Heat the cream to a boil.
- 1: Pour over the chocolate in three parts, stirring each time until smooth.
- 2: Reserve ¼ cup of ganache for shaping the spider body later.
- 3: Cover the remaining ganache with plastic wrap (touching the surface) and refrigerate for a…
- 4: Once chilled, whip using a stand mixer until light, fluffy, and firm.
- 5: Preheat to 350°F (180°C) standard or 320°F (160°C) fan/convection. Lightly grease and line…
- 6: In a large bowl, whisk together flour, cocoa powder, baking powder, baking soda, salt, and…
- 7: Add the eggs, milk, oil, and vanilla, whisking until the batter is smooth and lump-free.
- 8: Slowly pour in the boiling water, whisking until the batter is silky and slightly thin — t…
- 9: Divide batter evenly between pans and bake for 30–35 minutes, or until a toothpick inserte…
- 10: Let cakes cool in the pans for 10 minutes, then remove and transfer to a wire rack to cool…
- 11: Optional: pour ¼ cup of batter into a small greased mold for the spider body; bake for 40 …
- 12: Once baked, run a knife around the edges and let the cake cool completely before removing …
- 13: Slice: the large cake horizontally into 2 layers and trim the top if domed.
- 14: Spread whipped ganache between the layers and over the entire cake. Chill to set the ganac…
- 15: Microwave marshmallows for 30 seconds until stretchy.
- 16: Pull strands apart with your fingers or two spoons and wrap them around the cake to form a…
- 17: Crumble the small baked cake and mix with the reserved ganache.
- 18: Shape into a body and head, then roll in chocolate sprinkles.
- 19: Freeze briefly (10-15 minutes), then place on top of the cake.
- 20: Insert 8 Pocky sticks for legs in an upside down V shape (4 per side).
- 21: Add red and black fondant eyes.
- 22: Keep refrigerated until ready to serve

Output:

```json
{
  "recipe_id": 15313,
  "tools": [
    {
      "slug": "saucepan",
      "role": "prep",
      "required": true,
      "steps": [
        0
      ]
    },
    {
      "slug": "stand-mixer",
      "role": "prep",
      "required": true,
      "steps": [
        4
      ]
    },
    {
      "slug": "oven",
      "role": "prep",
      "required": true,
      "steps": [
        5,
        9
      ]
    },
    {
      "slug": "mixing-bowl",
      "role": "prep",
      "required": true,
      "steps": [
        6,
        7,
        8
      ]
    },
    {
      "slug": "whisk",
      "role": "prep",
      "required": true,
      "steps": [
        6,
        7,
        8
      ]
    },
    {
      "slug": "generic-tool",
      "role": "prep",
      "required": true,
      "steps": [
        5,
        9
      ],
      "notes": "two 7-inch (18 cm) round cake pans"
    },
    {
      "slug": "cooling-rack",
      "role": "prep",
      "required": true,
      "steps": [
        10
      ]
    },
    {
      "slug": "chefs-knife",
      "role": "prep",
      "required": false,
      "steps": [
        13
      ]
    },
    {
      "slug": "microwave",
      "role": "prep",
      "required": true,
      "steps": [
        15
      ]
    },
    {
      "slug": "cake-stand",
      "role": "serve",
      "required": true,
      "steps": [
        22
      ]
    }
  ]
}
```

Why: there is no cake-pan slug, so the pans are `generic-tool` with a note. The knife is only used to slice the layers, so it is optional. The cake is finished at step 22, where `cake-stand` points.

## Common mistakes / FAQ

- **"The recipe says 'pot'. Which one?"** `saucepan` for a small or medium pot, `stockpot` for a large one (soup, pasta), `dutch-oven` when it says so.
- **"Do I list the stove?"** No. A stove is assumed. The oven and microwave are listed because they are appliances you choose.
- **"The steps are one paragraph."** Use step `0` for everything.
- **"A drink recipe."** Serve in `tumbler`, `mug` or `wine-glass`; prep tools such as `blender` as usual.
- **"0- or 1-based steps?"** 0-based. The validator tells you when a step number is out of range.
- **"Role error for a slug."** Plates and bowls are only valid with `role: "serve"`. A prep tool is only valid as `serve` when it has `can_serve: true`.
- **"A no-cook salad."** Still list the mixing bowl and the serving bowl.

## Check and submit

```bash
node scripts/validate.mjs tools data/jobs/tools/output/batch-NNN.json   # exit code 0 = OK
```

Then open a pull request that adds only that file, titled `tools: batch-NNN`, with `Closes #<issue number>` in the body. CI runs the same validator. Warnings do not fail CI, but read them: they often point at real mistakes. See [CONTRIBUTING.md](../CONTRIBUTING.md).
