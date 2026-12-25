import type { ReactNode } from 'react';
import type { GridColumnLayout } from './columnLayout';

export interface DataGridColumn<T = Record<string, unknown>> {
  key: string;
  title: string;
  dataIndex: keyof T;
  cardRole?: 'title' | 'details';
  type?: 'string' | 'number' | 'date' | 'daterange' | 'boolean' | 'enum' | 'markdown' | 'lookup';
  width?: number | string;
  minWidth?: number; // Minimum width in pixels (default: 100)
  maxWidth?: number; // Maximum width in pixels
  // Marks this column as the one that absorbs all leftover container width (or shrink
  // pressure), clamped by its own minWidth/maxWidth. At most one column per grid should
  // set this. Every other column — including Actions and the selection checkbox — stays
  // pinned at its own width regardless of container size. Default false/unset: the table
  // simply sits at its natural total width and scrolls horizontally when needed.
  primary?: boolean;
  // Column hidden by default unless the user has toggled it visible via the column
  // show/hide menu (per-gridId override persisted in localStorage).
  defaultHidden?: boolean;
  sortable?: boolean;
  filterable?: boolean;
  // Property the filter conditions of this column use, when it differs from `key` (e.g. 'Tags.Id' for a list column).
  filterPath?: string;
  // Property the sort uses, when it differs from `dataIndex` (e.g. the start of a date-range object).
  sortPath?: string;
  // The column holds several values per row (a list): its filter offers any / all / none of the chosen values.
  multiValued?: boolean;
  // RULE RCT-12
  // ADR-004: a method, not a property, so a callback typed for its own cell value is accepted
  render?(value: unknown, record: T, index: number): ReactNode;
  align?: 'left' | 'center' | 'right';
  // For enum columns - provide the enum options
  enumOptions?: Array<{ value: string | number | boolean | null; label: string }>;
  // For lookup columns - a CRUD-backed entity filtered via its own async Select component
  lookupConfig?: LookupFilterConfig;
}

// Renders the entity-specific picker (e.g. wraps an XSelect component) for a 'lookup' column filter
export interface LookupFilterRenderProps {
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
}

export interface LookupFilterConfig {
  renderSelect: (props: LookupFilterRenderProps) => ReactNode;
  // Soft cap on selected values to keep the filter expression within safe URL length (default 15)
  maxValues?: number;
}

export interface FilterBuilderHostProps {
  opened: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export type FilterBuilderHost = (props: FilterBuilderHostProps) => ReactNode;

export interface ActionButton<T = Record<string, unknown>> {
  key: string;
  label: string;
  icon?: ReactNode;
  color?: string;
  variant?: 'filled' | 'outline' | 'light' | 'subtle' | 'default';
  onClick?: (record: T) => void;
  href?: string | ((record: T) => string);
  visible?: (record: T) => boolean;
  disabled?: (record: T) => boolean;
  // Key that runs this action on the focused row, e.g. 'shift+A' or 'mod+Enter'. Wins over the grid and app-wide maps; false = none.
  // Table grid only (CardDataGrid ignores it), and only while the action's button is shown for that row.
  hotkey?: string | false;
}

// Keys a grid answers to. Row keys work while a row has focus; create, refresh and search work anywhere on the page.
export type GridHotkeyName =
  | 'prevRow' | 'nextRow' | 'prevCard' | 'nextCard' | 'firstRow' | 'lastRow' | 'prevPage' | 'nextPage'
  | 'open' | 'select' | 'selectAll'
  | 'overview' | 'details' | 'edit' | 'delete' | 'filter'
  | 'create' | 'refresh' | 'search' | 'help';

// A value is a combo like 'alt+N', 'mod+A' (mod = Ctrl, or Cmd on a Mac), 'Delete' or 'Space'; false turns the key off.
export type GridHotkeyMap = Partial<Record<GridHotkeyName, string | false>>;

export interface BulkAction<T = unknown> {
  key: string;
  label: string;
  icon?: ReactNode;
  color?: string;
  // `selectedRows` holds the selected rows from every page the grid has shown, not only the current one.
  onClick: (selectedKeys: string[], selectedRows: T[]) => void;
  // For an action that opens a dialog: the grid keeps the selection, so cancelling loses nothing. The app clears it when the work is done.
  keepSelection?: boolean;
  confirm?: {
    title: string;
    content: string;
  };
}

// Grid mode configurations
export type GridMode = 'view' | 'action' | 'special';

export interface SpecialModeButtonConfig {
  visible?: boolean;
  disabled?: boolean;
}

export interface SpecialModeConfig {
  overview?: SpecialModeButtonConfig;
  details?: SpecialModeButtonConfig;
  edit?: SpecialModeButtonConfig;
  delete?: SpecialModeButtonConfig;
  create?: SpecialModeButtonConfig;
  search?: { enabled?: boolean };
  filter?: { enabled?: boolean };
}

export interface PaginationConfig {
  current: number;
  pageSize: number;
  total: number;
  showSizeChanger?: boolean;
  pageSizeOptions?: number[];
}

export interface FilterConfig {
  component: ReactNode;
  title?: string;
  width?: number;
}

export interface FormConfig {
  createComponent?: ReactNode;
  editComponent?: ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  width?: number;
  height?: number;
}

export interface DataGridInitialState {
  searchText?: string;
  sortExpression?: string;
  // The whole filter as one expression (RCT-6).
  filterExpression?: string;
}

export interface DataGridStateSnapshot {
  searchText: string;
  sortExpression: string;
  filterExpression: string;
  page?: number;
  pageSize?: number;
}

export interface DataGridProps<T = Record<string, unknown>> {
  // Grid identification
  gridId?: string;

