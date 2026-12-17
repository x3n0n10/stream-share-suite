// Generic engine over a component's field schema: validate values against it,
// render them to the environment variables a container spec needs, and
// project them for the HTTP API and a generic frontend form.
//
// The point of a schema is that a new field is a data change, not a new form
// to hand-write. A field descriptor looks like:
//
//   {
//     key: "vpnServiceProvider",   // storage key and the object key everywhere below
//     envVar: "VPN_SERVICE_PROVIDER", // null for fields that don't become env vars
//     label: "VPN provider",
//     help: "...",                 // optional
//     group: "VPN",                // for grouping the rendered form
//     type: "text" | "select" | "checkbox",
//     options: [...],              // required for "select"
//     optionLabels: { wireguard: "WireGuard" }, // optional, "select" only —
//                                   // the frontend's button row shows this
//                                   // instead of the raw option value when set
//     secret: true,                // write-only: see applyPatch and toPublicFields
//     advanced: false,             // collapsed behind an "Advanced" toggle
//     required: true,
//     pattern: /^[a-z]+$/,         // optional RegExp the value must match, with
//     patternMessage: "...",       // the message shown when it does not
//     default: "wireguard",
//     dependsOn: { key: "vpnType", equals: "wireguard" }, // optional
//   }
//
// dependsOn also accepts { key, oneOf: [...] } for "any of these values", and
// an array of conditions ANDed together — e.g. a field only relevant for one
// provider's WireGuard setup: [{ key: "vpnType", equals: "wireguard" },
// { key: "vpnServiceProvider", oneOf: ["mullvad"] }].
//
// disabledWhen (same shape) only greys a field out in the form: still shown,
// value kept and saved. Rendering only, so validate/renderEnv ignore it.
// disabledHint names the translated note shown (schemaForm.disabledHint.*).
//
// A condition can also be { any: [condition, ...] } — satisfied when at
// least one of those conditions is, e.g. a field required when either of
// two independent toggles is on.

// Docker's own rule for a container name. Also what keeps the name safe to use
// as a folder name under the data directory (no "/", no leading "."), since a
// component's files live in <data dir>/<container name>.
export const CONTAINER_NAME_RULE = {
  pattern: /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/,
  patternMessage: "Use letters, digits, \"_\", \".\" and \"-\" only, starting with a letter or digit.",
};

function resolvedValue(field, values) {
  const raw = values[field.key];
  if (raw === undefined || raw === null || raw === "") {
    return field.default !== undefined ? field.default : raw;
  }
  return raw;
}

// Checked against the referenced field's *resolved* value (default applied),
// not the raw stored one — otherwise a field whose visibility depends on
// another field's default would incorrectly read as hidden until that other
// field had actually been saved once.
//
// A condition is either a leaf ({ key, equals } or { key, oneOf }) or an
// { any: [...] } group, satisfied when at least one of its own conditions
// is — e.g. a cache path that's only relevant when VOD caching *or* catchup
// is on. Leaves and groups can nest arbitrarily since this recurses on
// whichever shape it's handed; nothing here assumes only one level of "any".
function conditionMet(condition, values, schema) {
  if ("any" in condition) {
    return condition.any.some((sub) => conditionMet(sub, values, schema));
  }
  const depField = schema.fields.find((f) => f.key === condition.key);
  const depValue = depField ? resolvedValue(depField, values) : values[condition.key];
  if ("oneOf" in condition) return condition.oneOf.includes(depValue);
  return depValue === condition.equals;
}

function isVisible(field, values, schema) {
  if (!field.dependsOn) return true;
  const conditions = Array.isArray(field.dependsOn) ? field.dependsOn : [field.dependsOn];
  return conditions.every((condition) => conditionMet(condition, values, schema));
}

