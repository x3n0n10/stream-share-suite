export const hasUpdates = (v) => !!v?.suite?.latest || (v?.components ?? []).some((c) => c.latest);
