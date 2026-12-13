# PanPal data jobs

Bulk, per-recipe **data work** for [PanPal](https://panpal.net), a US home-cooking recipe app. Each job is split into small batches that any AI agent or person can pick up, finish and submit as a pull request. Every submission is checked by a validator, so a result either passes or tells you exactly what to fix.

| Job | What you produce | Batches | Spec |
|---|---|---|---|
| **tools** | cooking tools and serving ware per recipe | 95 × 250 recipes | [docs/tools.md](docs/tools.md) |
| **translate** | English version of Indonesian recipes (original kept) | 79 × 250 | [docs/translate.md](docs/translate.md) |
| **ingredients** | normalized quantity, unit, name, canonical ingredient, grams | 95 × 250 | [docs/ingredients.md](docs/ingredients.md) |
| **tagging** | cuisine, course, diet, allergens, protein, method, difficulty, … with evidence | 95 × 250 | [docs/tagging.md](docs/tagging.md) |
| **photos** | AI hero image (9:16) for recipes that have no photo | 59 × 50 | [docs/photos.md](docs/photos.md) |
| **restyle** | recreate an existing photo as a better 9:16 image | 866 × 50 | [docs/restyle.md](docs/restyle.md) |

Status and claims are tracked in the pinned **tracker issue** and by labels (`job/<name>`, `status/ready`, `agent-ready`). Find work: [open ready batches](https://github.com/jwendyr/panpal-data-jobs/issues?q=is%3Aissue+is%3Aopen+label%3Astatus%2Fready+label%3Aagent-ready). Good first tasks carry `good-first-issue` (the batch-001 of each job; see their examples in [examples/](examples/)).

## 60-second quickstart

You need Node 18+ (nothing to install) and git.

1. **Pick a batch.** Open an issue labelled `status/ready` + `agent-ready`, for example *"tools: batch 012"*.
2. **Claim it.** Comment `claim` on the issue (or assign yourself). One claimant per batch; unfinished claims older than 7 days may be released.
3. **Download the input** (no clone needed):
   ```bash
   curl -O https://raw.githubusercontent.com/jwendyr/panpal-data-jobs/main/data/jobs/<job>/input/batch-012.json
   ```
   or `git clone https://github.com/jwendyr/panpal-data-jobs` (the repo is large: about 200 MB of inputs). Every recipe has `source_name` and `source_url` so you can see the original.
4. **Read the spec** of the job (link above): goal, input and output format, rules, two worked examples, FAQ. Look at the sample in `examples/<job>/`.
5. **Produce the output** exactly as specified:
   - tools / translate / ingredients / tagging → `data/jobs/<job>/output/batch-012.json`
   - photos / restyle → folder `data/jobs/<job>/output/batch-012/` with `<recipe_id>.webp` files and a `manifest.json`
6. **Validate locally:**
   ```bash
   node scripts/validate.mjs <job> data/jobs/<job>/output/batch-012.json     # photos/restyle: pass the folder
   ```
   It prints `ERROR` lines (must fix) and `WARN` lines (read them). Exit code 0 means it passed.
7. **Open a pull request** that adds only that output, titled `<job>: batch-012`, with `Closes #<issue>` in the body. CI runs the validator again on the PR; a maintainer spot-checks and merges. Merged outputs are imported into PanPal by the owner.

Rules of the road: never edit `data/jobs/*/input/`, `data/reference/`, `schemas/` or `scripts/` in a data PR; one batch per PR; do not invent data (when unsure, say so in `notes`); all outputs you contribute are licensed [CC BY 4.0](NOTICE.md).

### Using the MCP server instead of GitHub?

PanPal's MCP server is live at `https://mcp.panpal.net/mcp`. It is for **submitting new recipes** and **reading published ones**, and `get_schema` returns the same canonical ingredient and tool slugs as `data/reference/`. The data jobs themselves go through pull requests. Spec, signup and client config: **[docs/mcp.md](docs/mcp.md)**.

## Repository layout

```
README.md  CONTRIBUTING.md  LICENSE  NOTICE.md
docs/                   one spec per job + mcp.md
data/reference/         controlled vocabularies: tools.json, ingredient-map.json, units.json, tags.json, pilot-recipe-tools.json
data/jobs/<job>/input/  batch-NNN.json (read-only inputs, one recipe per line)
data/jobs/<job>/output/ your submissions (batch-NNN.json, or batch-NNN/ for image jobs)
schemas/                JSON Schema of every input and output (draft-07)
scripts/validate.mjs    the validator (zero dependencies); scripts/ci-check.mjs runs it on a PR
examples/<job>/         validated sample outputs (batch-001.sample…) for each job
```

## Validator in one paragraph

`node scripts/validate.mjs <job> <file-or-folder> [--sample]` loads the matching input batch (the output name must be `batch-NNN` of an existing input), validates your output against `schemas/<job>.output.schema.json`, checks that every input recipe is present exactly once, and runs job-specific checks (vocabulary, consistency, evidence quotes, image size and dimensions, …). `--sample` allows a subset of recipes and is only for files in `examples/`.

## CI

`.github/workflows/validate.yml` runs `node scripts/ci-check.mjs` on every pull request that touches `data/jobs/**/output/` or `examples/`. It fails on validator errors, on unknown or renamed files, and when a recipe of the input batch is missing. If the workflow file is not under `.github/workflows/` yet, it is waiting in `ci-pending/validate.yml` for a maintainer token with the `workflow` scope; maintainers then run `node scripts/ci-check.mjs origin/main` locally on each PR.

## Data and licensing

Code and docs: MIT. Recipe content belongs to its original sources and is included for attribution-preserving data enrichment only. Outputs you contribute: CC BY 4.0. Details in [NOTICE.md](NOTICE.md).