  // Column order and visibility kept by the host app (for example in the user's preferences). When
  // onColumnLayoutChange is given the grid is controlled: the columns menu becomes a drag-to-order list and
  // nothing is stored in the browser. Only the columns passed in `columns` are affected.
  columnLayout?: GridColumnLayout;
  onColumnLayoutChange?: (layout: GridColumnLayout) => void;
  onColumnLayoutReset?: () => void;

  // Seeds the search text, sort and column filters on mount (restoring a previous view).
  // The consumer seeds its own query state from the same source; the grid does not re-emit them.
  initialState?: DataGridInitialState;
  // Fires on mount and whenever search (debounced), sort, column filters or pagination change.
  onStateChange?: (state: DataGridStateSnapshot) => void;

  // Data and loading
  data: T[];
  loading?: boolean;
  
  // Columns configuration
  columns: DataGridColumn<T>[];
  
  // Grid mode configuration
  mode?: GridMode;
  specialModeConfig?: SpecialModeConfig;
  
  // Actions configuration
  actions?: ActionButton<T>[];
  showActions?: boolean;
  actionsWidth?: number;
  
  // Pagination
  pagination?: PaginationConfig;
  onPageChange?: (page: number, pageSize: number) => void;
  
  // Search
  searchable?: boolean;
  searchPlaceholder?: string;
  onSearch?: (searchText: string) => void;
  toolbarRightSection?: ReactNode;
  
  // Refresh
  refreshable?: boolean;
  onRefresh?: () => void;
  
  // Filter
  filterConfig?: FilterConfig;
  // Fires with the whole filter as one expression whenever it changes (RCT-6).
  onFilterExpressionChange?: (filterExpression: string) => void;
  // Shows the Filter and Sort buttons, the active-filter chips and the filter builder (needs onFilterExpressionChange).
  advancedFilter?: boolean;
  // Renders the builder in the consuming app's own modal or drawer; defaults to a Mantine modal.
  filterBuilderHost?: FilterBuilderHost;
  
  // Sorting
  sortable?: boolean;
  onSortChange?: (sortExpression: string) => void;
  
  // CRUD Actions - emit events to parent instead of showing dialogs
  onCreate?: () => void;
  createButtonText?: string; // Customizable create button text (default: 'Create')
  createButtonIcon?: ReactNode; // Customizable create button icon (default: IconPlus)
  onEdit?: (record: T) => void;
  editHref?: (record: T) => string;
  onView?: (record: T) => void;
  viewHref?: (record: T) => string;
  onDetails?: (record: T) => void; // New separate details action
  detailsHref?: (record: T) => string;
  
  // Delete confirmation
  onDelete?: (record: T) => void | Promise<void>;
  deleteConfirmTitle?: string;
  deleteConfirmContent?: string;
  // Fallback error toast shown if onDelete throws/rejects and the consumer hasn't
  // already handled the error itself (see suppressDefaultDeleteErrorToast).
  deleteErrorMessage?: string;
  // Set true if the consumer's onDelete already shows its own error toast, to avoid
  // a duplicate toast when it also happens to re-throw.
  suppressDefaultDeleteErrorToast?: boolean;
  
  // Table settings
  striped?: boolean;
  highlightOnHover?: boolean;
  withBorder?: boolean;
  withColumnBorders?: boolean;
  
  // Selection
  selectable?: boolean;
  selectedRows?: string[];
  onSelectionChange?: (selectedRowKeys: string[]) => void;
  rowKey?: keyof T | ((record: T) => string);

  // Bulk actions (shown in toolbar when records are selected)
  bulkActions?: BulkAction<T>[];

  // Controls whether action buttons render as icon-only or icon+label
  actionButtonStyle?: 'icon' | 'text';

  // Customizable empty-state message (default: 'No data available'); shown only when no search or filter is active
  emptyStateText?: string;
  // Shown under the empty-state message when no search or filter is active, e.g. a create button
  emptyStateAction?: ReactNode;

