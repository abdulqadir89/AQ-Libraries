import { useMemo, type ReactNode } from 'react';
import { ActionIcon, Box, Button, Checkbox, Group, Popover, Stack, Text, Tooltip } from '@mantine/core';
import { IconGripVertical, IconSettings } from '@tabler/icons-react';
import { DragDropContext, Draggable, Droppable, type DropResult } from '@hello-pangea/dnd';
import { useAQLocale } from '../locale';
import { orderByLayout, type TabsLayout } from './TabsLayout';

export interface CustomizableTab {
  value: string;
  label: ReactNode;
  icon?: ReactNode;
}

export interface TabsCustomizerProps {
  tabs: CustomizableTab[];
  layout?: TabsLayout;
  onChange: (layout: TabsLayout) => void;
  onReset: () => void;
  disabled?: boolean;
}

/**
 * Popover to hide tabs and drag them into order. Pair with OverflowTabsList through its
 * `actions` and `layout` props. Imported from its own path so the main entry never loads
 * @hello-pangea/dnd.
 */
export function TabsCustomizer({ tabs, layout, onChange, onReset, disabled }: TabsCustomizerProps) {
  const { messages } = useAQLocale();
  const ordered = useMemo(() => orderByLayout(tabs, layout, (t) => t.value), [tabs, layout]);
  const hidden = useMemo(() => new Set(layout?.hidden ?? []), [layout]);

  const commit = (nextOrder: string[], nextHidden: Set<string>) =>
    onChange({ order: nextOrder, hidden: tabs.map((t) => t.value).filter((v) => nextHidden.has(v)) });

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    const values = ordered.map((t) => t.value);
    const [moved] = values.splice(result.source.index, 1);
    values.splice(result.destination.index, 0, moved);
    commit(values, hidden);
  };

  const toggle = (value: string) => {
    const next = new Set(hidden);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    commit(ordered.map((t) => t.value), next);
  };

  return (
    <Popover position="bottom-end" shadow="md" withinPortal>
      <Popover.Target>
        <Tooltip label={messages.overflowTabs.customize} withArrow>
          <ActionIcon variant="subtle" color="gray" aria-label={messages.overflowTabs.customize} disabled={disabled}>
            <IconSettings size={16} />
          </ActionIcon>
        </Tooltip>
      </Popover.Target>
      <Popover.Dropdown p="xs" miw={260}>
        <Stack gap="xs">
          <Text size="sm" fw={600}>{messages.overflowTabs.customize}</Text>
          <DragDropContext onDragEnd={handleDragEnd}>
            <Droppable droppableId="tabs-customizer">
              {(dropProvided) => (
                <Box ref={dropProvided.innerRef} {...dropProvided.droppableProps} style={{ maxHeight: 360, overflowY: 'auto' }}>
                  {ordered.map((tab, index) => (
                    <Draggable key={tab.value} draggableId={`tab-${tab.value}`} index={index}>
                      {(dragProvided, snapshot) => (
                        <Group
                          ref={dragProvided.innerRef}
                          {...dragProvided.draggableProps}
                          gap="xs"
                          wrap="nowrap"
                          py={4}
                          px={4}
                          bg={snapshot.isDragging ? 'var(--mantine-color-body)' : undefined}
                          style={{
                            ...dragProvided.draggableProps.style,
                            borderRadius: 'var(--mantine-radius-sm)',
                            boxShadow: snapshot.isDragging ? 'var(--mantine-shadow-sm)' : undefined,
                          }}
                        >
                          <Box
                            {...dragProvided.dragHandleProps}
                            aria-label={messages.overflowTabs.dragTab(typeof tab.label === 'string' ? tab.label : tab.value)}
                            style={{ cursor: 'grab', display: 'flex' }}
                          >
                            <IconGripVertical size={16} />
                          </Box>
                          <Checkbox
                            size="xs"
                            checked={!hidden.has(tab.value)}
                            onChange={() => toggle(tab.value)}
                            label={(
                              <Group gap={6} wrap="nowrap">
                                {tab.icon}
                                <span>{tab.label}</span>
                              </Group>
                            )}
                          />
                        </Group>
                      )}
                    </Draggable>
                  ))}
                  {dropProvided.placeholder}
                </Box>
              )}
            </Droppable>
          </DragDropContext>
          <Button variant="subtle" color="gray" size="compact-sm" onClick={() => onReset()} disabled={!layout}>
            {messages.overflowTabs.reset}
          </Button>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
