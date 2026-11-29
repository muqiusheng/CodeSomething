export function selectSlot(index: number, active: number, value: string) {
  return { active: index, clear: active === index && Boolean(value) };
}

export function setSlot(values: readonly string[], count: number, index: number, value: string) {
  const next = Array.from({ length: count }, (_, slot) => (slot === index ? value : (values[slot] ?? '')));
  const empty = next.findIndex((text, slot) => slot > index && !text);
  const firstEmpty = next.findIndex((text) => !text);
  return { values: next, active: empty >= 0 ? empty : firstEmpty >= 0 ? firstEmpty : index };
}
