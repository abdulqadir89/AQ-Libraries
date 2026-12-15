import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Loader, Paper, Text, UnstyledButton } from '@mantine/core';
import type { TagItem, TagMarker } from '../types';

export type TagSuggestionEntry =
  | { kind: 'marker'; marker: TagMarker; linkable: boolean }
  | { kind: 'result'; item: TagItem; href: string; typeLabel: string; linkable: boolean }
  | { kind: 'hint'; text: string };

export interface TagSuggestionListProps {
  entries: TagSuggestionEntry[];
  heading: string;
  linkBadge: string;
  mentionOnlyHint?: string;
  trigger: string;
  loading: boolean;
  loadingText: string;
  onSelect: (entry: TagSuggestionEntry, mentionOnly: boolean) => void;
}

export interface TagSuggestionListHandle {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

export const TagSuggestionList = forwardRef<TagSuggestionListHandle, TagSuggestionListProps>(
  function TagSuggestionList({ entries, heading, linkBadge, mentionOnlyHint, trigger, loading, loadingText, onSelect }, ref) {
    const [selected, setSelected] = useState(0);
    const itemRefs = useRef(new Map<number, HTMLElement>());
    const scrollToSelected = useRef(false);

    useEffect(() => setSelected(0), [entries]);

    useEffect(() => {
      if (!scrollToSelected.current) return;
      scrollToSelected.current = false;
      itemRefs.current.get(selected)?.scrollIntoView({ block: 'nearest' });
    }, [selected]);

    const selectable = entries.map((entry, index) => (entry.kind === 'hint' ? -1 : index)).filter((index) => index >= 0);

    useImperativeHandle(ref, () => ({
      onKeyDown: (event) => {
        if (entries.length === 0) return false;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          if (selectable.length === 0) return false;
          const position = Math.max(selectable.indexOf(selected), 0);
          const next = event.key === 'ArrowDown'
            ? (position + 1) % selectable.length
            : (position - 1 + selectable.length) % selectable.length;
          scrollToSelected.current = true;
          setSelected(selectable[next]);
          return true;
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          const entry = entries[selected];
          if (!entry || entry.kind === 'hint') return false;
          onSelect(entry, event.shiftKey);
          return true;
        }
        return false;
      },
    }), [entries, selected, selectable, onSelect]);

    if (entries.length === 0) return null;

    return (
      <Paper shadow="md" withBorder p={4} style={{ minWidth: 240, maxWidth: 420, maxHeight: 280, overflowY: 'auto' }}>
        <Text size="xs" c="dimmed" px={8} py={2}>{heading}</Text>
        {mentionOnlyHint && <Text size="xs" c="dimmed" px={8} pb={2}>{mentionOnlyHint}</Text>}
        {loading && (
          <Text size="xs" c="dimmed" px={8} py={2}>
            <Loader size={10} mr={6} />
            {loadingText}
          </Text>
        )}
        {entries.map((entry, index) => {
          if (entry.kind === 'hint') {
            return <Text key={`hint-${index}`} size="sm" c="dimmed" px={8} py={4}>{entry.text}</Text>;
          }
          const label = entry.kind === 'marker' ? entry.marker.label : entry.item.label;
          const key = entry.kind === 'marker' ? `marker-${entry.marker.marker}` : `${entry.item.entityType}-${entry.item.id}`;
          return (
            <UnstyledButton
              key={key}
              ref={(node: HTMLButtonElement | null) => {
                if (node) itemRefs.current.set(index, node);
                else itemRefs.current.delete(index);
              }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => onSelect(entry, event.shiftKey)}
              onMouseEnter={() => setSelected(index)}
              style={{
                display: 'block',
                width: '100%',
                padding: '4px 8px',
                borderRadius: 4,
                background: index === selected ? 'var(--mantine-color-default-hover)' : undefined,
              }}
            >
              <Text size="sm" truncate>{label}</Text>
              <Text size="xs" c="dimmed">
                {entry.kind === 'marker' ? `${trigger}${entry.marker.marker}` : entry.typeLabel}
                {entry.linkable ? ` · ${linkBadge}` : ''}
              </Text>
            </UnstyledButton>
          );
        })}
      </Paper>
    );
  },
);
