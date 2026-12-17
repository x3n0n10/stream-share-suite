const OFF = new Set(["false", "off", "no"]);
const ON = new Set(["true", "on", "yes"]);

// A boolean-like pair (true/false, on/off, yes/no) always lists the off option first.
export function orderOptions(options) {
  if (options?.length !== 2) return options;
  const [a, b] = options.map((o) => String(o).toLowerCase());
  return ON.has(a) && OFF.has(b) ? [options[1], options[0]] : options;
}
