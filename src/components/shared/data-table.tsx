"use client";

import {
  type ColumnDef,
  createColumnHelper,
  type RowData,
  type RowSelectionState,
  rowSelectionFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, type ReactNode, useMemo, useState } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/**
 * TanStack Table v9 (docs/09-versions.md): features are declared up front and everything else is tree-shaken.
 * Lists sort, filter and paginate on the server through the URL (nuqs), so the table only needs row selection.
 */
const features = tableFeatures({ rowSelectionFeature });
export type DataTableFeatures = typeof features;

/**
 * Column helper bound to the table's features: `const columns = createDataTableColumns<Lead>()` then
 * `columns.columns([columns.accessor("name", { header: … , cell: … }), …])`, at module scope (stable input).
 */
export const createDataTableColumns = <TData extends RowData>() => createColumnHelper<DataTableFeatures, TData>();

const SELECT_COLUMN_ID = "select";

interface Props<TData extends RowData> {
  /** From `createDataTableColumns<TData>().columns([...])`; each column has its own TValue. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- TanStack's documented type for mixed-TValue columns.
  columns: ReadonlyArray<ColumnDef<DataTableFeatures, TData, any>>;
  data: readonly TData[];
  /** Stable row ids (the record's id): selection survives refetches and pages. */
  getRowId: (row: TData) => string;
  /** A row click opens the record. Cells with their own controls stop propagation. */
  onRowClick?: (row: TData) => void;
  enableRowSelection?: boolean;
  /** Controlled selection: pass it to clear the selection from outside (SelectionBar's ×). */
  selectedIds?: readonly string[];
  onSelectionChange?: (ids: string[]) => void;
  /** Header stays visible while the table scrolls inside its panel (max height 70vh). */
  stickyHeader?: boolean;
  /** The table's own empty row; a list with no data at all uses EmptyState instead. */
  emptyMessage?: ReactNode;
  className?: string;
}

const toSelectionState = (ids: readonly string[]): RowSelectionState =>
  Object.fromEntries(ids.map((id) => [id, true as const]));

/**
 * The one list table: dense 45px rows, hover tint, selected rows in the cobalt tint, borders and no shadow
 * (leads-list.png). Generic over the row type; types come from the procedure's output, never written by hand.
 */
export const DataTable = <TData extends RowData>({
  columns,
  data,
  getRowId,
  onRowClick,
  enableRowSelection = false,
  selectedIds,
  onSelectionChange,
  stickyHeader = false,
  emptyMessage,
  className,
}: Props<TData>) => {
  const t = useTranslations("common");
  const [innerSelection, setInnerSelection] = useState<RowSelectionState>({});
  const rowSelection = useMemo(
    () => (selectedIds ? toSelectionState(selectedIds) : innerSelection),
    [selectedIds, innerSelection],
  );

  const allColumns = useMemo<Props<TData>["columns"]>(() => {
    if (!enableRowSelection) return columns;
    const selectColumn: ColumnDef<DataTableFeatures, TData, unknown> = {
      id: SELECT_COLUMN_ID,
      header: ({ table }) => (
        <Checkbox
          aria-label={t("selection.selectAll")}
          checked={table.getIsAllPageRowsSelected()}
          indeterminate={table.getIsSomePageRowsSelected() && !table.getIsAllPageRowsSelected()}
          onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked)}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          aria-label={t("selection.selectRow")}
          checked={row.getIsSelected()}
          disabled={!row.getCanSelect()}
          onCheckedChange={(checked) => row.toggleSelected(checked)}
          onClick={(event) => event.stopPropagation()}
        />
      ),
    };
    return [selectColumn, ...columns];
  }, [columns, enableRowSelection, t]);

  const table = useTable({
    features,
    columns: allColumns,
    data: data as TData[],
    getRowId: (row) => getRowId(row),
    enableRowSelection,
    state: { rowSelection },
    onRowSelectionChange: (updater) => {
      const next = typeof updater === "function" ? updater(rowSelection) : updater;
      if (!selectedIds) setInnerSelection(next);
      onSelectionChange?.(Object.keys(next).filter((id) => next[id]));
    },
  });

  const rows = table.getRowModel().rows;
  const columnCount = allColumns.length;

  const onRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, row: TData) => {
    if (event.target !== event.currentTarget) return; // a control inside the row handles its own keys
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick?.(row);
    }
  };

  return (
    <div
      data-slot="data-table"
      className={cn(
        "relative w-full overflow-auto rounded-xl border bg-card",
        stickyHeader && "max-h-[70vh]",
        className,
      )}
    >
      <table data-slot="table" className="w-full caption-bottom text-sm">
        <TableHeader className={cn(stickyHeader && "sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)]")}>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map((header) => (
                <TableHead
                  key={header.id}
                  className={cn(header.column.id === SELECT_COLUMN_ID && "w-10")}
                  colSpan={header.colSpan}
                >
                  {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={columnCount} className="h-24 text-center text-muted-foreground">
                {emptyMessage ?? t("table.empty")}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow
                key={row.id}
                data-state={row.getIsSelected() ? "selected" : undefined}
                aria-selected={enableRowSelection ? row.getIsSelected() : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                onKeyDown={onRowClick ? (event) => onRowKeyDown(event, row.original) : undefined}
                className={cn(
                  onRowClick &&
                    "cursor-pointer outline-none focus-visible:bg-muted focus-visible:shadow-[inset_0_0_0_2px_var(--ring)]",
                )}
              >
                {row.getAllCells().map((cell) => (
                  <TableCell key={cell.id}>
                    <table.FlexRender cell={cell} />
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </table>
    </div>
  );
};