// Whether a field's `required` applies right now.
//
// Distinct from dependsOn, which decides whether a field is shown at all. A
// field can be relevant in every mode and yet only mandatory in one: a
// PostgreSQL administrator password is required for a server the Suite runs
// (the image will not start without one) but genuinely optional for an
// external server using trust or peer authentication.
function isRequired(field, values, schema) {
  if (!field.required) return false;
  if (!field.requiredWhen) return true;

  const conditions = Array.isArray(field.requiredWhen) ? field.requiredWhen : [field.requiredWhen];
  return conditions.every((condition) => conditionMet(condition, values, schema));
}

// Required fields are only enforced when visible (dependsOn satisfied) — a
// WireGuard-only field is not "missing" on an OpenVPN configuration.
export function validate(schema, values) {
  const errors = [];
  for (const field of schema.fields) {
    if (!isVisible(field, values, schema)) continue;

    const value = resolvedValue(field, values);
    const missing = value === undefined || value === null || value === "";

    if (missing) {
      if (isRequired(field, values, schema)) {
        errors.push({ key: field.key, code: "required", message: `${field.label} is required.` });
      }
      continue;
    }

    // Checked for every visible select that has a value, not only required
    // ones — an optional field holding a value outside its own options is
    // wrong whether or not it had to be filled in.
    if (field.type === "select" && !field.options.includes(value)) {
      const options = field.options.join(", ");
      errors.push({ key: field.key, code: "not_one_of", message: `${field.label} must be one of: ${options}.`, params: { options } });
    }

    // Optional `pattern` (a RegExp) with a `patternMessage`, for free-text
    // values that end up in a path or a config file.
    if (field.pattern && !field.pattern.test(String(value))) {
      errors.push({
        key: field.key,
        code: field.patternMessage ? "pattern" : "invalid",
        message: field.patternMessage || `${field.label} is not valid.`,
      });
    }

    // A structured editor (see field.type "errorSlates") can't produce
    // invalid JSON itself, but the value still arrives here as a plain
    // string — the same one a direct API call or a future import path could
    // set to anything. Caught here rather than left for the container to
    // fail on at startup.
    if (field.json) {
      try {
        JSON.parse(value);
      } catch {
        errors.push({ key: field.key, code: "invalid_json", message: `${field.label} must be valid JSON.` });
      }
    }
  }
  return errors;
}

// Renders visible fields with an envVar to a flat {ENV_VAR: value} object,
// coercing booleans to the "true"/"false" strings env vars expect. A field
// hidden by dependsOn is omitted entirely rather than sent empty — an unset
// var and an empty one are not always the same thing to what reads it.
export function renderEnv(schema, values) {
  const env = {};
  for (const field of schema.fields) {
    if (!field.envVar) continue;
    if (!isVisible(field, values, schema)) continue;
    const value = resolvedValue(field, values);
    if (value === undefined || value === null || value === "") continue;
    env[field.envVar] = typeof value === "boolean" ? String(value) : value;
  }
  return env;
}

// The reverse of renderEnv: given a real container's own environment (from
// its Docker inspect output, say), recovers the field values that would have
// rendered it — the mechanism import-from-running-containers is built on.
//
// dependsOn is deliberately not consulted here the way renderEnv consults
// isVisible: renderEnv omits a hidden field because it must not reach the
// container at all, but here every field with a matching var present is
// genuine evidence of that field's actual value, whether or not some other
// field's current guess would call it hidden. mode=external not yet being
// set is exactly the case where postgres's managed-only fields still need
// recovering from the container this import is trying to configure mode
// from in the first place.
//
// Every env var this consumes is named in the returned set, so a caller with
// an extraEnv escape hatch (gluetun, instances) can fold whatever is left
// into it instead of silently dropping something the schema never modelled.
export function valuesFromEnv(schema, env) {
  const values = {};
  const consumed = new Set();
  for (const field of schema.fields) {
    if (!field.envVar) continue;
    if (!(field.envVar in env)) continue;
    const raw = env[field.envVar];
    values[field.key] = field.type === "checkbox" ? raw === "true" : raw;
    consumed.add(field.envVar);
  }
  return { values, consumed };
}