  // Keyboard keys for this grid, merged over the app-wide AQGridHotkeysProvider and the defaults. false turns every key off.
  hotkeys?: GridHotkeyMap | false;
}

export type GridViewMode = 'table' | 'card';

export interface DataGridToolbarConfig {
  showSearch?: boolean;
  showCreate?: boolean;
  showRefresh?: boolean;
  showOptions?: boolean;
}

export interface CardImageConfig<T = Record<string, unknown>> {
  dataIndex?: keyof T;
  height?: number;
  fit?: 'cover' | 'contain' | 'fill' | 'none' | 'scale-down';
  alt?: string;
  render?: (record: T, index: number) => ReactNode;
}

export interface CardLayoutConfig {
  base?: number;
  xs?: number;
  sm?: number;
  md?: number;
  lg?: number;
  xl?: number;
}

export interface CardDataGridProps<T = Record<string, unknown>> {
  gridId?: string;
  data: T[];
  loading?: boolean;
  columns: DataGridColumn<T>[];
  pagination?: PaginationConfig;
  onPageChange?: (page: number, pageSize: number) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  onSearch?: (searchText: string) => void;
  toolbarRightSection?: ReactNode;
  refreshable?: boolean;
  onRefresh?: () => void;
  sortable?: boolean;
  onSortChange?: (sortExpression: string) => void;
  onCreate?: () => void;
  createButtonText?: string;
  createButtonIcon?: ReactNode;
  selectable?: boolean;
  selectedRows?: string[];
  onSelectionChange?: (selectedRowKeys: string[]) => void;
  rowKey?: keyof T | ((record: T) => string);
  initialFilterConditions?: FilterCondition[];
  initialFilterOperator?: LogicalOperator;
  initialSortConditions?: SortCondition[];
  // Search text the grid starts with.
  initialSearchText?: string;
  onFilterExpressionChange?: (filterExpression: string) => void;
  // Uses the table grid's Filter and Sort buttons, chips and builder instead of the Options dialog (needs onFilterExpressionChange).
  advancedFilter?: boolean;
  // Renders the builder in the consuming app's own modal or drawer; defaults to a Mantine modal.
  filterBuilderHost?: FilterBuilderHost;
  // Filter expression the grid starts with (advancedFilter only).
  initialFilterExpression?: string;
  toolbarConfig?: DataGridToolbarConfig;
  cardLayout?: CardLayoutConfig;
  cardImage?: CardImageConfig<T>;
  cardTitle?: (record: T, index: number) => ReactNode;
  cardSubtitle?: (record: T, index: number) => ReactNode;
  renderCard?: (record: T, index: number) => ReactNode;
  emptyStateText?: string;
  emptyStateAction?: ReactNode;

  // Card-specific interaction
  onCardClick?: (record: T) => void;
  cardHref?: (record: T) => string;

  // Bulk actions (shown in toolbar when records are selected)
  bulkActions?: BulkAction<T>[];

  // Keyboard keys for this grid, merged over the app-wide AQGridHotkeysProvider and the defaults. false turns every key off.
  hotkeys?: GridHotkeyMap | false;
}

export interface DataGridSwitchProps {
  value: GridViewMode;
  onChange: (value: GridViewMode) => void;
  tableLabel?: string;
  cardLabel?: string;
}

export interface DataGridViewSwitcherProps<T = Record<string, unknown>> {
  viewMode: GridViewMode;
  onViewModeChange: (value: GridViewMode) => void;
  showSwitch?: boolean;
  switchTableLabel?: string;
  switchCardLabel?: string;
  tableProps: DataGridProps<T>;
  cardProps?: Partial<CardDataGridProps<T>>;
}

export interface DataGridState {
  searchText: string;
  selectedRows: string[];
  showFilter: boolean;
}

// Filter condition for building filter expressions
export interface FilterCondition {
  property: string;
  operator: FilterOperator;
  value: unknown;
  secondValue?: unknown; // For between operations
}

export type FilterOperator = 
  | 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte'
  | 'contains' | 'notcontains' | 'startswith' | 'endswith'
  | 'isnull' | 'isnotnull'
  | 'in' | 'notin'
  | 'between' | 'notbetween'
  // Builder-only: expands to one 'eq' per value inside an 'and' group.
  | 'hasall';

export type LogicalOperator = 'and' | 'or';

// Filter group for complex filtering
export interface FilterGroup {
  conditions: FilterCondition[];
  groups?: FilterGroup[];
  operator: LogicalOperator;
  // The whole group is inverted: !(...)
  negated?: boolean;
}

// Sort condition
export interface SortCondition {
  property: string;
  direction: 'asc' | 'desc';
  priority?: number;
}
