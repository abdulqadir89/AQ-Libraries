import { Children, Fragment, cloneElement, isValidElement, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Button, Menu, Tabs, useTabsContext, type TabsListProps, type TabsTabProps } from '@mantine/core';
import { IconChevronDown } from '@tabler/icons-react';
import { useAQLocale } from '../locale';

const MORE_BUTTON_WIDTH = 100;

interface Metrics {
  widths: Record<string, number>;
  gap: number;
  containerWidth: number;
}

type TabElement = ReactElement<TabsTabProps & { value: string }>;

function flattenTabs(children: ReactNode): TabElement[] {
  const result: TabElement[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) {
      result.push(...flattenTabs((child.props as { children?: ReactNode }).children));
    } else {
      result.push(child as TabElement);
    }
  });
  return result;
}

function pickVisible(items: TabElement[], metrics: Metrics, activeValue: string | null): TabElement[] {
  const { widths, gap, containerWidth } = metrics;
  if (containerWidth <= 0 || items.some((i) => widths[i.props.value] === undefined)) return items;

  const total = items.reduce((sum, i, idx) => sum + widths[i.props.value] + (idx > 0 ? gap : 0), 0);
  // RULE RCT-30
  if (total <= containerWidth) return items;

  const available = containerWidth - MORE_BUTTON_WIDTH;
  const chosen = new Set<string>();
  let used = 0;
  const add = (value: string) => {
    used += widths[value] + (chosen.size > 0 ? gap : 0);
    chosen.add(value);
  };

  if (activeValue && items.some((i) => i.props.value === activeValue)) add(activeValue);
  for (const item of items) {
    const value = item.props.value;
    if (chosen.has(value)) continue;
    if (used + widths[value] + gap > available) break;
    add(value);
  }

  return items.filter((i) => chosen.has(i.props.value));
}

/**
 * Drop-in replacement for Tabs.List: tabs that do not fit the width move into a "More" menu.
 * The active tab always stays visible.
 */
export function OverflowTabsList({ children, ...props }: TabsListProps) {
  const ctx = useTabsContext();
  const { messages } = useAQLocale();
  const listRef = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState<Metrics>({ widths: {}, gap: 0, containerWidth: 0 });

  const items = useMemo(() => flattenTabs(children), [children]);
  const visible = useMemo(() => pickVisible(items, metrics, ctx.value ?? null), [items, metrics, ctx.value]);
  const visibleValues = useMemo(() => new Set(visible.map((i) => i.props.value)), [visible]);
  const overflow = items.filter((i) => !visibleValues.has(i.props.value));
  const renderedKey = visible.map((i) => i.props.value).join('|');

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const measure = () => {
      const tabEls = Array.from(list.querySelectorAll<HTMLElement>(':scope > [role="tab"]'));
      const values = renderedKey.split('|');
      const widths: Record<string, number> = {};
      tabEls.forEach((el, idx) => {
        if (values[idx] !== undefined) widths[values[idx]] = el.getBoundingClientRect().width;
      });
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      const containerWidth = list.clientWidth;
      setMetrics((prev) => {
        const merged = { ...prev.widths, ...widths };
        const unchanged = prev.gap === gap
          && prev.containerWidth === containerWidth
          && Object.keys(merged).length === Object.keys(prev.widths).length
          && Object.keys(merged).every((k) => Math.abs((prev.widths[k] ?? -1) - merged[k]) < 0.5);
        return unchanged ? prev : { widths: merged, gap, containerWidth };
      });
    };

    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.querySelectorAll(':scope > [role="tab"]').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [renderedKey]);

  return (
    <Tabs.List ref={listRef} {...props} style={{ flexWrap: 'nowrap', ...props.style }}>
      {visible.map((item) => cloneElement(item, { key: item.props.value }))}
      {overflow.length > 0 && (
        <Menu position="bottom-end" withinPortal>
          <Menu.Target>
            <Button variant="subtle" color="gray" size="compact-sm" rightSection={<IconChevronDown size={14} />} style={{ marginLeft: 'auto', flexShrink: 0 }}>
              {messages.overflowTabs.more(overflow.length)}
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            {overflow.map((item) => (
              <Menu.Item
                key={item.props.value}
                leftSection={item.props.leftSection}
                rightSection={item.props.rightSection}
                disabled={item.props.disabled}
                onClick={() => ctx.onChange(item.props.value)}
              >
                {item.props.children}
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
      )}
    </Tabs.List>
  );
}
