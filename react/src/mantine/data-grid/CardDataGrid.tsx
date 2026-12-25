import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styles from './DataGrid.module.css';
import type { ChangeEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Flex,
  Group,
  Image,
  LoadingOverlay,
  Menu,
  Modal,
  MultiSelect,
  Pagination,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { modals } from '@mantine/modals';
import {
  IconAdjustmentsHorizontal,
  IconArrowsSort,
  IconFilter,
  IconFilterOff,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconStack2,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { FilterExpressionBuilder } from '../../utils/FilterExpressionBuilder';
import { SortExpressionBuilder } from '../../utils/SortExpressionBuilder';
import { useAQLocale } from '../locale';
import type { CardDataGridMessages } from '../locale';
import { FilterBuilderPanel } from './FilterBuilder';
import { FilterChips } from './FilterChips';
import { useGridHotkeys } from './GridHotkeysProvider';
import { GridShortcutsDialog } from './GridShortcutsDialog';
import { MODIFIER_KEYS, formatHotkey, isRowControl, isTextEntry, markGridActive, matchesHotkey, matchesWithNewTab, pageKeyNames, rowKeyNames, useIsMac } from './gridHotkeys';
import { usePageKeys, usePendingPageFocus } from './useGridKeyboard';
import { useKnownRows } from './useKnownRows';
import { countConditions, emptyGroup, parseFilter, pruneFilter, serializeFilter } from './filterTree';
import type {
  BulkAction,
  CardDataGridProps,
  DataGridColumn,
  FilterBuilderHost,
  FilterCondition,
  FilterGroup,
  FilterOperator,
  LogicalOperator,
  SortCondition,
} from './DataGrid.types';

interface FilterDraft extends FilterCondition {
  id: string;
}

const EMPTY_SELECTED_ROWS: string[] = [];

function areStringArraysEqual(left: string[], right: string[]): boolean {
  if (left === right) {
    return true;
  }

  if (left.length !== right.length) {
    return false;
  }

  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) {
      return false;
    }
  }

  return true;
}

function getDefaultOperator(type?: DataGridColumn['type']): FilterOperator {
  switch (type) {
    case 'number':
      return 'eq';
    case 'date':
      return 'eq';
    case 'boolean':
      return 'eq';
    case 'enum':
      return 'in';
    default:
      return 'contains';
  }
}

function getOperators(
  type: DataGridColumn['type'] | undefined,
  m: CardDataGridMessages
): Array<{ value: FilterOperator; label: string }> {
  if (type === 'number') {
    return [
      { value: 'eq', label: m.operatorEquals },
      { value: 'ne', label: m.operatorNotEquals },
      { value: 'gt', label: m.operatorGreaterThan },
      { value: 'gte', label: m.operatorGreaterThanOrEqual },
      { value: 'lt', label: m.operatorLessThan },
      { value: 'lte', label: m.operatorLessThanOrEqual },
      { value: 'between', label: m.operatorBetween },
      { value: 'isnull', label: m.operatorIsNull },
      { value: 'isnotnull', label: m.operatorIsNotNull },
    ];
  }

  if (type === 'date') {
    return [
      { value: 'eq', label: m.operatorOn },
      { value: 'ne', label: m.operatorNotOn },
      { value: 'gt', label: m.operatorAfter },
      { value: 'gte', label: m.operatorOnOrAfter },
      { value: 'lt', label: m.operatorBefore },
      { value: 'lte', label: m.operatorOnOrBefore },
      { value: 'between', label: m.operatorBetween },
      { value: 'isnull', label: m.operatorIsNull },
      { value: 'isnotnull', label: m.operatorIsNotNull },
    ];
  }

  if (type === 'boolean') {
    return [
      { value: 'eq', label: m.operatorEquals },
      { value: 'ne', label: m.operatorNotEquals },
      { value: 'isnull', label: m.operatorIsNull },
      { value: 'isnotnull', label: m.operatorIsNotNull },
    ];
  }

  if (type === 'enum') {
    return [
      { value: 'in', label: m.operatorIsAnyOf },
      { value: 'notin', label: m.operatorIsNotAnyOf },
      { value: 'eq', label: m.operatorEquals },
      { value: 'ne', label: m.operatorNotEquals },
      { value: 'isnull', label: m.operatorIsNull },
      { value: 'isnotnull', label: m.operatorIsNotNull },
    ];
  }

  return [
    { value: 'contains', label: m.operatorContains },
    { value: 'eq', label: m.operatorEquals },
    { value: 'ne', label: m.operatorNotEquals },
    { value: 'startswith', label: m.operatorStartsWith },
    { value: 'endswith', label: m.operatorEndsWith },
    { value: 'isnull', label: m.operatorIsNull },
    { value: 'isnotnull', label: m.operatorIsNotNull },
  ];
}

function shouldRequireValue(operator: FilterOperator): boolean {
  return operator !== 'isnull' && operator !== 'isnotnull';
}

