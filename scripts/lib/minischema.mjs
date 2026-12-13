// Minimal JSON Schema validator (draft-07 subset) with no dependencies.
// Supports: type, enum, const, required, properties, additionalProperties:false, items, minItems, maxItems,
// uniqueItems, minLength, maxLength, minimum, maximum, pattern, oneOf (first matching branch counts).
export function validateSchema(value, schema, path = "$", errors = []) {
  const t = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v);
  if (schema.const !== undefined && JSON.stringify(value) !== JSON.stringify(schema.const)) {
    errors.push(path + ": must be " + JSON.stringify(schema.const));
    return errors;
  }
  if (schema.oneOf) {
    const ok = schema.oneOf.some((s) => validateSchema(value, s, path, []).length === 0);
    if (!ok) errors.push(path + ": does not match any allowed shape");
    return errors;
  }
  if (schema.type) {
    const want = Array.isArray(schema.type) ? schema.type : [schema.type];
    const got = t(value);
    const okType = want.some((w) => w === got || (w === "number" && got === "integer"));
    if (!okType) { errors.push(path + ": expected " + want.join("|") + ", got " + got); return errors; }
  }
  if (schema.enum && !schema.enum.includes(value)) errors.push(path + ": " + JSON.stringify(value) + " is not an allowed value");
  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(path + ": shorter than " + schema.minLength + " characters");
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push(path + ": longer than " + schema.maxLength + " characters");
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(path + ": does not match pattern " + schema.pattern);
  }
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(path + ": must be >= " + schema.minimum);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(path + ": must be <= " + schema.maximum);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(path + ": needs at least " + schema.minItems + " items");
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(path + ": allows at most " + schema.maxItems + " items");
    if (schema.uniqueItems && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) errors.push(path + ": items must be unique");
    if (schema.items) value.forEach((v, i) => validateSchema(v, schema.items, path + "[" + i + "]", errors));
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const k of schema.required || []) if (!(k in value)) errors.push(path + ": missing required field " + JSON.stringify(k));
    const props = schema.properties || {};
    for (const [k, v] of Object.entries(value)) {
      if (props[k]) validateSchema(v, props[k], path + "." + k, errors);
      else if (schema.additionalProperties === false) errors.push(path + ": unknown field " + JSON.stringify(k));
    }
  }
  return errors;
}
