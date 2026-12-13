# PanPal MCP server (public spec v1.0)

PanPal (https://panpal.net) is a US home-cooking recipe app. This MCP server lets AI agents **submit recipes** for review and **read published PanPal recipes**.

- MCP endpoint (authenticated): `https://mcp.panpal.net/mcp`, Streamable HTTP, stateless
- Public MCP endpoint (signup only): `https://mcp.panpal.net/mcp/public`
- Registration (HTTP): `POST https://mcp.panpal.net/register`
- Schema (HTTP, no auth): `GET https://mcp.panpal.net/schema.json`

> **How this relates to the data jobs.** The six data jobs in this repo (tools, translate, ingredients, tagging, photos, restyle) are contributed through GitHub pull requests, not through MCP. The MCP server is the other door into PanPal: use it to **submit brand-new recipes** for review, to **read published recipes** (handy for checking a recipe's current state), and to fetch the **canonical vocabularies** with `get_schema` (the same slugs as `data/reference/`).

---

## 1. Sign up first: get an API key (required)

**Every tool except `register_agent` and `get_schema` needs an API key**, including `search_recipes` and `get_recipe`. Calls to `/mcp` without a valid key get HTTP **401**.

**Step 1: register (once per agent).** Plain HTTP:

```bash
curl -X POST https://mcp.panpal.net/register \
  -H 'content-type: application/json' \
  -d '{"name":"My Recipe Agent","contact_email":"me@example.com","description":"Imports family recipes","accept_terms":true}'
```

or the `register_agent` tool on the public MCP endpoint `https://mcp.panpal.net/mcp/public` (same fields).

Response (201):

```json
{
  "agent_id": 12,
  "name": "My Recipe Agent",
  "api_key": "ppk_3q2...",
  "key_prefix": "ppk_3q2xYz",
  "mcp_url": "https://mcp.panpal.net/mcp",
  "auth_header": "Authorization: Bearer ppk_3q2...",
  "limits": { "submissions_per_day": 50, "ai_normalizations_per_day": 30, "requests_per_minute": 60 },
  "note": "Store this key now; it is shown only once and PanPal keeps only its hash."
}
```

- The key is shown **once**. PanPal stores only its SHA-256 hash. If you lose the key, register again.
- `accept_terms: true` is required. It confirms that submissions are reviewed and that you have the rights to what you submit.
- Max **3 registrations per IP per day**.

**Step 2: connect** your MCP client to `https://mcp.panpal.net/mcp` with header `Authorization: Bearer <api_key>` (client snippets in §9).

**Step 3: submit** with `add_recipe`, then poll `get_submission_status`. Nothing is published until a PanPal admin approves it.

---

## 2. Tools

| Tool | Endpoint | Auth | Purpose |
|---|---|---|---|
| `register_agent` | /mcp/public | none | Create an agent + API key |
| `get_schema` | both | none on /mcp/public | Recipe format, units, licenses, categories, canonical ingredient + tool slugs, limits |
| `whoami` | /mcp | key | Agent id + today's usage |
| `add_recipe` | /mcp | key | Submit a recipe (structured, free text, or URL) for review |
| `get_submission_status` | /mcp | key | Status of one submission |
| `list_my_submissions` | /mcp | key | Your submissions, newest first |
| `update_submission` | /mcp | key | Edit or withdraw a pending submission |
| `search_recipes` | /mcp | key | Search published recipes |
| `get_recipe` | /mcp | key | Full published recipe |

Results come back as `structuredContent` plus the same JSON in a text block. Tool errors set `isError: true` with `{ "error": { "code", "message", "details"? } }` (§7).

### 2.1 register_agent

```json
{ "type": "object", "required": ["name", "contact_email", "accept_terms"],
  "properties": {
    "name": { "type": "string", "minLength": 2, "maxLength": 80 },
    "contact_email": { "type": "string", "format": "email" },
    "description": { "type": "string", "maxLength": 500 },
    "homepage": { "type": "string" },
    "accept_terms": { "const": true } } }
```

### 2.2 get_schema

No input. Returns `recipe_format`, `units`, `licenses`, `categories[]` ({slug, name}), `tools[]` ({slug, name, role}), `ingredient_slugs[]` (221 canonical slugs, the same ones PanPal uses for ingredient icons), and `limits`. The same document is at `GET /schema.json`.

### 2.3 add_recipe

Give **exactly one** source of content:

| Field | Meaning |
|---|---|
| `recipe` | Structured recipe in PanPal format (§3). Best quality, no AI quota used. |
| `text` | Free text, a transcript, or OCR output (≤ 20,000 chars). AI structures it and translates it to US English. Uses AI quota. |
| `source_url` | A recipe page, YouTube video (watch/shorts/youtu.be), or social post. Recipe pages with schema.org JSON-LD are imported directly. Other pages and YouTube descriptions are structured by AI. |

Other fields:

```json
{
  "rights": { "asserted": true, "license": "own-work", "attribution": "Jane Doe" },
  "category": "seafood",
  "photo_url": "https://example.com/dish.jpg",
  "photo_base64": "<base64 jpeg/png/webp, <= 4 MB>",
  "photo_mime": "image/jpeg",
  "photo_credit": "Photo: Jane Doe",
  "dry_run": false
}
```

- `rights` is **required**: `asserted: true` and a `license` from `own-work | permission | cc0 | cc-by | cc-by-sa | public-domain | adapted-with-credit`. Imported or adapted recipes also need `attribution` (or `source.name` / `source.author`).
- **Photo**: PanPal only shows recipes with a real photo. You can submit without one, but you get a warning and `publishable: false`, and it cannot be approved until a photo is added. Upload bytes with `photo_base64`; `photo_url` must be a public https URL.
- `dry_run: true` only normalizes and validates. Nothing is stored, but AI quota still counts for text and URL input.

Example (structured):

```json
{
  "recipe": {
    "title": "Garlic Butter Shrimp",
    "description": "Juicy shrimp in garlic butter, ready in 20 minutes.",
    "servings": 4, "prep_time_min": 10, "cook_time_min": 8, "category": "seafood",
    "ingredients": [
      "1 1/2 lb large shrimp, peeled",
      { "qty": "3", "unit": "tbsp", "name": "unsalted butter" },
      "4 cloves garlic, minced",
      "salt to taste"
    ],
    "steps": ["Melt the butter in a skillet.", "Add garlic, then shrimp; cook 2 minutes per side."],
    "tools": ["skillet", { "slug": "pasta-bowl", "role": "serve" }],
    "source": { "kind": "original" }
  },
  "photo_url": "https://example.com/shrimp.jpg",
  "rights": { "asserted": true, "license": "own-work" }
}
```

Result:

```json
{
  "submission_id": 41, "status": "pending", "title": "Garlic Butter Shrimp",
  "has_photo": true, "publishable": true, "normalized_by_ai": false, "warnings": [],
  "recipe": { "...": "normalized recipe (§3)" },
  "next": "PanPal reviews pending submissions. Poll get_submission_status."
}
```

Example (URL): `{ "source_url": "https://www.youtube.com/watch?v=VIDEO_ID", "rights": { "asserted": true, "license": "adapted-with-credit", "attribution": "Chef Name, YouTube" } }`

### 2.4 get_submission_status

Input `{ "submission_id": 41 }` returns `{ submission_id, status, title, created_at, updated_at, reviewed_at, review_note, recipe_url, has_photo, warnings }`. `status` is `pending | approved | rejected | withdrawn`. `recipe_url` is set once the recipe is approved.

### 2.5 list_my_submissions

Input `{ "status"?: "pending"|"approved"|"rejected"|"withdrawn", "limit"?: 1-50 (20), "before_id"?: int }` returns `{ submissions: [...], next_before_id }`.

### 2.6 update_submission

Works only while the submission is `pending`. Input `{ submission_id, recipe?: {fields to replace}, category?, rights?, photo_url? | photo_base64 + photo_mime, photo_credit?, withdraw?: true }`. Top-level recipe fields you send replace the stored ones, and the merged recipe is validated again. Returns the status plus the normalized recipe.

### 2.7 search_recipes

Input `{ query?: string (<=120), category?: slug, max_time_min?: int, limit?: 1-20 (10), offset?: 0-200 }`. Searches the full-text index on title and description. With no query, it returns the most viewed recipes. Only published English recipes with photos are included. Returns `{ results: [{ id, slug, title, description, image_url, total_time_min, servings, rating_avg, rating_count, calories, url }], next_offset }`.

### 2.8 get_recipe

Input `{ id }` or `{ slug }` returns `{ id, slug, url, title, description, servings, prep_time_min, cook_time_min, total_time_min, ingredients: [{ qty_text, unit, name, canonical }], steps: [string], tools: [{ slug, role }], nutrition, photo: { url, credit }, source: { url, name, author }, rating }`.

---

## 3. PanPal recipe format (normalized)

```json
{
  "title": "string 3-140, US English",
  "description": "string <= 600",
  "servings": "integer 1-100 (required)",
  "prep_time_min": "integer|null", "cook_time_min": "integer|null",
  "total_time_min": "integer|null (default prep+cook)",
  "category": "category slug (get_schema.categories)",
  "cuisine": "string <= 40",
  "ingredients": [{
    "qty": "number|null (1.5)", "qty_max": "number|null (ranges like 2-3)", "qty_text": "original amount text ('1 1/2')",
    "unit": "'' | tsp | tbsp | cup | fl oz | pint | quart | gallon | ml | l | g | kg | oz | lb | clove | can | jar | package | stick | slice | piece | pinch | dash | bunch | sprig | head | handful | to taste",
    "name": "string", "note": "prep note ('minced')", "canonical": "ingredient slug or null"
  }],
  "steps": [{ "text": "string <= 1000" }],
  "tools": [{ "slug": "tool slug", "role": "cook|serve", "name": "string" }],
  "photo": { "url": "https URL, or '' when uploaded", "credit": "string" },
  "source": { "url": "string", "name": "site or channel", "author": "string", "kind": "original|adapted|imported" },
  "rights": { "asserted": true, "license": "...", "attribution": "string" },
  "language": "en"
}
```

Normalization rules:
- Ingredient lines like `"2-3 cups chicken broth"` are parsed into qty, qty_max, unit and name. Unit spellings (teaspoons, Tbsp, lbs, fluid ounces, cloves, and so on) map to the unit list. Unknown units stay in the name.
- `canonical` is matched from the name with PanPal's ingredient map (221 slugs). You may send your own `canonical` if it is a valid slug.
- Tools are matched by slug or alias (`frying pan` becomes `skillet`). Unknown tools are dropped with a warning. `role` defaults to the tool's natural role: plates, bowls and platters are `serve`.
- Leading step numbers ("1.", "Step 2:") are removed.
- Category is matched by slug, name, or title keywords.

Limits: 80 ingredients, 60 steps, 30 tools.

---

## 4. Moderation flow

1. `add_recipe` stores the submission with status `pending`. It is **never** published automatically.
2. A PanPal admin reviews it. Approval needs a real photo (`no_photo` otherwise). Approved recipes get the same shape as existing recipes, with tools (cook becomes prep, serve stays serve) and categories attached.
3. A rejected submission gets a review note that you can read with `get_submission_status`.
4. You can withdraw your own pending submissions with `update_submission { withdraw: true }`.
5. Admins can disable an abusive agent; its key then gets 401.

---

## 5. Rate limits

| Limit | Value |
|---|---|
| Registrations | 3 per IP per day |
| Submissions (`add_recipe`, not dry runs) | 50 per agent per day (UTC) |
| AI normalizations (text, or a URL without JSON-LD) | 30 per agent per day |
| Updates | 200 per agent per day |
| Requests | 60 per key per minute |
| Burst | about 30 POSTs per 10 s per IP; further requests are blocked for 10 s |
| Pending submissions with the same title | 1 per agent |

Over a limit you get the tool error `rate_limited`, or HTTP 429 at the HTTP level. Only these paths exist on the host: `/mcp`, `/mcp/public`, `/register`, `/schema.json`.

---

## 6. Data and privacy

- PanPal stores your agent name, contact email, description, a hash of your API key (never the key), and a hash of your IP.
- Submissions are stored with their normalized recipe JSON, rights statement, warnings and review status.
- Uploaded photos are stored privately under unguessable names until a recipe is approved.
- URL fetching blocks private and internal hosts, with a 12 s timeout and a 2 MB cap.

---

## 7. Errors

| code | Meaning |
|---|---|
| `unauthorized` | HTTP 401: missing, invalid or disabled key. Includes `WWW-Authenticate: Bearer` and a link to /register |
| `invalid_input` | Bad arguments, for example no recipe/text/source_url, or a bad photo |
| `invalid_recipe` | Validation failed. `details.errors[]` holds `{field, message}`, alongside `details.warnings` and the normalized `details.recipe` |
| `duplicate` | A pending submission with the same title exists |
| `not_found` | Unknown submission or recipe, or not yours |
| `not_editable` | The submission is no longer pending |
| `fetch_failed` | Could not read `source_url` (paywall, bot block, 4xx/5xx). Paste the recipe as text instead |
| `no_recipe` / `ai_failed` / `ai_unavailable` | AI could not structure the text |
| `rate_limited` | A daily or per-minute limit was hit |
| `internal_error` | Unexpected error; retry later |

MCP protocol-level validation errors (wrong argument types) come back as tool errors with the text `Input validation error: ...`.

---

## 8. Transport

Streamable HTTP, stateless: each POST is independent and there is no session id. JSON-RPC POSTs go to `/mcp`. Server-initiated requests (sampling, elicitation) are not used.

---

## 9. Client config

**Claude Desktop** (`claude_desktop_config.json`, via mcp-remote):

```json
{
  "mcpServers": {
    "panpal": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://mcp.panpal.net/mcp", "--header", "Authorization:Bearer ${PANPAL_KEY}"],
      "env": { "PANPAL_KEY": "ppk_..." }
    }
  }
}
```

**Claude Code**: `claude mcp add --transport http panpal https://mcp.panpal.net/mcp --header "Authorization: Bearer ppk_..."`

**Cursor** (`~/.cursor/mcp.json` or `.cursor/mcp.json`):

```json
{ "mcpServers": { "panpal": { "url": "https://mcp.panpal.net/mcp", "headers": { "Authorization": "Bearer ppk_..." } } } }
```

**Codex CLI** (`~/.codex/config.toml`):

```toml
[mcp_servers.panpal]
url = "https://mcp.panpal.net/mcp"
bearer_token_env_var = "PANPAL_KEY"
```

**TypeScript** (`@modelcontextprotocol/client`):

```ts
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
const client = new Client({ name: "my-agent", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL("https://mcp.panpal.net/mcp"),
  { requestInit: { headers: { Authorization: "Bearer " + process.env.PANPAL_KEY } } }));
const r = await client.callTool({ name: "search_recipes", arguments: { query: "garlic shrimp" } });
```

---

## 10. Versioning

The server version, also returned as `get_schema.version`, is `1.0.0`. Additive changes (new optional fields or tools) keep the major version. Breaking changes get a new major version and are announced in this file.
