import { mergeAttributes } from '@tiptap/core';
import type { Editor } from '@tiptap/core';
import { ReactRenderer } from '@tiptap/react';
import { Mention } from '@tiptap/extension-mention';
import type { SuggestionOptions, SuggestionProps } from '@tiptap/suggestion';
import { PluginKey } from '@tiptap/pm/state';
import type { EditorTagsConfig, TagLink, TagMarker } from '../types';
import { TagSuggestionList } from './TagSuggestionList';
import type { TagSuggestionEntry, TagSuggestionListHandle, TagSuggestionListProps } from './TagSuggestionList';

export const ENTITY_TAG_NODE = 'entityTag';

// The Mention extension types the selected item as its own node attributes; ours is a TagSuggestionEntry.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SelectedEntry = any;
type TagSuggestionProps = SuggestionProps<TagSuggestionEntry, SelectedEntry>;

const MENTION_CHAR = '@';
const LINK_CHAR = '+';
const SEARCH_DELAY_MS = 250;
const MIN_TERM_LENGTH = 2;

export interface EntityTagMessages {
  mentionHeading: string;
  linkHeading: string;
  searchHint: string;
  noResults: string;
  searching: string;
}

interface EntityTagOptions {
  tags: EditorTagsConfig;
  messages: EntityTagMessages;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
  });
}

