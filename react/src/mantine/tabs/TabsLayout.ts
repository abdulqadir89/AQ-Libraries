export interface TabsLayout {
  order: string[];
  hidden: string[];
}

export function orderByLayout<T>(items: T[], layout: TabsLayout | undefined, getValue: (item: T) => string): T[] {
  if (!layout) return items;
  const rank = new Map(layout.order.map((value, index) => [value, index]));
  const known = items.filter((i) => rank.has(getValue(i))).sort((a, b) => rank.get(getValue(a))! - rank.get(getValue(b))!);
  return [...known, ...items.filter((i) => !rank.has(getValue(i)))];
}