function toFilterDraft(condition: FilterCondition, index: number): FilterDraft {
  return {
    id: `${condition.property}-${condition.operator}-${index}`,
    property: condition.property,
    operator: condition.operator,
    value: condition.value,
    secondValue: condition.secondValue,
  };
}

export function CardDataGrid<T extends object>({
  data = [],
  loading = false,
  columns = [],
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
  selectable = false,
  selectedRows,
  onSelectionChange,
  rowKey = 'id' as keyof T,
  initialFilterConditions = [],
  initialFilterOperator = 'and',
  initialSortConditions = [],
  initialSearchText,
  onFilterExpressionChange,
  advancedFilter = false,
  filterBuilderHost,
  initialFilterExpression,
  toolbarConfig,
  cardLayout,
  cardImage,
  cardTitle,
  cardSubtitle,
  renderCard,
  emptyStateText,
  emptyStateAction,
  onCardClick,
  cardHref,
  bulkActions,
  hotkeys,
}: CardDataGridProps<T>) {
  const { messages: aqMessages } = useAQLocale();
  const gridKeys = useGridHotkeys(hotkeys);
  const m = aqMessages.cardDataGrid;
  const resolvedSearchPlaceholder = searchPlaceholder ?? m.searchPlaceholder;
  const resolvedCreateButtonText = createButtonText ?? m.create;
  const resolvedEmptyStateText = emptyStateText ?? m.noData;
  const [searchText, setSearchText] = useState(initialSearchText ?? '');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [filterOperator, setFilterOperator] = useState<LogicalOperator>(initialFilterOperator);
  const [filterDrafts, setFilterDrafts] = useState<FilterDraft[]>(
    initialFilterConditions.map(toFilterDraft)
  );
  const [sortConditions, setSortConditions] = useState<SortCondition[]>(initialSortConditions);
  // With advancedFilter the whole filter is one tree, edited in the same builder the table grid uses.
  const [filter, setFilter] = useState<FilterGroup>(() => parseFilter(initialFilterExpression ?? ''));
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderTab, setBuilderTab] = useState<'filter' | 'sort'>('filter');
  const controlledSelectedRows = selectedRows ?? EMPTY_SELECTED_ROWS;
  const [internalSelection, setInternalSelection] = useState<string[]>(controlledSelectedRows);

  const onSearchRef = useRef(onSearch);
  const lastSentSearch = useRef(initialSearchText ?? '');
  const filterDraftCounter = useRef(0);

  useEffect(() => {
    onSearchRef.current = onSearch;
  }, [onSearch]);

  // One onSearch per search: what was just sent is remembered, so the debounce does not send it again.
  // RULE RCT-27
  const sendSearch = useCallback((text: string) => {
    lastSentSearch.current = text;
    onSearchRef.current?.(text);
  }, []);

  useEffect(() => {
    setInternalSelection((previous) =>
      areStringArraysEqual(previous, controlledSelectedRows)
        ? previous
        : [...controlledSelectedRows]
    );
  }, [controlledSelectedRows]);

  // Text typed in the box is sent once typing pauses; text already sent (Enter, the clear button) is not sent again.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchText !== lastSentSearch.current) sendSearch(searchText);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchText, sendSearch]);

  const availableFilterColumns = useMemo(
    () => columns.filter((column) => column.filterable !== false),
    [columns]
  );

  const availableSortColumns = useMemo(
    () => columns.filter((column) => column.sortable !== false),
    [columns]
  );

  const hasActiveFilters = filterDrafts.length > 0;
  const filterCount = countConditions(filter);
  const canSortInBuilder = sortable && !!onSortChange;
  const hasActiveSearch = searchText.trim() !== '';
  const hasActiveFilter = advancedFilter ? filterCount > 0 : hasActiveFilters;

  const commitFilter = useCallback(
    (next: FilterGroup) => {
      setFilter(next);
      onFilterExpressionChange?.(serializeFilter(next));
    },
    [onFilterExpressionChange]
  );

  const openBuilder = (tab: 'filter' | 'sort') => {
    setBuilderTab(tab);
    setBuilderOpen(true);
  };

  const handleBuilderApply = (nextFilter: FilterGroup, nextSort: SortCondition[]) => {
    commitFilter(parseFilter(serializeFilter(pruneFilter(nextFilter))));
    if (canSortInBuilder) {
      const ordered = nextSort.map((sort, priority) => ({ ...sort, priority }));
      setSortConditions(ordered);
      onSortChange?.(ordered.map((sort) => `${sort.property},${sort.direction}`).join(';'));
    }
    setBuilderOpen(false);
  };

  const renderBuilderHost: FilterBuilderHost = filterBuilderHost ?? (({ opened, onClose, title, children }) => (
    <Modal opened={opened} onClose={onClose} title={title} size="xl">{children}</Modal>
  ));

  const toolbar = {
    showSearch: toolbarConfig?.showSearch ?? searchable,
    showCreate: toolbarConfig?.showCreate ?? true,
    showRefresh: toolbarConfig?.showRefresh ?? refreshable,
    showOptions: toolbarConfig?.showOptions ?? true,
  };

  const gridCols = {
    base: cardLayout?.base ?? 1,
    xs: cardLayout?.xs,
    sm: cardLayout?.sm,
    md: cardLayout?.md,
    lg: cardLayout?.lg,
    xl: cardLayout?.xl,
  };

  const getRowKey = useCallback(
    (record: T): string => {
      if (typeof rowKey === 'function') {
        return rowKey(record);
      }
      return String(record[rowKey]);
    },
    [rowKey]
  );
  const getKnownRows = useKnownRows(data, getRowKey);

  const applyStateToParent = useCallback(
    (nextFilters: FilterCondition[], nextOperator: LogicalOperator, nextSort: SortCondition[]) => {
      onFilterExpressionChange?.(FilterExpressionBuilder.buildFilterExpression(nextFilters, nextOperator));
      onSortChange?.(SortExpressionBuilder.buildSortExpression(nextSort));
    },
    [onFilterExpressionChange, onSortChange]
  );

  const handleRefresh = useCallback(() => {
    // Refresh empties the box, so the parent is told the search is gone.
    setSearchText('');
    if (lastSentSearch.current !== '') sendSearch('');
    // With advancedFilter the filter and sort belong to the parent, as in the table grid; refresh keeps them.
    if (!advancedFilter) {
      setFilterDrafts([]);
      setSortConditions([]);
    }
    onRefresh?.();
  }, [advancedFilter, onRefresh]);

  const handleClearFilters = useCallback(() => {
    setFilterDrafts([]);
    applyStateToParent([], filterOperator, sortConditions);
  }, [applyStateToParent, filterOperator, sortConditions]);

  const handleAddFilter = useCallback(() => {
    const firstColumn = availableFilterColumns[0];
    if (!firstColumn) {
      return;
    }

    setFilterDrafts((prev) => [
      ...prev,
      {
        id: `${String(firstColumn.key)}-new-${++filterDraftCounter.current}`,
        property: String(firstColumn.key),
        operator: getDefaultOperator(firstColumn.type),
        value: '',
      },
    ]);
  }, [availableFilterColumns]);

  const handleFilterDraftChange = useCallback((id: string, updater: (draft: FilterDraft) => FilterDraft) => {
    setFilterDrafts((prev) => prev.map((draft) => (draft.id === id ? updater(draft) : draft)));
  }, []);

  const handleRemoveFilter = useCallback((id: string) => {
    setFilterDrafts((prev) => prev.filter((draft) => draft.id !== id));
  }, []);

  const handleApplyOptions = useCallback(() => {
    const validFilters = filterDrafts.filter((draft) => {
      if (!shouldRequireValue(draft.operator)) {
        return true;
      }

      if (draft.operator === 'between') {
        return String(draft.value ?? '').trim() !== '' && String(draft.secondValue ?? '').trim() !== '';
      }

      if (draft.operator === 'in' || draft.operator === 'notin') {
        if (Array.isArray(draft.value)) {
          return draft.value.length > 0;
        }
      }

      return String(draft.value ?? '').trim() !== '';
    });

    const normalizedSort = sortConditions.map((condition, index) => ({
      ...condition,
      priority: index,
    }));

    applyStateToParent(validFilters, filterOperator, normalizedSort);
    setOptionsOpen(false);
  }, [applyStateToParent, filterDrafts, filterOperator, sortConditions]);

  const handleRowSelection = useCallback(
    (key: string, checked: boolean) => {
      const nextSelection = checked
        ? [...internalSelection, key]
        : internalSelection.filter((item) => item !== key);

      setInternalSelection(nextSelection);
      onSelectionChange?.(nextSelection);
    },
    [internalSelection, onSelectionChange]
  );

  const handleSelectAll = useCallback(
    (checked: boolean) => {
      const currentPageKeys = data.map((record) => getRowKey(record));
      const nextSelection = checked
        ? [...new Set([...internalSelection, ...currentPageKeys])]
        : internalSelection.filter((key) => !currentPageKeys.includes(key));
      setInternalSelection(nextSelection);
      onSelectionChange?.(nextSelection);
    },
    [data, getRowKey, internalSelection, onSelectionChange]
  );

  const handleBulkAction = useCallback(
    (action: BulkAction<T>) => {
      const execute = () => {
        action.onClick(internalSelection, getKnownRows(internalSelection));
        // RULE RCT-35
        if (action.keepSelection) return;
        setInternalSelection([]);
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
    },
    [internalSelection, getKnownRows, onSelectionChange, m.confirm, m.cancel]
  );

  const renderFieldValue = useCallback(
    (column: DataGridColumn<T>, record: T, index: number) => {
      if (column.render) {
        return column.render(record[column.dataIndex], record, index);
      }

      const value = record[column.dataIndex];
      if (value === null || value === undefined || value === '') {
        return '-';
      }

      if (column.type === 'markdown') {
        const markdownValue = value as { html?: string };
        const html = markdownValue?.html ?? '';
        return (
          <Box
            className={styles.markdownCell}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      }

      return String(value);
    },
    []
  );

  const cardTitleColumn = useMemo(
    () => columns.find((column) => column.cardRole === 'title') || columns[0],
    [columns]
  );

  const cardDetailsColumn = useMemo(
    () => columns.find((column) => column.cardRole === 'details'),
    [columns]
  );

  const cardBodyColumns = useMemo(
    () =>
      columns
        .filter((column) => column !== cardTitleColumn && column !== cardDetailsColumn)
        .slice(0, 6),
    [columns, cardDetailsColumn, cardTitleColumn]
  );

  const renderFilterValueInput = useCallback(
    (draft: FilterDraft, column?: DataGridColumn<T>) => {
      if (!column || !shouldRequireValue(draft.operator)) {
        return null;
      }

      if (column.type === 'enum') {
        const options =
          column.enumOptions?.map((opt) => ({ value: String(opt.value), label: opt.label })) || [];

        if (draft.operator === 'in' || draft.operator === 'notin') {
          return (
            <MultiSelect
              placeholder={m.selectValues}
              data={options}
              value={Array.isArray(draft.value) ? (draft.value as string[]) : []}
              onChange={(value: string[]) => {
                handleFilterDraftChange(draft.id, (current) => ({ ...current, value }));
              }}
              searchable
              clearable
            />
          );
        }

        return (
          <Select
            placeholder={m.selectValue}
            data={options}
            value={draft.value ? String(draft.value) : null}
            onChange={(value: string | null) => {
              handleFilterDraftChange(draft.id, (current) => ({ ...current, value: value || '' }));
            }}
            clearable
          />
        );
      }

      if (column.type === 'boolean') {
        return (
          <Select
            placeholder={m.selectValue}
            data={[
              { value: 'true', label: m.true },
              { value: 'false', label: m.false },
            ]}
            value={draft.value ? String(draft.value) : null}
            onChange={(value: string | null) => {
              handleFilterDraftChange(draft.id, (current) => ({ ...current, value: value || '' }));
            }}
            clearable
          />
        );
      }

      if (column.type === 'number') {
        return (
          <TextInput
            type="number"
            placeholder={m.enumValue}
            value={draft.value ? String(draft.value) : ''}
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              const next = event.currentTarget.value; // read before the updater runs: currentTarget is null by then
              handleFilterDraftChange(draft.id, (current) => ({
                ...current,
                value: next,
              }));
            }}
          />
        );
      }

      if (column.type === 'date') {
        return (
          <DateInput
            value={draft.value ? String(draft.value) : null}
            placeholder={m.pickDate}
            onChange={(value) => {
              handleFilterDraftChange(draft.id, (current) => ({
                ...current,
                value: value ? String(value) : '',
              }));
            }}
            clearable
          />
        );
      }

      return (
        <TextInput
          placeholder={m.enumValue}
          value={draft.value ? String(draft.value) : ''}
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            const next = event.currentTarget.value; // read before the updater runs: currentTarget is null by then
            handleFilterDraftChange(draft.id, (current) => ({
              ...current,
              value: next,
            }));
          }}
        />
      );
    },
    [handleFilterDraftChange, m]
  );

  // Keyboard: one card is tabbable (roving focus). Left and Right walk the cards, Up and Down move by a row of cards.
  const keyboardEnabled = Object.values(gridKeys).some(Boolean);
  const isMac = useIsMac();
  // RULE RCT-2
  const withHotkey = (label: string, combo: string | false | undefined) =>
    combo ? `${label} (${formatHotkey(combo, isMac, aqMessages.dataGrid.hotkeyKeys)})` : label;
  const rootRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const activeIndex = Math.max(0, activeKey === null ? 0 : data.findIndex((record) => getRowKey(record) === activeKey));

  const focusCard = (index: number) => {
    const record = data[index];
    if (!record) return;
    setActiveKey(getRowKey(record));
    cardsRef.current?.querySelector<HTMLElement>(`[data-row-index="${index}"]`)?.focus();
  };

  // How many cards sit on one row now, whatever the breakpoint: the cards that share the first one's top edge.
  const cardsPerRow = () => {
    const items = Array.from(cardsRef.current?.querySelectorAll<HTMLElement>('[data-row-index]') ?? []);
    if (items.length === 0) return 1;
    const wrapped = items.findIndex((item) => item.offsetTop !== items[0].offsetTop);
    return wrapped === -1 ? items.length : wrapped;
  };

  const { goToPage, cancelPendingFocus } = usePendingPageFocus({ data, loading, pagination, onPageChange, getRowKey, focusItem: focusCard });

  const handleCardKeyDown = (event: ReactKeyboardEvent<HTMLElement>, key: string, index: number, isSelected: boolean) => {
    if (!keyboardEnabled || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (!MODIFIER_KEYS.has(event.key)) cancelPendingFocus();
    // A dialog or menu a card renders bubbles its keys here through React, not through the DOM.
    if (!event.currentTarget.contains(event.target as Node)) return;
    const onCard = event.target === event.currentTarget;
    // A widget in a card keeps its own arrow keys; only the card and its checkbox navigate.
    if (!onCard && (isTextEntry(event.target) || !isRowControl(event.target))) return;
    const native = event.nativeEvent;
    const pressed = (combo: string | false | undefined) => matchesHotkey(native, combo);
    const perRow = cardsPerRow();
    const lastRowStart = data.length - (data.length % perRow || perRow);
    const move = (target: number) => { event.preventDefault(); focusCard(target); };
    const turnPage = (delta: number, where: 'first' | 'last') => { if (goToPage(delta, where)) event.preventDefault(); };

    // A key the grid cannot act on is left to the browser, so the page still scrolls.
    // RULE RCT-21
    if (pressed(gridKeys.nextRow)) {
      if (index + perRow < data.length) move(index + perRow);
      else if (index < lastRowStart) move(data.length - 1);
      else turnPage(1, 'first');
      return;
    }
    if (pressed(gridKeys.prevRow)) {
      if (index - perRow >= 0) move(index - perRow);
      else turnPage(-1, 'last');
      return;
    }
    if (pressed(gridKeys.nextCard)) {
      if (index < data.length - 1) move(index + 1);
      else turnPage(1, 'first');
      return;
    }
    if (pressed(gridKeys.prevCard)) {
      if (index > 0) move(index - 1);
      else turnPage(-1, 'last');
      return;
    }
    if (pressed(gridKeys.firstRow)) {
      if (index > 0) move(0);
      return;
    }
    if (pressed(gridKeys.lastRow)) {
      if (index < data.length - 1) move(data.length - 1);
      return;
    }
    if (pressed(gridKeys.nextPage)) { turnPage(1, 'first'); return; }
    if (pressed(gridKeys.prevPage)) { turnPage(-1, 'first'); return; }

    // Space, Enter and letters keep their native meaning on a checkbox inside the card.
    if (!onCard) return;
    // Holding a key must not run an action again and again.
    if (event.repeat) return;

    if (selectable && pressed(gridKeys.select)) {
      event.preventDefault();
      handleRowSelection(key, !isSelected);
      return;
    }
    if (selectable && pressed(gridKeys.selectAll)) {
      event.preventDefault();
      handleSelectAll(!data.every((record) => internalSelection.includes(getRowKey(record))));
      return;
    }
    if (advancedFilter && pressed(gridKeys.filter)) { event.preventDefault(); openBuilder('filter'); return; }

    // Enter follows or clicks the card; with Ctrl (Cmd on a Mac) held a link card opens in a new tab.
    const inNewTab = matchesWithNewTab(native, gridKeys.open);
    if ((pressed(gridKeys.open) || inNewTab) && (onCardClick || cardHref?.(data[index]))) {
      event.preventDefault();
      const card = event.currentTarget;
      if (inNewTab && card instanceof HTMLAnchorElement && card.href) window.open(card.href, '_blank', 'noopener,noreferrer');
      else card.click();
    }
  };

  const canCreate = keyboardEnabled && !loading && toolbar.showCreate && !!onCreate && !!gridKeys.create;
  const canRefresh = keyboardEnabled && !loading && toolbar.showRefresh && !!gridKeys.refresh;
  const canSearch = keyboardEnabled && toolbar.showSearch && !!gridKeys.search;
  const canHelp = keyboardEnabled && !!gridKeys.help;
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const pageKeyCombos = usePageKeys({ enabled: keyboardEnabled, rootRef, searchInputRef, keys: gridKeys, canCreate, canRefresh, canSearch, canHelp, onCreate, onRefresh: handleRefresh, onHelp: () => setShortcutsOpen(true) });

  const cardKeyboardProps = (key: string, index: number, isSelected: boolean) => ({
    'data-row-index': index,
    tabIndex: keyboardEnabled ? (index === activeIndex ? 0 : -1) : undefined,
    onFocus: keyboardEnabled ? () => setActiveKey(key) : undefined,
    onKeyDown: keyboardEnabled ? (event: ReactKeyboardEvent<HTMLElement>) => handleCardKeyDown(event, key, index, isSelected) : undefined,
  });

  const cards = data.map((record, index) => {
    const key = getRowKey(record);
    const isSelected = internalSelection.includes(key);
    const imageUrl = cardImage?.dataIndex ? (record[cardImage.dataIndex] as string | undefined) : undefined;

    if (renderCard) {
      return (
        <Box key={key} {...cardKeyboardProps(key, index, isSelected)} className={keyboardEnabled ? styles.focusableCard : undefined}>
          {renderCard(record, index)}
        </Box>
      );
    }

    const resolvedCardHref = cardHref?.(record);
    return (
      <Card
        key={key}
        component={resolvedCardHref ? 'a' : undefined}
        href={resolvedCardHref}
        withBorder
        radius="md"
        shadow="sm"
        onClick={onCardClick ? () => onCardClick(record) : undefined}
        {...cardKeyboardProps(key, index, isSelected)}
        className={[onCardClick || resolvedCardHref ? styles.clickableCard : '', keyboardEnabled ? styles.focusableCard : ''].filter(Boolean).join(' ') || undefined}
        style={{
          height: '100%',
          borderColor: isSelected ? 'var(--mantine-color-blue-5)' : undefined,
        }}
      >
        <Stack gap="sm" h="100%">
          {(cardImage?.render || imageUrl) && (
            <Box>
              {cardImage?.render ? (
                cardImage.render(record, index)
              ) : (
                <Image
                  src={imageUrl}
                  alt={cardImage?.alt || m.cardImageAlt}
                  h={cardImage?.height || 180}
                  fit={cardImage?.fit || 'cover'}
                  radius="sm"
                />
              )}
            </Box>
          )}

          <Group justify="space-between" align="flex-start">
            <Stack gap={2} style={{ flex: 1 }}>
              {cardTitleColumn?.type === 'markdown' ? (
                <Box>
                  {cardTitle
                    ? cardTitle(record, index)
                    : cardTitleColumn
                      ? renderFieldValue(cardTitleColumn, record, index)
                      : m.item}
                </Box>
              ) : (
                <Text component="div" fw={600} lineClamp={2}>
                  {cardTitle
                    ? cardTitle(record, index)
                    : cardTitleColumn
                      ? renderFieldValue(cardTitleColumn, record, index)
                      : m.item}
                </Text>
              )}
              {cardSubtitle ? (
                <Text c="dimmed">{cardSubtitle(record, index)}</Text>
              ) : cardDetailsColumn?.type === 'markdown' ? (
                <Box style={{ color: 'var(--mantine-color-gray-6)' }}>
                  {renderFieldValue(cardDetailsColumn, record, index)}
                </Box>
              ) : cardDetailsColumn ? (
                cardDetailsColumn.render ? (
                  renderFieldValue(cardDetailsColumn, record, index)
                ) : (
                  <Text component="div" c="dimmed">{renderFieldValue(cardDetailsColumn, record, index)}</Text>
                )
              ) : null}
            </Stack>
            {selectable && (
              <Checkbox
                checked={isSelected}
                onChange={(event: ChangeEvent<HTMLInputElement>) => handleRowSelection(key, event.currentTarget.checked)}
                onClick={(event) => event.stopPropagation()}
              />
            )}
          </Group>

          <Stack gap="xs" style={{ flex: 1 }}>
            {cardBodyColumns.map((column) => (
              <Group key={String(column.key)} justify="space-between" align="flex-start" wrap="nowrap">
                <Text size="sm" c="dimmed">
                  {column.title}
                </Text>
                <Box style={{ textAlign: 'right' }}>{renderFieldValue(column, record, index)}</Box>
              </Group>
            ))}
          </Stack>
        </Stack>
      </Card>
    );
  });

  return (
    <Box pos="relative" ref={rootRef} data-aq-grid="" data-aq-page-keys={pageKeyCombos} onFocus={() => markGridActive(rootRef.current)} onPointerDown={() => markGridActive(rootRef.current)}>
      <LoadingOverlay visible={loading} />

      <Paper p="md" mb="md" withBorder>
        <Flex justify="space-between" align="center" wrap="wrap" gap="md">
          <Group>
            {toolbar.showCreate && onCreate && (
              <Button
                leftSection={createButtonIcon || <IconPlus size={16} />}
                onClick={onCreate}
                title={keyboardEnabled && gridKeys.create ? withHotkey(resolvedCreateButtonText, gridKeys.create) : undefined}
              >
                {resolvedCreateButtonText}
              </Button>
            )}

            {selectable && (
              <Checkbox
                label={m.selectAll}
                checked={internalSelection.length > 0 && data.every((record) => internalSelection.includes(getRowKey(record)))}
                indeterminate={internalSelection.length > 0 && !data.every((record) => internalSelection.includes(getRowKey(record)))}
                onChange={(event: ChangeEvent<HTMLInputElement>) => handleSelectAll(event.currentTarget.checked)}
              />
            )}

            {bulkActions && bulkActions.length > 0 && internalSelection.length > 0 && (
              <Menu shadow="md" withinPortal>
                <Menu.Target>
                  <Button variant="light" leftSection={<IconStack2 size={16} />}>
                    {m.bulkActions(internalSelection.length)}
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
            {toolbar.showSearch && (
              <TextInput
                placeholder={resolvedSearchPlaceholder}
                leftSection={<IconSearch size={16} />}
                rightSection={
                  searchText ? (
                    <ActionIcon
                      size="sm"
                      variant="subtle"
                      color="gray"
                      onClick={() => {
                        setSearchText('');
                        sendSearch('');
                      }}
                      title={m.clearSearch}
                    >
                      <IconX size={14} />
                    </ActionIcon>
                  ) : null
                }
                value={searchText}
                onChange={(event: ChangeEvent<HTMLInputElement>) => setSearchText(event.currentTarget.value)}
                ref={searchInputRef}
                style={{ minWidth: 280 }}
              />
            )}

            {toolbar.showRefresh && (
              <Button variant="light" leftSection={<IconRefresh size={16} />} onClick={handleRefresh} title={keyboardEnabled && gridKeys.refresh ? withHotkey(m.refresh, gridKeys.refresh) : undefined}>
                {m.refresh}
              </Button>
            )}

            {advancedFilter && (
              <Button
                variant="light"
                leftSection={<IconFilter size={16} />}
                rightSection={filterCount > 0 ? <Badge size="xs" circle>{filterCount}</Badge> : null}
                onClick={() => openBuilder('filter')}
              >
                {aqMessages.filterBuilder.filter}
              </Button>
            )}

            {advancedFilter && canSortInBuilder && (
              <Button
                variant="light"
                leftSection={<IconArrowsSort size={16} />}
                rightSection={sortConditions.length > 0 ? <Badge size="xs" circle>{sortConditions.length}</Badge> : null}
                onClick={() => openBuilder('sort')}
              >
                {aqMessages.filterBuilder.sort}
              </Button>
            )}

            {advancedFilter && filterCount > 0 && (
              <Button variant="light" color="orange" leftSection={<IconFilterOff size={16} />} onClick={() => commitFilter(emptyGroup())}>
                {m.resetFilters}
              </Button>
            )}

            {!advancedFilter && hasActiveFilters && (
              <Button variant="light" color="orange" leftSection={<IconFilterOff size={16} />} onClick={handleClearFilters}>
                {m.resetFilters}
              </Button>
            )}

            {!advancedFilter && toolbar.showOptions && (
              <Button
                variant="light"
                leftSection={<IconAdjustmentsHorizontal size={16} />}
                onClick={() => setOptionsOpen(true)}
              >
                {m.options}
              </Button>
            )}

            {toolbarRightSection}
          </Group>
        </Flex>

        {advancedFilter && filterCount > 0 && (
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
          title={aqMessages.dataGrid.shortcuts.title}
          formatKey={(combo) => formatHotkey(combo, isMac, aqMessages.dataGrid.hotkeyKeys)}
          sections={[
            {
              title: aqMessages.dataGrid.shortcuts.onRow,
              items: rowKeyNames({ selectable, advancedFilter, cards: true }).map(name => ({ label: aqMessages.dataGrid.shortcuts.names[name], combo: gridKeys[name] })),
            },
            {
              title: aqMessages.dataGrid.shortcuts.onPage,
              items: pageKeyNames({ create: canCreate, refresh: canRefresh, search: canSearch }).map(name => ({ label: aqMessages.dataGrid.shortcuts.names[name], combo: gridKeys[name] })),
            },
          ]}
        />
      )}

      <SimpleGrid cols={gridCols} ref={cardsRef}>
        {cards.length > 0 ? cards : (
          <Paper withBorder p="xl">
            {/* RULE RCT-33 */}
            {hasActiveSearch || hasActiveFilter ? (
              <Stack align="center" gap="sm">
                <Text c="dimmed" ta="center">{m.noMatches}</Text>
                <Button
                  variant="light"
                  color="orange"
                  leftSection={<IconFilterOff size={16} />}
                  onClick={() => {
                    if (hasActiveSearch) {
                      setSearchText('');
                      sendSearch('');
                    }
                    if (hasActiveFilter) {
                      if (advancedFilter) commitFilter(emptyGroup());
                      else handleClearFilters();
                    }
                  }}
                >
                  {m.clearSearchAndFilters}
                </Button>
              </Stack>
            ) : (
              <Stack align="center" gap="sm">
                <Text c="dimmed" ta="center">{resolvedEmptyStateText}</Text>
                {emptyStateAction}
              </Stack>
            )}
          </Paper>
        )}
      </SimpleGrid>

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
                  data={pagination.pageSizeOptions?.map((size) => ({
                    value: String(size),
                    label: String(size),
                  })) || ['10', '25', '50', '100']}
                  value={String(pagination.pageSize)}
                  onChange={(value: string | null) => onPageChange?.(1, Number(value) || 10)}
                  style={{ width: 80 }}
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

      {!advancedFilter && (
      <Modal
        opened={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        title={m.filterAndSort}
        size="xl"
      >
        <Stack gap="md">
          <Group justify="space-between">
            <Group>
              <Text fw={600}>{m.filterConditions}</Text>
            </Group>
            <Group>
              <Select
                size="xs"
                data={[
                  { value: 'and', label: m.matchAll },
                  { value: 'or', label: m.matchAny },
                ]}
                value={filterOperator}
                onChange={(value: string | null) => setFilterOperator((value as LogicalOperator) || 'and')}
                w={180}
              />
              <Button size="xs" variant="light" onClick={handleAddFilter}>
                {m.addFilter}
              </Button>
            </Group>
          </Group>

          <Stack gap="xs">
            {filterDrafts.map((draft) => {
              const column = availableFilterColumns.find((item) => String(item.key) === draft.property);
              const operatorOptions = getOperators(column?.type, m);

              return (
                <Paper key={draft.id} p="sm" withBorder>
                  <Group grow align="flex-end">
                    <Select
                      label={m.field}
                      data={availableFilterColumns.map((item) => ({
                        value: String(item.key),
                        label: item.title,
                      }))}
                      value={draft.property}
                      onChange={(value: string | null) => {
                        const nextColumn = availableFilterColumns.find((item) => String(item.key) === value);
                        if (!value || !nextColumn) {
                          return;
                        }
                        handleFilterDraftChange(draft.id, (current) => ({
                          ...current,
                          property: value,
                          operator: getDefaultOperator(nextColumn.type),
                          value: '',
                          secondValue: undefined,
                        }));
                      }}
                    />

                    <Select
                      label={m.operator}
                      data={operatorOptions}
                      value={draft.operator}
                      onChange={(value: string | null) => {
                        if (!value) {
                          return;
                        }
                        handleFilterDraftChange(draft.id, (current) => ({
                          ...current,
                          operator: value as FilterOperator,
                          value: '',
                          secondValue: undefined,
                        }));
                      }}
                    />

                    {renderFilterValueInput(draft, column)}

                    {draft.operator === 'between' && (
                      <TextInput
                        label={m.secondValue}
                        value={draft.secondValue ? String(draft.secondValue) : ''}
                        onChange={(event: ChangeEvent<HTMLInputElement>) => {
                          const next = event.currentTarget.value; // read before the updater runs: currentTarget is null by then
                          handleFilterDraftChange(draft.id, (current) => ({
                            ...current,
                            secondValue: next,
                          }));
                        }}
                      />
                    )}

                    <ActionIcon
                      variant="subtle"
                      color="red"
                      onClick={() => handleRemoveFilter(draft.id)}
                      title={m.removeFilter}
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Group>
                </Paper>
              );
            })}

            {filterDrafts.length === 0 && <Text c="dimmed">{m.noFiltersConfigured}</Text>}
          </Stack>

          <Group justify="space-between" align="flex-end">
            <Text fw={600}>{m.sort}</Text>
            <Button
              size="xs"
              variant="light"
              onClick={() => {
                const column = availableSortColumns[0];
                if (!column) {
                  return;
                }
                setSortConditions((prev) => [
                  ...prev,
                  {
                    property: String(column.key),
                    direction: 'asc',
                    priority: prev.length,
                  },
                ]);
              }}
            >
              {m.addSort}
            </Button>
          </Group>

          <Stack gap="xs">
            {sortConditions.map((condition, index) => (
              <Paper key={`${condition.property}-${index}`} p="sm" withBorder>
                <Group grow align="flex-end">
                  <Select
                    label={m.field}
                    data={availableSortColumns.map((column) => ({
                      value: String(column.key),
                      label: column.title,
                    }))}
                    value={condition.property}
                    onChange={(value: string | null) => {
                      if (!value) {
                        return;
                      }
                      setSortConditions((prev) =>
                        prev.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, property: value } : item
                        )
                      );
                    }}
                  />

                  <Select
                    label={m.direction}
                    data={[
                      { value: 'asc', label: m.ascending },
                      { value: 'desc', label: m.descending },
                    ]}
                    value={condition.direction}
                    onChange={(value: string | null) => {
                      if (!value) {
                        return;
                      }
                      setSortConditions((prev) =>
                        prev.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, direction: value as SortCondition['direction'] }
                            : item
                        )
                      );
                    }}
                  />

                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => {
                      setSortConditions((prev) => prev.filter((_, itemIndex) => itemIndex !== index));
                    }}
                    title={m.removeSort}
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              </Paper>
            ))}

            {sortConditions.length === 0 && <Text c="dimmed">{m.noSortConfigured}</Text>}
          </Stack>

          <Group justify="space-between">
            <Button
              variant="subtle"
              color="gray"
              onClick={() => {
                setFilterDrafts([]);
                setSortConditions([]);
              }}
            >
              {m.resetOptions}
            </Button>

            <Group>
              <Button variant="default" onClick={() => setOptionsOpen(false)}>
                {m.cancel}
              </Button>
              <Button onClick={handleApplyOptions}>{m.apply}</Button>
            </Group>
          </Group>
        </Stack>
      </Modal>
      )}
    </Box>
  );
}