function idFromHref(href: string | null): string | null {
  if (!href) return null;
  return href.split(/[?#]/)[0].split('/').filter(Boolean).pop() ?? null;
}

async function resolveEntries(
  char: string,
  query: string,
  tags: EditorTagsConfig,
  messages: EntityTagMessages,
  signal: AbortSignal,
): Promise<TagSuggestionEntry[]> {
  if (query.startsWith(' ')) return [];

  const isLink = char === LINK_CHAR;
  const markers: TagMarker[] = isLink
    ? tags.markers.filter((m) => tags.linkTypes?.includes(m.entityType))
    : tags.markers;
  const lower = query.toLowerCase();

  const chosen = markers
    .filter((m) => lower.startsWith(`${m.marker} `))
    .sort((a, b) => b.marker.length - a.marker.length)[0];

  if (chosen) {
    const term = query.slice(chosen.marker.length + 1).trim();
    if (term.length < MIN_TERM_LENGTH) {
      return [{ kind: 'hint', text: messages.searchHint.replace('{label}', chosen.label) }];
    }

    await wait(SEARCH_DELAY_MS, signal);
    if (signal.aborted) return [];

    const found = await tags.search(chosen.entityType, term, signal);
    const entries: TagSuggestionEntry[] = [];
    for (const item of found) {
      const href = tags.hrefFor(item);
      if (href) entries.push({ kind: 'result', item, href, typeLabel: chosen.label });
    }
    return entries.length > 0 ? entries : [{ kind: 'hint', text: messages.noResults }];
  }

  if (lower.includes(' ')) return [];

  return markers
    .filter((m) => m.marker.startsWith(lower) || m.label.toLowerCase().includes(lower))
    .map((marker) => ({ kind: 'marker', marker }));
}

function buildSuggestion(char: string, options: () => EntityTagOptions): Omit<SuggestionOptions<TagSuggestionEntry, SelectedEntry>, 'editor'> {
  const kind = char === LINK_CHAR ? 'link' : 'mention';

  return {
    char,
    pluginKey: new PluginKey(`entityTag-${kind}`),
    allowSpaces: true,
    items: ({ query, signal }) => {
      const { tags, messages } = options();
      return resolveEntries(char, query, tags, messages, signal);
    },
    command: ({ editor, range, props: selected }) => {
      const props = selected as TagSuggestionEntry;
      if (props.kind === 'marker') {
        editor.chain().focus().insertContentAt(range, `${char}${props.marker.marker} `).run();
        return;
      }
      if (props.kind === 'result') {
        editor
          .chain()
          .focus()
          .insertContentAt(range, [
            {
              type: ENTITY_TAG_NODE,
              attrs: {
                id: props.item.id,
                label: props.item.label,
                entityType: props.item.entityType,
                kind,
                href: props.href,
              },
            },
            { type: 'text', text: ' ' },
          ])
          .run();
      }
    },
    render: () => {
      let component: ReactRenderer<TagSuggestionListHandle, TagSuggestionListProps> | null = null;
      let unmount: (() => void) | undefined;

      const toListProps = (props: TagSuggestionProps): TagSuggestionListProps => {
        const { messages } = options();
        return {
          entries: props.items,
          heading: kind === 'link' ? messages.linkHeading : messages.mentionHeading,
          trigger: char,
          loading: props.loading,
          loadingText: messages.searching,
          onSelect: (entry) => props.command(entry),
        };
      };

      return {
        onStart: (props) => {
          component = new ReactRenderer(TagSuggestionList, { props: toListProps(props), editor: props.editor });
          component.element.style.zIndex = '10000';
          unmount = props.mount(component.element);
        },
        onUpdate: (props) => {
          component?.updateProps(toListProps(props));
        },
        onKeyDown: ({ event }) => component?.ref?.onKeyDown(event) ?? false,
        onExit: () => {
          unmount?.();
          component?.destroy();
          component = null;
          unmount = undefined;
        },
      };
    },
  };
}

/** Without `tags` the node still parses and renders existing tags, so editing a text never strips them; only the pickers are off. */
// RULE RCT-29
export function createEntityTagExtension(tags: EditorTagsConfig | undefined, messages: EntityTagMessages) {
  const options = () => ({ tags: tags as EditorTagsConfig, messages });
  const suggestions = tags ? [buildSuggestion(MENTION_CHAR, options), buildSuggestion(LINK_CHAR, options)] : [];

  return Mention.extend({
    name: ENTITY_TAG_NODE,
    priority: 1100,

    addAttributes() {
      return {
        id: { default: null, rendered: false },
        label: { default: null, rendered: false },
        entityType: { default: null, rendered: false },
        kind: { default: 'mention', rendered: false },
        href: { default: null, rendered: false },
        mentionSuggestionChar: { default: MENTION_CHAR, rendered: false },
      };
    },

    parseHTML() {
      const getAttrs = (kind: 'mention' | 'link') => (element: HTMLElement | string) => {
        if (typeof element === 'string') return false;
        const href = element.getAttribute('href');
        const id = idFromHref(href);
        if (!id) return false;
        return {
          id,
          href,
          kind,
          entityType: element.getAttribute('title'),
          label: (element.textContent ?? '').replace(/^[@+]/, ''),
        };
      };
      return [
        { tag: 'a[data-type="entity-mention"]', priority: 1100, getAttrs: getAttrs('mention') },
        { tag: 'a[data-type="entity-link"]', priority: 1100, getAttrs: getAttrs('link') },
      ];
    },

    renderHTML({ node, HTMLAttributes }) {
      const isLink = node.attrs.kind === 'link';
      return [
        'a',
        mergeAttributes(HTMLAttributes, {
          'data-type': isLink ? 'entity-link' : 'entity-mention',
          href: node.attrs.href,
          title: node.attrs.entityType ?? undefined,
        }),
        `${isLink ? LINK_CHAR : MENTION_CHAR}${node.attrs.label ?? ''}`,
      ];
    },

    renderText({ node }) {
      return `${node.attrs.kind === 'link' ? LINK_CHAR : MENTION_CHAR}${node.attrs.label ?? ''}`;
    },

    addProseMirrorPlugins() {
      return tags ? (this.parent?.() ?? []) : [];
    },
  }).configure({ suggestions });
}

export function collectTagLinks(editor: Editor): TagLink[] {
  const found = new Map<string, TagLink>();
  editor.state.doc.descendants((node) => {
    if (node.type.name === ENTITY_TAG_NODE && node.attrs.kind === 'link' && node.attrs.entityType && node.attrs.id) {
      found.set(`${node.attrs.entityType}:${node.attrs.id}`, { entityType: node.attrs.entityType, entityId: node.attrs.id });
    }
  });
  return [...found.values()];
}
