export interface OrderedLayout {
  order: string[];
}

export function orderByLayout<T>(items: T[], layout: OrderedLayout | undefined, getValue: (item: T) => string): T[] {
  if (!layout) return items;
  const rank = new Map(layout.order.map((value, index) => [value, index]));
  const known = items.filter((i) => rank.has(getValue(i))).sort((a, b) => rank.get(getValue(a))! - rank.get(getValue(b))!);
  return [...known, ...items.filter((i) => !rank.has(getValue(i)))];
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
