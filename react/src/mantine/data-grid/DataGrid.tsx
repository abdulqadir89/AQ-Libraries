import { lazy, Suspense, useState, useCallback, useEffect, useMemo, useRef } from 'react';
import styles from './DataGrid.module.css';
import type { ChangeEvent, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import {
  Table,
  ScrollArea,
  Group,
  TextInput,
  ActionIcon,
  Button,
  Menu,
  Pagination,
  Select,
  Text,
  Checkbox,
  Flex,
  Box,
  Modal,
  Badge,
  Indicator,
  Paper,
  LoadingOverlay,
  UnstyledButton,
  Stack,
} from '@mantine/core';
import { useDebouncedValue, useMediaQuery, useResizeObserver } from '@mantine/hooks';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { ColumnFilter } from './ColumnFilter';
import type { ColumnFilterRef } from './ColumnFilter';
import { ColumnVisibilityStorage } from './columnVisibilityStorage';
import { applyColumnLayout, buildColumnLayout, isColumnVisibleInLayout } from './columnLayout';
import { useAQLocale } from '../locale';
import { useGridHotkeys } from './GridHotkeysProvider';
import { GridShortcutsDialog } from './GridShortcutsDialog';
import { MODIFIER_KEYS, findDuplicateHotkeys, formatHotkey, isBuiltInActionHotkey, isProduction, isRowControl, isTextEntry, markGridActive, matchesHotkey, matchesWithNewTab, pageKeyNames, rowKeyNames, useIsMac } from './gridHotkeys';
import { usePageKeys, usePendingPageFocus } from './useGridKeyboard';
import { useKnownRows } from './useKnownRows';
import { FilterBuilderPanel } from './FilterBuilder';
import { FilterChips } from './FilterChips';
import {
  applySlice,
  columnPath,
  columnSortPath,
  conditionToText,
  countConditions,
  emptyGroup,
  textToCondition,
  parseFilter,
  pruneFilter,
  serializeFilter,
  sliceAsGroup,
  sliceForColumn,
} from './filterTree';
import {
  IconSearch,
  IconRefresh,
  IconPlus,
  IconEdit,
  IconTrash,
  IconEye,
  IconChevronDown,
  IconChevronUp,
  IconSelector,
  IconListDetails,
  IconFilterOff,
  IconStack2,
  IconX,
  IconColumns,
  IconFilter,
  IconArrowsSort,
} from '@tabler/icons-react';
import type {
  BulkAction,
  DataGridProps,
  DataGridState,
  DataGridColumn,
  ActionButton,
  SortCondition,
  FilterGroup,
  FilterBuilderHost,
  SpecialModeConfig,
  SpecialModeButtonConfig,
} from './DataGrid.types';

const ColumnsCustomizer = lazy(() => import('./ColumnsCustomizer').then(module => ({ default: module.ColumnsCustomizer })));

export function DataGrid<T extends object>({
  gridId,
  columnLayout,
  onColumnLayoutChange,
  onColumnLayoutReset,
  initialState,
  onStateChange,
  data = [],
  loading = false,
  columns = [],
  mode = 'action',
  specialModeConfig,
  actions,
  showActions = true,
  actionsWidth,
  pagination,
  onPageChange,
  searchable = true,
  searchPlaceholder,
  onSearch,
  toolbarRightSection,
  refreshable = true,
  onRefresh,
  sortable = true,
  onSortChange,
  onCreate,
  createButtonText,
  createButtonIcon,
  onEdit,
  editHref,
  onView,
  viewHref,
  onDetails,
  detailsHref,
  onDelete,
  deleteConfirmTitle,
  deleteConfirmContent,
  deleteErrorMessage,
  suppressDefaultDeleteErrorToast = false,
  striped = true,
  highlightOnHover = true,
  withBorder = true,
  withColumnBorders = false,
  selectable = false,
  selectedRows,
  onSelectionChange,
  rowKey = 'id' as keyof T,
  onFilterExpressionChange,
  advancedFilter = false,
  filterBuilderHost,
  bulkActions,
  actionButtonStyle = 'icon',
  emptyStateText,
  emptyStateAction,
  hotkeys,
}: DataGridProps<T>) {
  const { messages: aqMessages } = useAQLocale();
  const gridKeys = useGridHotkeys(hotkeys);
  const m = aqMessages.dataGrid;
  const resolvedSearchPlaceholder = searchPlaceholder ?? m.searchPlaceholder;
  const resolvedCreateButtonText = createButtonText ?? m.create;
  const resolvedDeleteConfirmTitle = deleteConfirmTitle ?? m.deleteConfirmTitle;
  const resolvedDeleteConfirmContent = deleteConfirmContent ?? m.deleteConfirmContent;
  const resolvedEmptyStateText = emptyStateText ?? m.noData;
  const [state, setState] = useState<DataGridState>(() => ({
    searchText: initialState?.searchText ?? '',
    selectedRows: selectedRows || [],
    showFilter: false,
  }));

  // The whole filter lives here as one tree (RCT-6); the column popovers and the builder are views over it.
  // RULE RCT-5
  // ADR-002: one expression as the grid state, popovers and builder as views over it
  const [filter, setFilter] = useState<FilterGroup>(() =>
    parseFilter(initialState?.filterExpression ?? '')
  );
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderTab, setBuilderTab] = useState<'filter' | 'sort'>('filter');

  // Column filter refs for reset functionality
  const columnFilterRefs = useRef<Record<string, ColumnFilterRef | null>>({});

  // Sync selectedRows prop with internal state — only when the consumer actually controls
  // selection (passes selectedRows). In uncontrolled usage, selection is owned entirely by
  // internal state; syncing against an undefined/default prop would stomp every selection.
  useEffect(() => {
    if (selectedRows === undefined) return;
    setState(prev => {
      if (JSON.stringify(prev.selectedRows) !== JSON.stringify(selectedRows)) {
        return { ...prev, selectedRows };
      }
      return prev;
    });
  }, [selectedRows]);

  // Determine button visibility based on mode
  const getButtonConfig = (buttonKey: string) => {
    switch (mode) {
      case 'view':
        // In view mode: only overview and details visible
        return {
          overview: { visible: true, disabled: false },
          details: { visible: true, disabled: false },
          edit: { visible: false, disabled: false },
          delete: { visible: false, disabled: false },
          create: { visible: false, disabled: false },
        }[buttonKey] || { visible: false, disabled: false };

      case 'action':
        // In action mode: all buttons visible
        return { visible: true, disabled: false };

      case 'special': {
        // In special mode: use specialModeConfig
        // RULE RCT-28
        const config = specialModeConfig?.[buttonKey as keyof SpecialModeConfig] as SpecialModeButtonConfig | undefined;
        if (config) {
          return {
            visible: config.visible !== false,
            disabled: config.disabled || false
          };
        }
        return { visible: true, disabled: false };
      }

      default:
        return { visible: true, disabled: false };
    }
  };

  // Default action buttons with mode-aware visibility
  const defaultActions: ActionButton<T>[] = [
    {
      key: 'overview',
      label: m.overview,
      icon: <IconEye size={18} />,
      color: 'blue',
      variant: 'light',
      onClick: onView ? (record) => onView(record) : undefined,
      href: viewHref,
      visible: () => {
        const config = getButtonConfig('overview');
        return config.visible && (!!onView || !!viewHref);
      },
      disabled: () => getButtonConfig('overview').disabled,
    },
    {
      key: 'details',
      label: m.details,
      icon: <IconListDetails size={18} />,
      color: 'cyan',
      variant: 'light',
      onClick: onDetails ? (record) => onDetails(record) : undefined,
      href: detailsHref,
      visible: () => {
        const config = getButtonConfig('details');
        return config.visible && (!!onDetails || !!detailsHref);
      },
      disabled: () => getButtonConfig('details').disabled,
    },
    {
      key: 'edit',
      label: m.edit,
      icon: <IconEdit size={18} />,
      color: 'orange',
      variant: 'light',
      onClick: onEdit ? (record) => onEdit(record) : undefined,
      href: editHref,
      visible: () => {
        const config = getButtonConfig('edit');
        return config.visible && (!!onEdit || !!editHref);
      },
      disabled: () => getButtonConfig('edit').disabled,
    },
    {
      key: 'delete',
      label: m.delete,
      icon: <IconTrash size={18} />,
      color: 'red',
      variant: 'light',
      onClick: (record) => {
        modals.openConfirmModal({
          title: resolvedDeleteConfirmTitle,
          children: <Text size="sm">{resolvedDeleteConfirmContent}</Text>,
          labels: { confirm: m.delete, cancel: m.cancel },
          confirmProps: { color: 'red' },
          onConfirm: async () => {
            try {
              await onDelete?.(record);
            } catch (error) {
              if (!suppressDefaultDeleteErrorToast) {
                notifications.show({
                  title: m.deleteErrorTitle,
                  message: deleteErrorMessage ?? m.deleteErrorMessage,
                  color: 'red',
                });
              }
              // Swallow after showing the toast — this is the top of the call stack
              // for this action, and re-throwing here would surface as an unhandled
              // rejection through Mantine's modal lifecycle for no benefit.
            }
          },
        });
      },
      visible: () => {
        const config = getButtonConfig('delete');
        return config.visible && !!onDelete;
      },
      disabled: () => getButtonConfig('delete').disabled,
    },
  ];

  const finalActions = actions ? [...defaultActions, ...actions] : defaultActions;

  const searchShown = searchable && (mode !== 'special' || specialModeConfig?.search?.enabled !== false);

  // Indexed like finalActions, because a custom action may reuse a built-in action's key.
  const actionHotkeys: Array<string | false> = finalActions.map((action, index) => {
    const builtIn = index < defaultActions.length && isBuiltInActionHotkey(action.key) ? gridKeys[action.key] : undefined;
    return hotkeys === false ? false : action.hotkey ?? builtIn ?? false;
  });
  const actionIndexes = new Map(finalActions.map((action, index) => [action, index]));
  const hotkeyOf = (action: ActionButton<T>) => actionHotkeys[actionIndexes.get(action) ?? -1];

  const isMac = useIsMac();
  // RULE RCT-2
  const withHotkey = (label: string, combo: string | false | undefined) =>
    combo ? `${label} (${formatHotkey(combo, isMac, m.hotkeyKeys)})` : label;

  // Static view of which actions are shown — evaluated without a record, so per-row `visible()`
  // overrides (rare, row-data-dependent) are assumed visible here; this matches the precision the
  // previous flat default had.
  const liveActions = finalActions.map(action => {
    try {
      return !action.visible || !!action.visible({} as T);
    } catch {
      return true;
    }
  });
  const visibleActionCount = liveActions.filter(Boolean).length;

  // An action disabled for every row (special mode, a fixed `disabled`) does nothing when its key is pressed, so the shortcuts dialog leaves it out.
  // Only the built-in actions are judged: their disabled state comes from the mode, not from the row; a custom action's may depend on the row.
  const isDisabledStatically = (action: ActionButton<T>, index: number) =>
    index < defaultActions.length && getButtonConfig(action.key).disabled;

  // Two keys that can act at the same time on one combination are reported while building: the row keys and the keys of shown
  // actions share a scope, and so do create, refresh and search. The check only runs when its inputs change.
  const conflictInputs = [actionHotkeys.join('\u0001'), liveActions.join(), selectable, advancedFilter, !!onCreate, refreshable, searchShown].join('|');
  useEffect(() => {
    if (isProduction) return;
    const rowNames = rowKeyNames({ selectable, advancedFilter });
    const pageNames = pageKeyNames({ create: !!onCreate, refresh: refreshable, search: searchShown });

    const rowEntries: Array<[string, string | false | undefined]> = rowNames.map(name => [name, gridKeys[name]]);
    finalActions.forEach((action, index) => {
      if (liveActions[index]) rowEntries.push([`action "${action.key}"`, actionHotkeys[index]]);
    });
    const conflicts = [
      ...findDuplicateHotkeys(rowEntries),
      ...findDuplicateHotkeys(pageNames.map((name): [string, string | false | undefined] => [name, gridKeys[name]])),
    ];
    if (conflicts.length > 0) console.warn(`DataGrid hotkey conflict: ${conflicts.join('; ')}`);
  }, [gridKeys, conflictInputs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Icon ActionIcon (size="md") is 36px, Group gap="xs" is 10px, plus ~24px of cell
  // padding — computed so grids with fewer/more buttons than the old flat 120px default
  // don't render an actions column with empty space or cramped/wrapping buttons.
  // Width is computed for at least 2 icons' worth of space even when only 1 action is
  // visible, since the "Actions" header label itself needs that much room — a single
  // icon's width alone clips/wraps the header text (e.g. a lone Delete-only grid).
  const actionsWidthColumnCount = Math.max(visibleActionCount, 2);
  const computedActionsWidth = visibleActionCount > 0
    ? actionsWidthColumnCount * 36 + (actionsWidthColumnCount - 1) * 10 + 24
    : 0;
  const resolvedActionsWidth = actionsWidth ?? computedActionsWidth;
  const hasActionsColumn = showActions && finalActions.length > 0;

  // Column visibility — defaults come from each column's `defaultHidden`, overridden by
  // whatever the user has toggled (persisted per-gridId in localStorage). Only stores
  // overrides, so a later change to `defaultHidden` in code still applies to untouched columns.
  // A grid given onColumnLayoutChange is controlled instead: order and visibility come from `columnLayout`.
  const layoutControlled = onColumnLayoutChange !== undefined;
  const columnSignatureForVisibility = columns.map(c => c.key).join(',');
  const [columnVisibilityOverrides, setColumnVisibilityOverrides] = useState<Record<string, boolean>>(
    () => (gridId && !layoutControlled ? ColumnVisibilityStorage.get(gridId) ?? {} : {})
  );

  useEffect(() => {
    if (layoutControlled) return;
    setColumnVisibilityOverrides(gridId ? ColumnVisibilityStorage.get(gridId) ?? {} : {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridId, columnSignatureForVisibility]);

  const layoutColumns = useMemo(
    () => (layoutControlled ? applyColumnLayout(columns, columnLayout) : columns),
    [layoutControlled, columns, columnLayout]
  );

  const isColumnVisible = useCallback((column: DataGridColumn<T>): boolean => {
    if (layoutControlled) return isColumnVisibleInLayout(column, columnLayout);
    const override = columnVisibilityOverrides[column.key];
    if (override !== undefined) return override;
    return !column.defaultHidden;
  }, [layoutControlled, columnLayout, columnVisibilityOverrides]);

  const filteredColumns = layoutColumns.filter(isColumnVisible);
  const visibleColumns = layoutControlled && filteredColumns.length === 0 ? layoutColumns : filteredColumns;

  const toggleColumnVisibility = useCallback((column: DataGridColumn<T>) => {
    if (column.primary) return; // primary column absorbs layout width — never hideable

    setColumnVisibilityOverrides(prev => {
      const currentlyVisible = prev[column.key] !== undefined ? prev[column.key] : !column.defaultHidden;
      const nextVisibleCount = columns.filter(c =>
        c.key === column.key ? !currentlyVisible : isColumnVisible(c)
      ).length;
      if (currentlyVisible && nextVisibleCount === 0) return prev; // keep at least 1 column visible

      const next = { ...prev, [column.key]: !currentlyVisible };
      if (gridId) ColumnVisibilityStorage.set(gridId, next);
      return next;
    });
  }, [columns, gridId, isColumnVisible]);

  const handleColumnLayoutChange = useCallback((orderedKeys: string[], visibleKeys: Set<string>) => {
    const byKey = new Map(columns.map(c => [c.key, c]));
    const ordered = orderedKeys.map(key => byKey.get(key)).filter((c): c is DataGridColumn<T> => c !== undefined);
    onColumnLayoutChange?.(buildColumnLayout(ordered, visibleKeys));
  }, [columns, onColumnLayoutChange]);

  // Sorting state
  const [sortConditions, setSortConditions] = useState<SortCondition[]>(() =>
    (initialState?.sortExpression ?? '')
      .split(';')
      .filter(Boolean)
      .map((part, priority) => {
        const [property, direction] = part.split(',');
        return { property, direction: direction === 'desc' ? 'desc' as const : 'asc' as const, priority };
      })
  );

  // Column widths state (for resizing)
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});

  // Columns the user has manually dragged to a specific width — once resized, a column
  // is never recalculated again (stays exactly where the user left it).
  const manuallyResizedKeys = useRef<Set<string>>(new Set());

  // Measures the scrollable table container so the primary column can fill/fit it.
  const [scrollAreaRef, scrollAreaRect] = useResizeObserver();

  // Resizing state
  const resizingColumn = useRef<{ key: string; startX: number; startWidth: number } | null>(null);

  const calculateDynamicWidth = useCallback((column: DataGridColumn<T>): number => {
    const DEFAULT_MIN_WIDTH = 100;
    const PADDING = 40;
    const CHAR_WIDTH = 8;
    // Header cell also renders a sort icon (14px + 4px gap, only when column.sortable
    // AND the grid-level `sortable` prop both hold — matches the render condition below
    // exactly) and a filter ActionIcon (30px + 10px "xs" gap, when filterable !== false).
    // The old heuristic only measured title text width, so headers with both icons
    // regularly computed a width narrower than their actual rendered content and wrapped
    // onto two lines even though there was room to fit on one.
    const SORT_ICON_WIDTH = (column.sortable && sortable) ? 14 + 4 : 0;
    const FILTER_ICON_WIDTH = column.filterable !== false ? 30 + 10 : 0;

    let width = column.minWidth || DEFAULT_MIN_WIDTH;
    width = Math.max(width, column.title.length * CHAR_WIDTH + PADDING + SORT_ICON_WIDTH + FILTER_ICON_WIDTH);

    if (column.maxWidth) {
      width = Math.min(width, column.maxWidth);
    }

    return Math.round(width);
  }, [sortable]);

  // The selection checkbox is rendered inside the first visible column (not as its own
  // column), so that column carries the checkbox width + Group gap="xs" on top of its content.
  const CHECKBOX_GUTTER = 16 + 10;
  const firstVisibleKey = visibleColumns[0]?.key;

  const baseWidthFor = useCallback((column: DataGridColumn<T>): number => {
    const gutter = selectable && column.key === firstVisibleKey ? CHECKBOX_GUTTER : 0;
    if (column.width) {
      const explicit = typeof column.width === 'number' ? column.width : parseInt(String(column.width), 10);
      return explicit + gutter;
    }
    return calculateDynamicWidth(column) + gutter;
  }, [calculateDynamicWidth, selectable, firstVisibleKey]);

  // At most one column should be marked `primary` — it alone absorbs leftover container
  // width (or shrink pressure), clamped by its own minWidth/maxWidth. Every other column
  // (including Actions and the selection checkbox) stays pinned at its own fixed width,
  // never redistributed. If no column is primary, the table simply sits at its natural
  // total width and scrolls horizontally when the container is narrower.
  const applyPrimaryColumnSizing = useCallback((
    baseWidths: Record<string, number>,
    containerWidth: number,
  ): Record<string, number> => {
    const primary = visibleColumns.find(c => c.primary && !manuallyResizedKeys.current.has(c.key));
    if (!primary || containerWidth <= 0) return baseWidths;

    const otherColumnsWidth = visibleColumns
      .filter(c => c.key !== primary.key)
      .reduce((sum, c) => sum + (baseWidths[c.key] ?? 0), 0);
    const actionsReserve = hasActionsColumn ? resolvedActionsWidth : 0;
    const fixedWidth = otherColumnsWidth + actionsReserve;

    // Reserve a couple of px for the table's own border (withTableBorder/withColumnBorders)
    // which sits inside the measured container box — rounding down (never up) here
    // guarantees the computed total never exceeds the container by even 1px, so a table
    // that exactly fits never shows a phantom horizontal scrollbar.
    const BORDER_SAFETY_MARGIN = 4;
    let primaryWidth = containerWidth - fixedWidth - BORDER_SAFETY_MARGIN;
    // Never shrink below what the header itself needs (title + sort/filter icons + checkbox
    // gutter, honouring minWidth) — when the other columns already fill the container the
    // table scrolls horizontally instead of squeezing the primary column to nothing.
    const gutter = selectable && primary.key === firstVisibleKey ? CHECKBOX_GUTTER : 0;
    primaryWidth = Math.max(primaryWidth, calculateDynamicWidth(primary) + gutter);
    if (primary.maxWidth != null) primaryWidth = Math.min(primaryWidth, primary.maxWidth);

    return { ...baseWidths, [primary.key]: Math.floor(primaryWidth) };
  }, [visibleColumns, hasActionsColumn, resolvedActionsWidth, calculateDynamicWidth, selectable, firstVisibleKey]);

  // Initialize column widths
  // Use a stable signature (key + explicit width + primary flag) to avoid recalculating
  // on every parent render when `columns` is defined inline (new reference each render).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const columnSignature = columns.map(c => `${c.key}:${c.width ?? ''}:${c.primary ? 1 : 0}`).join(',')
    + '|' + visibleColumns.map(c => c.key).join(',') + '|' + (selectable ? 1 : 0);

  useEffect(() => {
    const baseWidths: Record<string, number> = {};
    columns.forEach(column => { baseWidths[column.key] = baseWidthFor(column); });

    manuallyResizedKeys.current.clear();
    setColumnWidths(
      scrollAreaRect.width > 0 ? applyPrimaryColumnSizing(baseWidths, scrollAreaRect.width) : baseWidths
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columnSignature]);

  // Re-run primary-column sizing when the container is resized (e.g. narrower viewport,
  // sidebar collapse/expand, zoom change) without disturbing manually-resized columns.
  useEffect(() => {
    if (scrollAreaRect.width <= 0) return;

    setColumnWidths(prev => {
      const baseWidths: Record<string, number> = { ...prev };
      columns.forEach(column => {
        if (manuallyResizedKeys.current.has(column.key)) return;
        baseWidths[column.key] = baseWidthFor(column);
      });
      return applyPrimaryColumnSizing(baseWidths, scrollAreaRect.width);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollAreaRect.width]);

  const columnsRef = useRef(columns);
  useEffect(() => { columnsRef.current = columns; });

  // Handle column resize move
  const handleResizeMove = useCallback((e: MouseEvent) => {
    if (!resizingColumn.current) return;
    
    const { key, startX, startWidth } = resizingColumn.current;
    const diff = e.clientX - startX;
    const column = columnsRef.current.find(col => col.key === key);

    if (!column) return;

    manuallyResizedKeys.current.add(key);

    let newWidth = startWidth + diff;
    
    // Apply minWidth constraint (default 100px)
    const minWidth = column.minWidth || 100;
    newWidth = Math.max(newWidth, minWidth);
    
    // Apply maxWidth constraint if specified
    if (column.maxWidth) {
      newWidth = Math.min(newWidth, column.maxWidth);
    }
    
    setColumnWidths(prev => ({
      ...prev,
      [key]: newWidth,
    }));
  }, []);

  // Handle column resize end
  const handleResizeEnd = useCallback(() => {
    resizingColumn.current = null;
    document.removeEventListener('mousemove', handleResizeMove);
    document.removeEventListener('mouseup', handleResizeEnd);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }, [handleResizeMove]);

  // Handle column resize start
  const handleResizeStart = useCallback((
    e: React.MouseEvent,
    column: DataGridColumn<T>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    
    resizingColumn.current = {
      key: column.key,
      startX: e.clientX,
      startWidth: columnWidths[column.key] || 100,
    };
    
    document.addEventListener('mousemove', handleResizeMove);
    document.addEventListener('mouseup', handleResizeEnd);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, [columnWidths, handleResizeMove, handleResizeEnd]);

  // Cleanup resize listeners on unmount
  useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', handleResizeMove);
      document.removeEventListener('mouseup', handleResizeEnd);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [handleResizeMove, handleResizeEnd]);

  // State for search debouncing
  const [debouncedSearchText] = useDebouncedValue(state.searchText, 500);

  const lastSentSearch = useRef(initialState?.searchText ?? '');

  const onSearchRef = useRef(onSearch);
  useEffect(() => { onSearchRef.current = onSearch; });

  // RULE RCT-27
  const sendSearch = useCallback((text: string) => {
    lastSentSearch.current = text;
    onSearchRef.current?.(text);
  }, []);

  const handleSearch = useCallback((value: string) => {
    setState(prev => ({ ...prev, searchText: value }));
  }, []);

  const handleClearSearch = useCallback(() => {
    setState(prev => ({ ...prev, searchText: '' }));
    sendSearch('');
  }, [sendSearch]);

  const handleKeyDown = useCallback((event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      sendSearch(state.searchText);
    }
  }, [state.searchText, sendSearch]);

  // Text typed in the box is sent once typing pauses; text already sent (Enter, the clear button) is not sent again.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (state.searchText !== lastSentSearch.current) sendSearch(state.searchText);
    }, 500);
    return () => clearTimeout(timer);
  }, [state.searchText, sendSearch]);

  const onStateChangeRef = useRef(onStateChange);
  useEffect(() => { onStateChangeRef.current = onStateChange; });

  const currentSortExpression = [...sortConditions]
    .sort((a, b) => (a.priority || 0) - (b.priority || 0))
    .map(sort => `${sort.property},${sort.direction}`)
    .join(';');

  const filterExpression = serializeFilter(filter);

  useEffect(() => {
    onStateChangeRef.current?.({
      searchText: debouncedSearchText,
      sortExpression: currentSortExpression,
      filterExpression,
      page: pagination?.current,
      pageSize: pagination?.pageSize,
    });
  }, [debouncedSearchText, currentSortExpression, filterExpression, pagination?.current, pagination?.pageSize]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRefresh = useCallback(() => {
    onRefresh?.();
  }, [onRefresh]);

  const onFilterExpressionChangeRef = useRef(onFilterExpressionChange);
  useEffect(() => {
    onFilterExpressionChangeRef.current = onFilterExpressionChange;
  });

  const commitFilter = useCallback((next: FilterGroup) => {
    setFilter(next);
    onFilterExpressionChangeRef.current?.(serializeFilter(next));
  }, []);

  // Handle reset filters
  const handleResetFilters = useCallback(() => {
    commitFilter(emptyGroup());
  }, [commitFilter]);

  // Check if there are active filters
  const filterCount = countConditions(filter);
  const hasActiveFilters = filterCount > 0;
  const hasActiveSearch = state.searchText.trim() !== '';
  const handleClearSearchAndFilters = () => {
    if (hasActiveSearch) handleClearSearch();
    if (hasActiveFilters) handleResetFilters();
  };

  // Get row key
  const getRowKey = useCallback((record: T): string => {
    if (typeof rowKey === 'function') {
      return rowKey(record);
    }
    return String(record[rowKey]);
  }, [rowKey]);
  const getKnownRows = useKnownRows(data, getRowKey);

  // Handle selection
  const handleRowSelection = useCallback((rowKey: string, checked: boolean) => {
    const newSelection = checked
      ? [...state.selectedRows, rowKey]
      : state.selectedRows.filter(key => key !== rowKey);
    
    setState(prev => ({ ...prev, selectedRows: newSelection }));
    onSelectionChange?.(newSelection);
  }, [state.selectedRows, onSelectionChange]);

  // Handle sorting
  const handleSort = useCallback((column: string) => {
    if (!sortable || !onSortChange) return;

    const existingSort = sortConditions.find(sort => sort.property === column);
    let newSortConditions: SortCondition[];

    if (existingSort) {
      if (existingSort.direction === 'asc') {
        newSortConditions = sortConditions.map(sort =>
          sort.property === column
            ? { ...sort, direction: 'desc' as const }
            : sort
        );
      } else {
        newSortConditions = sortConditions.filter(sort => sort.property !== column);
      }
    } else {
      const newSort: SortCondition = {
        property: column,
        direction: 'asc',
        priority: sortConditions.length,
      };
      newSortConditions = [...sortConditions, newSort];
    }

    setSortConditions(newSortConditions);
    
    // Build sort expression for backend
    const sortExpression = newSortConditions.length > 0 
      ? newSortConditions
          .sort((a, b) => (a.priority || 0) - (b.priority || 0))
          .map(sort => `${sort.property},${sort.direction}`)
          .join(';')
      : '';
    
    onSortChange(sortExpression);
  }, [sortConditions, sortable, onSortChange]);

  // The popover reports one column's filter; the grid swaps that slice of the whole filter.
  const handleApplyFilter = (column: DataGridColumn<T>, expression: string) => {
    let replacement: FilterGroup | null;
    if (column.multiValued) {
      replacement = parseFilter(expression);
    } else {
      const condition = textToCondition(expression);
      replacement = condition ? { conditions: [condition], groups: [], operator: 'and' } : null;
    }
    commitFilter(applySlice(filter, columnPath(column), replacement));
  };

  const handleClearFilter = (column: DataGridColumn<T>) => {
    commitFilter(applySlice(filter, columnPath(column), null));
  };

  const openBuilder = (tab: 'filter' | 'sort') => {
    setBuilderTab(tab);
    setBuilderOpen(true);
  };

  const canSortInBuilder = sortable && !!onSortChange;

  const handleBuilderApply = (nextFilter: FilterGroup, nextSort: SortCondition[]) => {
    // RULE RCT-8
    // Written out and read back, so builder-only shorthands (has all of) become the plain conditions every view reads.
    commitFilter(parseFilter(serializeFilter(pruneFilter(nextFilter))));
    if (canSortInBuilder) {
      const ordered = nextSort.map((sort, priority) => ({ ...sort, priority }));
      setSortConditions(ordered);
      onSortChange?.(ordered.map(sort => `${sort.property},${sort.direction}`).join(';'));
    }
    setBuilderOpen(false);
  };

  const renderBuilderHost: FilterBuilderHost = filterBuilderHost ?? (({ opened, onClose, title, children }) => (
    <Modal opened={opened} onClose={onClose} title={title} size="xl">{children}</Modal>
  ));

  const handleFilterOpen = useCallback((columnKey: string) => {
    // Close all other filters when this one opens
    Object.entries(columnFilterRefs.current).forEach(([key, ref]) => {
      if (key !== columnKey && ref) {
        ref.close();
      }
    });
  }, []);

  // Get sort icon for column
  const getSortIcon = useCallback((column: string) => {
    const sort = sortConditions.find(s => s.property === column);
    if (!sort) return <IconSelector size={14} />;
    return sort.direction === 'asc' 
      ? <IconChevronUp size={14} /> 
      : <IconChevronDown size={14} />;
  }, [sortConditions]);

  // Handle select all — union/subtract only current page to preserve cross-page selections
  const handleSelectAll = useCallback((checked: boolean) => {
    const currentPageKeys = data.map(record => getRowKey(record));
    const newSelection = checked
      ? [...new Set([...state.selectedRows, ...currentPageKeys])]
      : state.selectedRows.filter(key => !currentPageKeys.includes(key));

    setState(prev => ({ ...prev, selectedRows: newSelection }));
    onSelectionChange?.(newSelection);
  }, [data, state.selectedRows, onSelectionChange, getRowKey]);

  // Handle bulk action execution
  const handleBulkAction = useCallback((action: BulkAction<T>) => {
    const execute = () => {
      action.onClick(state.selectedRows, getKnownRows(state.selectedRows));
      // RULE RCT-35
      if (action.keepSelection) return;
      setState(prev => ({ ...prev, selectedRows: [] }));
      onSelectionChange?.([]);
    };

    if (action.confirm) {
      modals.openConfirmModal({
        title: action.confirm.title,
        children: <Text size="sm">{action.confirm.content}</Text>,
        labels: { confirm: m.confirm, cancel: m.cancel },
        confirmProps: { color: action.color || 'blue' },
        onConfirm: execute,
      });
    } else {
      execute();
    }
  }, [state.selectedRows, getKnownRows, onSelectionChange, m.confirm, m.cancel]);

  // Render action buttons
  const renderActions = useCallback((record: T) => {
    const visibleActions = finalActions.filter(action =>
      !action.visible || action.visible(record)
    );

    if (visibleActions.length === 0) return null;

    return (
      <Group gap="xs" justify="center">
        {visibleActions.map(action => {
          const resolvedHref = typeof action.href === 'function' ? action.href(record) : action.href;
          const isDisabled = action.disabled?.(record);

          // icon mode: always render ActionIcon (requires action.icon to exist)
          if (actionButtonStyle === 'icon' && action.icon) {
            return resolvedHref ? (
              <ActionIcon
                key={action.key}
                component="a"
                href={resolvedHref}
                size="md"
                variant={action.variant || 'light'}
                color={action.color || 'gray'}
                disabled={isDisabled}
                data-action-index={actionIndexes.get(action)}
                title={withHotkey(action.label, hotkeyOf(action))}
                onClick={action.onClick ? () => action.onClick!(record) : undefined}
              >
                {action.icon}
              </ActionIcon>
            ) : (
              <ActionIcon
                key={action.key}
                size="md"
                variant={action.variant || 'light'}
                color={action.color || 'gray'}
                disabled={isDisabled}
                data-action-index={actionIndexes.get(action)}
                onClick={() => action.onClick?.(record)}
                title={withHotkey(action.label, hotkeyOf(action))}
              >
                {action.icon}
              </ActionIcon>
            );
          }

          // text mode (or icon mode without icon): render Button with label
          return resolvedHref ? (
            <Button
              key={action.key}
              component="a"
              href={resolvedHref}
              size="compact-xs"
              variant={action.variant || 'light'}
              color={action.color || 'gray'}
              disabled={isDisabled}
              data-action-index={actionIndexes.get(action)}
              title={hotkeyOf(action) ? withHotkey(action.label, hotkeyOf(action)) : undefined}
              leftSection={action.icon}
              onClick={action.onClick ? () => action.onClick!(record) : undefined}
            >
              {action.label}
            </Button>
          ) : (
            <Button
              key={action.key}
              size="compact-xs"
              variant={action.variant || 'light'}
              color={action.color || 'gray'}
              disabled={isDisabled}
              data-action-index={actionIndexes.get(action)}
              title={hotkeyOf(action) ? withHotkey(action.label, hotkeyOf(action)) : undefined}
              leftSection={action.icon}
              onClick={() => action.onClick?.(record)}
            >
              {action.label}
            </Button>
          );
        })}
      </Group>
    );
  }, [finalActions]);

  // Render cell content
  const renderCellContent = useCallback((
    column: DataGridColumn<T>, 
    record: T, 
    index: number
  ) => {
    if (column.render) {
      return column.render(record[column.dataIndex], record, index);
    }

    if (column.type === 'markdown') {
      const value = record[column.dataIndex] as { html?: string } | null | undefined;
      const html = value?.html ?? '';
      return (
        <Box
          className={styles.markdownCell}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }

    const rawValue = record[column.dataIndex];
    return rawValue == null ? '' : String(rawValue);
  }, []);

  // Keyboard: one row is tabbable (roving focus) and the arrow keys move focus between rows.
  const keyboardEnabled = Object.values(gridKeys).some(Boolean) || actionHotkeys.some(Boolean);
  const rootRef = useRef<HTMLDivElement>(null);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [activeRowKey, setActiveRowKey] = useState<string | null>(null);
  const activeRowIndex = Math.max(0, activeRowKey === null ? 0 : data.findIndex(record => getRowKey(record) === activeRowKey));

  const focusRow = (index: number) => {
    const record = data[index];
    if (!record) return;
    setActiveRowKey(getRowKey(record));
    tbodyRef.current?.querySelector<HTMLElement>(`tr[data-row-index="${index}"]`)?.focus();
  };

  const { goToPage, cancelPendingFocus } = usePendingPageFocus({ data, loading, pagination, onPageChange, getRowKey, focusItem: focusRow });

  // Runs the row's own rendered button, so a hotkey does exactly what a click does (confirm dialog, link, disabled state).
  // Mantine marks a disabled button or link with data-disabled, whatever the element. A link action asked for in a new tab is opened as one.
  const clickRowAction = (row: HTMLElement, actionIndex: number, inNewTab = false): boolean => {
    const element = Array.from(row.querySelectorAll<HTMLElement>('[data-action-index]')).find(el => el.dataset.actionIndex === String(actionIndex));
    if (!element || element.hasAttribute('disabled') || element.hasAttribute('data-disabled') || element.getAttribute('aria-disabled') === 'true') return false;
    if (inNewTab && element instanceof HTMLAnchorElement && element.href) window.open(element.href, '_blank', 'noopener,noreferrer');
    else element.click();
    return true;
  };

  const handleRowKeyDown = (event: ReactKeyboardEvent<HTMLTableRowElement>, key: string, index: number, isSelected: boolean) => {
    if (!keyboardEnabled || event.defaultPrevented || event.nativeEvent.isComposing) return;
    // Tapping a modifier while the next page loads must not cancel the focus that is waiting for it.
    if (!MODIFIER_KEYS.has(event.key)) cancelPendingFocus();
    // A dialog or menu an action renders inside the row bubbles its keys here through React, not through the DOM.
    if (!event.currentTarget.contains(event.target as Node)) return;
    const onRow = event.target === event.currentTarget;
    // A widget in a cell (radio group, slider, select) keeps its own arrow keys; only the row, its checkbox and its buttons navigate.
    if (!onRow && (isTextEntry(event.target) || !isRowControl(event.target))) return;
    const native = event.nativeEvent;
    const pressed = (combo: string | false | undefined) => matchesHotkey(native, combo);

    // A key the grid cannot act on is left to the browser, so the page still scrolls.
    // RULE RCT-21
    if (pressed(gridKeys.nextRow)) {
      if (index < data.length - 1) { event.preventDefault(); focusRow(index + 1); }
      else if (goToPage(1, 'first')) event.preventDefault();
      return;
    }
    if (pressed(gridKeys.prevRow)) {
      if (index > 0) { event.preventDefault(); focusRow(index - 1); }
      else if (goToPage(-1, 'last')) event.preventDefault();
      return;
    }
    if (pressed(gridKeys.firstRow)) {
      if (index > 0) { event.preventDefault(); focusRow(0); }
      return;
    }
    if (pressed(gridKeys.lastRow)) {
      if (index < data.length - 1) { event.preventDefault(); focusRow(data.length - 1); }
      return;
    }
    if (pressed(gridKeys.nextPage)) {
      if (goToPage(1, 'first')) event.preventDefault();
      return;
    }
    if (pressed(gridKeys.prevPage)) {
      if (goToPage(-1, 'first')) event.preventDefault();
      return;
    }

    // Space, Enter and letters keep their native meaning on a checkbox, button or link inside the row.
    if (!onRow) return;
    // Holding a key must not run an action again and again (a held Delete would stack confirmations).
    if (event.repeat) return;

    if (selectable && pressed(gridKeys.select)) {
      event.preventDefault();
      handleRowSelection(key, !isSelected);
      return;
    }
    if (selectable && pressed(gridKeys.selectAll)) {
      event.preventDefault();
      handleSelectAll(!data.every(record => state.selectedRows.includes(getRowKey(record))));
      return;
    }
    if (advancedFilter && pressed(gridKeys.filter)) { event.preventDefault(); openBuilder('filter'); return; }

    for (let actionIndex = 0; actionIndex < finalActions.length; actionIndex++) {
      if (pressed(actionHotkeys[actionIndex]) && clickRowAction(event.currentTarget, actionIndex)) {
        event.preventDefault();
        return;
      }
    }
    // Enter runs the first of Details, Overview and Edit that is shown and enabled, and with none shown it is left to the browser.
    // With Ctrl (Cmd on a Mac) held, a link action opens in a new tab.
    const opensInNewTab = matchesWithNewTab(native, gridKeys.open);
    if (pressed(gridKeys.open) || opensInNewTab) {
      for (const name of ['details', 'overview', 'edit']) {
        const actionIndex = defaultActions.findIndex(action => action.key === name);
        if (actionIndex >= 0 && clickRowAction(event.currentTarget, actionIndex, opensInNewTab)) { event.preventDefault(); return; }
      }
    }
  };

  // Create, refresh and search answer anywhere on the page, but never while typing, in a dialog or menu, or in another grid.
  const createConfig = getButtonConfig('create');
  const canCreate = keyboardEnabled && !loading && !!onCreate && createConfig.visible && !createConfig.disabled && !!gridKeys.create;
  const canRefresh = keyboardEnabled && !loading && refreshable && !!gridKeys.refresh;
  const canSearch = keyboardEnabled && searchShown && !!gridKeys.search;
  const canHelp = keyboardEnabled && !!gridKeys.help;
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const pageKeyCombos = usePageKeys({ enabled: keyboardEnabled, rootRef, searchInputRef, keys: gridKeys, canCreate, canRefresh, canSearch, canHelp, onCreate, onRefresh: handleRefresh, onHelp: () => setShortcutsOpen(true) });

  // Table rows
  const rows = data.map((record, index) => {
    const key = getRowKey(record);
    const isSelected = state.selectedRows.includes(key);

    return (
      <Table.Tr
        key={key}
        bg={isSelected ? 'var(--mantine-color-blue-light)' : undefined}
        data-row-index={index}
        className={keyboardEnabled ? styles.focusableRow : undefined}
        tabIndex={keyboardEnabled ? (index === activeRowIndex ? 0 : -1) : undefined}
        onFocus={keyboardEnabled ? () => setActiveRowKey(key) : undefined}
        onKeyDown={keyboardEnabled ? (event: ReactKeyboardEvent<HTMLTableRowElement>) => handleRowKeyDown(event, key, index, isSelected) : undefined}
      >
        {visibleColumns.map((column, colIndex) => (
          <Table.Td
            key={String(column.key)}
            style={{
              width: columnWidths[column.key] || column.width,
              textAlign: column.align || 'left'
            }}
          >
            {selectable && colIndex === 0 ? (
              <Group gap="xs" wrap="nowrap">
                <Checkbox
                  size="xs"
                  checked={isSelected}
                  onChange={(event: ChangeEvent<HTMLInputElement>) => handleRowSelection(key, event.currentTarget.checked)}
                />
                {renderCellContent(column, record, index)}
              </Group>
            ) : (
              renderCellContent(column, record, index)
            )}
          </Table.Td>
        ))}
        {hasActionsColumn && (
          <Table.Td
            className={styles.stickyActionsCell}
            data-striped={striped && index % 2 === 1 ? 'true' : undefined}
            data-selected={isSelected ? 'true' : undefined}
            style={{ width: resolvedActionsWidth }}
          >
            {renderActions(record)}
          </Table.Td>
        )}
      </Table.Tr>
    );
  });

  // Explicit total table width (sum of every column + actions + checkbox gutter) paired
  // with table-layout: fixed below — without both, the browser ignores per-cell inline
  // widths and stretches/redistributes columns (typically the last one) to fill the
  // container on its own, which is what caused Actions to balloon on wide screens.
  const tableWidth = visibleColumns.reduce((sum, column) => sum + (columnWidths[column.key] || (typeof column.width === 'number' ? column.width : 100)), 0)
    + (hasActionsColumn ? resolvedActionsWidth : 0);

  // Mantine's ScrollArea auto-shows its scrollbar via a ResizeObserver on the content
  // box, but that observer unreliably misses overflow introduced by a manual column
  // resize (rapid inline-style mousemove updates on an interior column) — reproducibly
  // confirmed some columns' resize handles trigger it and others don't. Since we already
  // compute both the table's true total width and the container's measured width, drive
  // the scrollbar directly from that comparison instead of trusting the observer.
  const tableOverflows = scrollAreaRect.width > 0 && tableWidth > scrollAreaRect.width;

  // Narrow screens keep the filter, sort and reset actions as icons (label in the tooltip) so the toolbar stays on few rows.
  // RULE RCT-9
  const compactToolbar = useMediaQuery('(max-width: 75em)');

  const renderToolbarAction = (label: string, icon: ReactNode, onClick: () => void, color?: string, count = 0) => (
    compactToolbar ? (
      <Indicator label={count} disabled={count === 0} size={16} offset={4}>
        <ActionIcon variant="light" color={color} size="lg" title={label} aria-label={label} onClick={onClick}>
          {icon}
        </ActionIcon>
      </Indicator>
    ) : (
      <Button
        variant="light"
        color={color}
        leftSection={icon}
        rightSection={count > 0 ? <Badge size="xs" circle>{count}</Badge> : null}
        onClick={onClick}
      >
        {label}
      </Button>
    )
  );

  // Render create button based on mode
  const renderCreateButton = () => {
    const createConfig = getButtonConfig('create');
    if (!createConfig.visible || !onCreate) return null;

    return (
      <Button
        leftSection={createButtonIcon || <IconPlus size={16} />}
        onClick={onCreate}
        disabled={createConfig.disabled}
        title={keyboardEnabled && gridKeys.create ? withHotkey(resolvedCreateButtonText, gridKeys.create) : undefined}
      >
        {resolvedCreateButtonText}
      </Button>
    );
  };

  return (
    <Box pos="relative" ref={rootRef} data-aq-grid="" data-aq-page-keys={pageKeyCombos} onFocus={() => markGridActive(rootRef.current)} onPointerDown={() => markGridActive(rootRef.current)}>
      <LoadingOverlay visible={loading} />
      
      {/* Toolbar */}
      <Paper p="md" mb="md" withBorder>
        <Flex justify="space-between" align="center" wrap="wrap" gap="md">
          <Group>
            {/* Create Button - mode-aware */}
            {renderCreateButton()}

            {bulkActions && bulkActions.length > 0 && state.selectedRows.length > 0 && (
              <Menu shadow="md" withinPortal>
                <Menu.Target>
                  <Button variant="light" leftSection={<IconStack2 size={16} />}>
                    {m.bulkActions(state.selectedRows.length)}
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  {bulkActions.map((action) => (
                    <Menu.Item
                      key={action.key}
                      color={action.color}
                      leftSection={action.icon}
                      onClick={() => handleBulkAction(action)}
                    >
                      {action.label}
                    </Menu.Item>
                  ))}
                </Menu.Dropdown>
              </Menu>
            )}
          </Group>

          <Group>
            {/* Search Input - only show if enabled based on mode */}
            {searchShown && (
              <TextInput
                placeholder={resolvedSearchPlaceholder}
                leftSection={<IconSearch size={16} />}
                rightSection={
                  state.searchText ? (
                    <ActionIcon
                      size="sm"
                      variant="subtle"
                      color="gray"
                      onClick={handleClearSearch}
                      title={m.clearSearch}
                    >
                      <IconX size={14} />
                    </ActionIcon>
                  ) : null
                }
                value={state.searchText}
                onChange={(event: ChangeEvent<HTMLInputElement>) => handleSearch(event.currentTarget.value)}
                onKeyDown={handleKeyDown}
                ref={searchInputRef}
                style={{ width: 300, maxWidth: '100%', flex: '0 1 auto' }}
              />
            )}

            {refreshable && (
              <Button
                variant="light"
                leftSection={<IconRefresh size={16} />}
                onClick={handleRefresh}
                title={keyboardEnabled && gridKeys.refresh ? withHotkey(m.refresh, gridKeys.refresh) : undefined}
              >
                {m.refresh}
              </Button>
            )}

            {advancedFilter && renderToolbarAction(aqMessages.filterBuilder.filter, <IconFilter size={16} />, () => openBuilder('filter'), undefined, filterCount)}

            {advancedFilter && canSortInBuilder && renderToolbarAction(aqMessages.filterBuilder.sort, <IconArrowsSort size={16} />, () => openBuilder('sort'), undefined, sortConditions.length)}

            {hasActiveFilters && renderToolbarAction(m.resetFilters, <IconFilterOff size={16} />, handleResetFilters, 'orange')}

            {columns.length > 1 && layoutControlled && (
              <Suspense
                fallback={
                  <ActionIcon variant="light" size="lg" disabled title={m.customizeColumns}>
                    <IconColumns size={18} />
                  </ActionIcon>
                }
              >
                <ColumnsCustomizer
                  columns={layoutColumns}
                  visibleKeys={new Set(visibleColumns.map(c => c.key))}
                  canReset={columnLayout !== undefined}
                  onChange={handleColumnLayoutChange}
                  onReset={() => onColumnLayoutReset?.()}
                />
              </Suspense>
            )}

            {columns.length > 1 && !layoutControlled && (
              <Menu shadow="md" closeOnItemClick={false} withinPortal>
                <Menu.Target>
                  <ActionIcon variant="light" size="lg" title={m.showHideColumns}>
                    <IconColumns size={18} />
                  </ActionIcon>
                </Menu.Target>
                <Menu.Dropdown>
                  {columns.map(column => {
                    const visible = isColumnVisible(column);
                    const locked = column.primary || (visible && visibleColumns.length === 1);
                    return (
                      <Menu.Item
                        key={column.key}
                        onClick={() => toggleColumnVisibility(column)}
                        leftSection={
                          <Checkbox
                            size="xs"
                            checked={visible}
                            disabled={locked}
                            title={column.primary ? m.primaryColumnLocked : undefined}
                            onChange={() => toggleColumnVisibility(column)}
                          />
                        }
                      >
                        {column.title}
                      </Menu.Item>
                    );
                  })}
                </Menu.Dropdown>
              </Menu>
            )}

            {toolbarRightSection}
          </Group>
        </Flex>

        {advancedFilter && hasActiveFilters && (
          <Box mt="sm">
            <FilterChips columns={columns as DataGridColumn[]} filter={filter} onChange={commitFilter} onOpen={() => openBuilder('filter')} />
          </Box>
        )}
      </Paper>

      {advancedFilter && renderBuilderHost({
        opened: builderOpen,
        onClose: () => setBuilderOpen(false),
        title: aqMessages.filterBuilder.filterAndSort,
        children: builderOpen ? (
          <FilterBuilderPanel
            columns={columns as DataGridColumn[]}
            filter={filter}
            sort={sortConditions}
            sortable={canSortInBuilder}
            initialTab={builderTab}
            onApply={handleBuilderApply}
            onClose={() => setBuilderOpen(false)}
          />
        ) : null,
      })}

      {shortcutsOpen && (
        <GridShortcutsDialog
          opened
          onClose={() => setShortcutsOpen(false)}
          title={m.shortcuts.title}
          formatKey={(combo) => formatHotkey(combo, isMac, m.hotkeyKeys)}
          sections={[
            {
              title: m.shortcuts.onRow,
              items: [
                ...rowKeyNames({ selectable, advancedFilter }).map(name => ({ label: m.shortcuts.names[name], combo: gridKeys[name] })),
                ...finalActions.flatMap((action, index) => (liveActions[index] && !isDisabledStatically(action, index) ? [{ label: action.label, combo: actionHotkeys[index] }] : [])),
              ],
            },
            {
              title: m.shortcuts.onPage,
              items: pageKeyNames({ create: !!onCreate, refresh: refreshable, search: searchShown }).map(name => ({ label: m.shortcuts.names[name], combo: gridKeys[name] })),
            },
          ]}
        />
      )}

      {/* Table */}
      <Paper withBorder ref={scrollAreaRef}>
        <ScrollArea type={tableOverflows ? 'always' : 'never'} scrollbarSize={10}>
          <Table
            striped={striped}
            highlightOnHover={highlightOnHover}
            withTableBorder={withBorder}
            withColumnBorders={withColumnBorders}
            style={{ tableLayout: 'fixed', width: tableWidth }}
          >
            <Table.Thead>
              <Table.Tr>
                {visibleColumns.map((column, colIndex) => (
                  <Table.Th
                    key={String(column.key)}
                    style={{
                      width: columnWidths[column.key] || column.width,
                      textAlign: column.align || 'left',
                      position: 'relative',
                      overflow: 'hidden',
                    }}
                  >
                    <Group gap="xs" wrap="nowrap" justify={column.align === 'center' ? 'center' : column.align === 'right' ? 'flex-end' : 'flex-start'}>
                      {selectable && colIndex === 0 && (
                        <Checkbox
                          size="xs"
                          checked={data.length > 0 && data.every(record => state.selectedRows.includes(getRowKey(record)))}
                          indeterminate={data.some(record => state.selectedRows.includes(getRowKey(record))) && !data.every(record => state.selectedRows.includes(getRowKey(record)))}
                          onChange={(event: ChangeEvent<HTMLInputElement>) => handleSelectAll(event.currentTarget.checked)}
                        />
                      )}
                      {column.sortable && sortable ? (
                        <UnstyledButton
                          onClick={() => handleSort(columnSortPath(column as DataGridColumn))}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            minWidth: 0,
                          }}
                        >
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{column.title}</span>
                          {getSortIcon(columnSortPath(column as DataGridColumn))}
                        </UnstyledButton>
                      ) : (
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{column.title}</span>
                      )}
                      
                      {(column.filterable !== false) && (() => {
                        const slice = sliceForColumn(filter, columnPath(column), column.multiValued === true);
                        const columnExpression = slice.advanced
                          ? ''
                          : column.multiValued
                            ? serializeFilter(sliceAsGroup(slice))
                            : slice.conditions[0] ? conditionToText(slice.conditions[0]) : '';
                        return (
                          <ColumnFilter
                            ref={(ref) => { columnFilterRefs.current[column.key] = ref; }}
                            column={column as DataGridColumn}
                            expression={columnExpression}
                            advanced={slice.advanced}
                            onOpenBuilder={advancedFilter ? () => openBuilder('filter') : undefined}
                            onApplyFilter={expression => handleApplyFilter(column, expression)}
                            onClearFilter={() => handleClearFilter(column)}
                            onFilterOpen={handleFilterOpen}
                          />
                        );
                      })()}
                    </Group>
                    
                    {/* Resize Handle */}
                    <Box
                      onMouseDown={(e: ReactMouseEvent<HTMLDivElement>) => handleResizeStart(e, column)}
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: 0,
                        bottom: 0,
                        width: 4,
                        cursor: 'col-resize',
                        userSelect: 'none',
                        backgroundColor: 'transparent',
                        borderRight: '2px solid transparent',
                        transition: 'border-color 0.2s',
                        zIndex: 1,
                      }}
                      onMouseEnter={(e: ReactMouseEvent<HTMLDivElement>) => {
                        e.currentTarget.style.borderRightColor = 'var(--mantine-color-blue-6)';
                      }}
                      onMouseLeave={(e: ReactMouseEvent<HTMLDivElement>) => {
                        e.currentTarget.style.borderRightColor = 'transparent';
                      }}
                    />
                  </Table.Th>
                ))}
                {hasActionsColumn && (
                  <Table.Th
                    className={styles.stickyActionsHeader}
                    style={{ width: resolvedActionsWidth, textAlign: 'center' }}
                  >
                    {m.actions}
                  </Table.Th>
                )}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody ref={tbodyRef}>
              {rows.length > 0 ? rows : (
                <Table.Tr>
                  <Table.Td 
                    colSpan={visibleColumns.length + (hasActionsColumn ? 1 : 0)}
                    style={{ textAlign: 'center', padding: '2rem' }}
                  >
                    {/* RULE RCT-33 */}
                    {hasActiveSearch || hasActiveFilters ? (
                      <Stack align="center" gap="sm">
                        <Text c="dimmed">{m.noMatches}</Text>
                        <Button variant="light" color="orange" leftSection={<IconFilterOff size={16} />} onClick={handleClearSearchAndFilters}>
                          {m.clearSearchAndFilters}
                        </Button>
                      </Stack>
                    ) : (
                      <Stack align="center" gap="sm">
                        <Text c="dimmed">{resolvedEmptyStateText}</Text>
                        {emptyStateAction}
                      </Stack>
                    )}
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </ScrollArea>

        {/* Pagination */}
        {pagination && (
          <Group justify="space-between" p="md">
            <Text size="sm" c="dimmed">
              {pagination.total === 0
                ? m.noRecords
                : m.showingEntries(
                    (pagination.current - 1) * pagination.pageSize + 1,
                    Math.min(pagination.current * pagination.pageSize, pagination.total),
                    pagination.total
                  )}
            </Text>

            <Group>
              {pagination.showSizeChanger && (
                <Group gap="xs">
                  <Text size="sm">{m.rowsPerPage}</Text>
                  <Select
                    size="sm"
                    data={pagination.pageSizeOptions?.map(size => ({ 
                      value: String(size), 
                      label: String(size) 
                    })) || ['10', '25', '50', '100']}
                    value={String(pagination.pageSize)}
                    onChange={(value: string | null) => onPageChange?.(1, Number(value) || 10)}
                    style={{ 
                      width: 80,
                      textAlign: 'right'
                    }}
                    styles={{
                      input: { textAlign: 'right' }
                    }}
                    comboboxProps={{ withinPortal: false }}
                  />
                </Group>
              )}
              
              <Pagination
                total={Math.ceil(pagination.total / pagination.pageSize)}
                value={pagination.current}
                onChange={(page: number) => onPageChange?.(page, pagination.pageSize)}
                size="sm"
              />
            </Group>
          </Group>
        )}
      </Paper>
    </Box>
  );
}
