import { useCallback, useEffect, useRef } from 'react';

/**
 * Remembers every row the grid has loaded, by key, so a selection that spans pages resolves to all its rows and not
 * only to those on the current page. A row that is loaded again replaces the remembered one.
 */
// RULE RCT-34
export function useKnownRows<T>(data: T[], getRowKey: (record: T) => string): (keys: string[]) => T[] {
  const known = useRef(new Map<string, T>());

  useEffect(() => {
    for (const record of data) known.current.set(getRowKey(record), record);
  }, [data, getRowKey]);

  return useCallback((keys: string[]) => {
    const rows: T[] = [];
    for (const key of keys) {
      const row = known.current.get(key);
      if (row !== undefined) rows.push(row);
    }
    return rows;
  }, []);
}
