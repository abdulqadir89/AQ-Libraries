import { Box, Button, Checkbox, Group, Popover, Stack, Text, ActionIcon } from '@mantine/core';
import { IconColumns, IconGripVertical } from '@tabler/icons-react';
import { DragDropContext, Draggable, Droppable, type DropResult } from '@hello-pangea/dnd';
import { useAQLocale } from '../locale';
import { moveItem } from '../../utils/LayoutOrder';

export interface CustomizableColumn {
  key: string;
  title: string;
  primary?: boolean;
}

export interface ColumnsCustomizerProps {
  // Columns in their current order.
  columns: CustomizableColumn[];
  visibleKeys: Set<string>;
  canReset: boolean;
  onChange: (orderedKeys: string[], visibleKeys: Set<string>) => void;
  onReset: () => void;
}

/**
 * Popover to hide columns and drag them into order. Loaded lazily by DataGrid, only for a grid that is given a
 * column layout, so the optional drag-and-drop package is not needed by any other grid.
 */
export function ColumnsCustomizer({ columns, visibleKeys, canReset, onChange, onReset }: ColumnsCustomizerProps) {
  const { messages } = useAQLocale();
  const m = messages.dataGrid;

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    onChange(moveItem(columns.map((c) => c.key), result.source.index, result.destination.index), visibleKeys);
  };

  const toggle = (key: string) => {
    const next = new Set(visibleKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(columns.map((c) => c.key), next);
  };

  return (
    <Popover position="bottom-end" shadow="md" withinPortal>
      <Popover.Target>
        <ActionIcon variant="light" size="lg" title={m.customizeColumns} aria-label={m.customizeColumns}>
          <IconColumns size={18} />
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown p="xs" miw={260}>
        <Stack gap="xs">
          <Text size="sm" fw={600}>{m.customizeColumns}</Text>
          <DragDropContext onDragEnd={handleDragEnd}>
            <Droppable droppableId="columns-customizer">
              {(dropProvided) => (
                <Box ref={dropProvided.innerRef} {...dropProvided.droppableProps} style={{ maxHeight: 360, overflowY: 'auto' }}>
                  {columns.map((column, index) => {
                    const visible = visibleKeys.has(column.key);
                    const locked = column.primary || (visible && visibleKeys.size === 1);
                    return (
                      <Draggable key={column.key} draggableId={`column-${column.key}`} index={index}>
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
                              aria-label={m.dragColumn(column.title)}
                              style={{ cursor: 'grab', display: 'flex' }}
                            >
                              <IconGripVertical size={16} />
                            </Box>
                            <Checkbox
                              size="xs"
                              checked={visible}
                              disabled={locked}
                              title={column.primary ? m.primaryColumnLocked : undefined}
                              onChange={() => toggle(column.key)}
                              label={column.title}
                            />
                          </Group>
                        )}
                      </Draggable>
                    );
                  })}
                  {dropProvided.placeholder}
                </Box>
              )}
            </Droppable>
          </DragDropContext>
          <Button variant="subtle" color="gray" size="compact-sm" onClick={onReset} disabled={!canReset}>
            {m.resetColumns}
          </Button>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