// What the HTTP API and the generic frontend form see: every field's
// metadata, plus its current value — except a secret field, which reports
// only whether one is set. This is the same write-only convention already
// used for instance API keys and the gluetun ops credentials; the schema
// registry just makes it apply uniformly to every field of every component.
export function toPublicFields(schema, values) {
  return schema.fields.map((field) => {
    const base = {
      key: field.key,
      label: field.label,
      help: field.help || null,
      group: field.group || null,
      type: field.type || "text",
      options: field.options || null,
      optionLabels: field.optionLabels || null,
      itemType: field.itemType || null,
      sort: !!field.sort,
      secret: !!field.secret,
      advanced: !!field.advanced,
      required: !!field.required,
      requiredWhen: field.requiredWhen || null,
      dependsOn: field.dependsOn || null,
      disabledWhen: field.disabledWhen || null,
      disabledHint: field.disabledHint || null,
      default: field.default ?? null,
    };
    if (field.type === "directiveEnv") {
      // dnsEnv packs several named secrets (one per {env.NAME} the sibling
      // directive field references) into one write-only string. valueSet's
      // whole-field granularity can't tell the editor which names already
      // have a stored value, so report that per name instead — booleans
      // only, never the values, same guarantee as valueSet below.
      const names = detectDirectiveNames(values.dnsDirective);
      const stored = parseDirectiveEnv(values[field.key]);
      return { ...base, valueSet: !!values[field.key], namesSet: Object.fromEntries(names.map((n) => [n, !!stored[n]])) };
    }
    if (field.secret) {
      return { ...base, valueSet: !!values[field.key] };
    }
    return { ...base, value: resolvedValue(field, values) };
  });
}

// Mirrors DirectiveEnvEditor.jsx's own ENV_REF/parseValue — see that file
// for why there's no shared module between client and server here.
const ENV_REF = /\{env\.([A-Za-z0-9_]+)\}/g;

function detectDirectiveNames(directive) {
  return [...new Set([...String(directive || "").matchAll(ENV_REF)].map((m) => m[1]))];
}

function parseDirectiveEnv(raw) {
  const values = {};
  for (const line of String(raw || "").split("\n")) {
    const idx = line.indexOf("=");
    if (idx > 0) values[line.slice(0, idx).trim()] = line.slice(idx + 1);
  }
  return values;
}

// Merges a patch into stored values under the write-only convention:
//   - a secret field: undefined leaves the stored value alone, null clears
//     it, a non-empty string replaces it.
//   - any other field: undefined leaves it alone, anything else (including
//     "") replaces it — there is nothing to protect, so there is no reason
//     to distinguish "clear" from "set to empty".
// Keys not present in the schema are dropped rather than stored, so a typo
// in a request body silently vanishes instead of accumulating as junk that
// renderEnv will never read.
export function applyPatch(schema, existingValues, patch) {
  const next = { ...existingValues };
  for (const field of schema.fields) {
    if (!(field.key in patch)) continue;
    const incoming = patch[field.key];

    if (field.type === "directiveEnv") {
      // dnsEnv's "leave blank to keep it" convention has to apply per name,
      // not to the whole packed string — the client always resends every
      // referenced name, blank for the ones the user didn't touch, so a
      // plain replace here would silently wipe any other stored credential.
      if (incoming === undefined) continue;
      if (incoming === null) {
        delete next[field.key];
        continue;
      }
      const incomingMap = parseDirectiveEnv(incoming);
      const existingMap = parseDirectiveEnv(next[field.key]);
      next[field.key] = Object.keys(incomingMap)
        .map((name) => `${name}=${incomingMap[name] || existingMap[name] || ""}`)
        .join("\n");
      continue;
    }

    if (field.secret) {
      if (incoming === undefined) continue;
      if (incoming === null || incoming === "") delete next[field.key];
      else next[field.key] = String(incoming);
      continue;
    }

    if (incoming === undefined) continue;
    next[field.key] = field.type === "checkbox" ? !!incoming : incoming;
  }
  return next;
}
