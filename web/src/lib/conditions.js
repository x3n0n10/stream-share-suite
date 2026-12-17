// Mirrors registry.js's conditionMet on the server — see that file for why a
// condition can also be { any: [...] }. A preview of the same rule, not a
// second source of truth the server would ever defer to. No imports, so the
// node tests can load it directly.
export function conditionMet(condition, values) {
  if ("any" in condition) return condition.any.some((sub) => conditionMet(sub, values));
  const depValue = values[condition.key];
  return "oneOf" in condition ? condition.oneOf.includes(depValue) : depValue === condition.equals;
}

// A dependsOn/requiredWhen/disabledWhen value: one condition or an array, all
// of which must hold. Absent means "always".
export function allMet(conditions, values) {
  if (!conditions) return true;
  return (Array.isArray(conditions) ? conditions : [conditions]).every((c) => conditionMet(c, values));
}

// disabledWhen only greys a field out; its value stays in the draft and is
// still submitted, so lifting the condition restores everything.
export const isDisabled = (field, values) => !!field.disabledWhen && allMet(field.disabledWhen, values);
