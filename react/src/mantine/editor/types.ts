import type { Editor } from '@tiptap/core';

export interface AttachmentRef {
  id?: string;
  fileName: string;
  contentType: string;
  size: number;
  url: string;
}

/** One kind of record a user can tag, picked by typing its marker word after the trigger (for example `@asset`). */
export interface TagMarker {
  /** Lowercase word typed after the trigger, no spaces (for example `asset`). */
  marker: string;
  /** Name shown in the marker list (for example `Asset`). */
  label: string;
  /** Record type the search uses (for example `Asset`). */
  entityType: string;
  /** Type of the records the search returns when it differs from `entityType` (a subset such as documents among assets). */
  linkType?: string;
}

export interface TagItem {
  entityType: string;
  id: string;
  label: string;
  /** Id of the record that hosts this one, for records whose details page needs it. */
  parentId?: string;
}

/** A link tag the text currently holds; the host decides what a link does when it saves. */
export interface TagLink {
  entityType: string;
  entityId: string;
}

export interface EditorTagsConfig {
  markers: TagMarker[];
  /** Record types a tag turns into a link (the host adds the relation on save). Any other picked record is only a mention. */
  linkTypes?: string[];
  /** When true, Shift+Enter or Shift+click on a linkable record inserts a mention only. Off by default. */
  allowMentionOnly?: boolean;
  /** Searches one record type; called only once a marker is chosen and the term has two characters. */
  search: (entityType: string, term: string, signal: AbortSignal) => Promise<TagItem[]>;
  /** Details-page address of a tagged record; `null` drops the result from the list. */
  hrefFor: (item: TagItem) => string | null;
}

export interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  /** Persistence format for `value`/`onChange` and content loading. Defaults to 'html'. */
  contentFormat?: 'html' | 'markdown';
  label?: string;
  description?: string;
  placeholder?: string;
  error?: string;
  required?: boolean;
  minHeight?: number;
  /** Fixed height of the editing area; content scrolls inside. Overrides `minHeight`. */
  height?: number;
  /** Renders the content without toolbar and blocks editing. */
  readOnly?: boolean;
  /** Called once the underlying Tiptap editor exists, for commands the component does not wrap (e.g. insertContent, selection). */
  onEditorReady?: (editor: Editor) => void;
  /** Called when the selection changes; `hasSelection` is true for a non-empty range. */
  onSelectionChange?: (hasSelection: boolean) => void;
  /** Omit to disable inline image/file upload buttons (e.g. when no attachment entity backs this content). */
  onUploadFile?: (file: File) => Promise<AttachmentRef>;
  /** Required only when onUploadFile is provided, to render authenticated image previews. */
  fetchAuthenticated?: (url: string) => Promise<Response>;
  /** Enables tagging records with `@`: a record whose type is in `tags.linkTypes` becomes a link, any other a mention. Only for HTML content; omit to switch tagging off. */
  tags?: EditorTagsConfig;
  /** Called with the link tags the text holds whenever it changes (only when `tags` is set). */
  onLinksChange?: (links: TagLink[]) => void;
  onError: (err: unknown) => void;
}
