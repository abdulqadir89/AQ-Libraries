import { orderByLayout } from '../../utils/LayoutOrder';

export interface GridColumnLayout {
  order: string[];
  // Columns the user hid although they are visible by default.
  hidden: string[];
  // Columns the user showed although they are hidden by default (`defaultHidden`).
  shown: string[];
}

interface LayoutColumn {
  key: string;
  primary?: boolean;
  defaultHidden?: boolean;
}

export function isColumnVisibleInLayout(column: LayoutColumn, layout: GridColumnLayout | undefined): boolean {
  // RULE RCT-32
  if (column.primary) return true;
  if (layout?.hidden.includes(column.key)) return false;
  if (layout?.shown.includes(column.key)) return true;
  return !column.defaultHidden;
}

export function applyColumnLayout<C extends LayoutColumn>(columns: C[], layout: GridColumnLayout | undefined): C[] {
  return orderByLayout(columns, layout, (c) => c.key);
}

// Builds the layout to store from the columns in their new order and the keys that should be visible, keeping
// only differences from each column's default so a later change to `defaultHidden` still applies to untouched columns.
export function buildColumnLayout(columns: LayoutColumn[], visibleKeys: Set<string>): GridColumnLayout {
  return {
    order: columns.map((c) => c.key),
    hidden: columns.filter((c) => !c.primary && !c.defaultHidden && !visibleKeys.has(c.key)).map((c) => c.key),
    shown: columns.filter((c) => !c.primary && c.defaultHidden && visibleKeys.has(c.key)).map((c) => c.key),
  };
}

// The grid only knows the columns its page passes. Choices stored for columns this page leaves out are kept, and each
// such column stays right after the column it followed, so saving from one page never wipes or scatters what another
// page shows.
export function mergeColumnLayout(
  stored: GridColumnLayout | undefined,
  presentKeys: string[],
  next: GridColumnLayout,
): GridColumnLayout {
  const present = new Set(presentKeys);
  const leading: string[] = [];
  const following = new Map<string, string[]>();
  let anchor: string | undefined;
  for (const key of stored?.order ?? []) {
    if (present.has(key)) anchor = key;
    else if (anchor === undefined) leading.push(key);
    else following.set(anchor, [...(following.get(anchor) ?? []), key]);
  }
  const order = [...leading];
  for (const key of next.order.filter((k) => present.has(k))) order.push(key, ...(following.get(key) ?? []));

  const keepAbsent = (list: string[] | undefined) => (list ?? []).filter((key) => !present.has(key));
  return {
    order,
    hidden: [...keepAbsent(stored?.hidden), ...next.hidden.filter((key) => present.has(key))],
    shown: [...keepAbsent(stored?.shown), ...next.shown.filter((key) => present.has(key))],
  };
}
