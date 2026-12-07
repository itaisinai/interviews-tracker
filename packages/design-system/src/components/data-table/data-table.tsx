import { type ColumnDef, flexRender, getCoreRowModel, type Table, useReactTable } from "@tanstack/react-table";
import type { HTMLAttributes, MouseEvent, ReactNode } from "react";

import { Button } from "../button/index.js";

type DataTableProps<TData> = {
  data: TData[];
  variant?: "default" | "records";
  mobileLabels?: Record<string, string>;
  columns: ColumnDef<TData, unknown>[];
  emptyState?: ReactNode;
  className?: string;
  tableClassName?: string;
  getRowId?: (row: TData) => string;
  getRowProps?: (row: TData) => HTMLAttributes<HTMLTableRowElement>;
  onRowClick?: (row: TData) => void;
  enableColumnResizing?: boolean;
  columnResizeMode?: "onChange" | "onEnd";
};

export function DataTable<TData>({
  data,
  variant = "default",
  mobileLabels,
  columns,
  emptyState,
  className,
  tableClassName,
  getRowId,
  getRowProps,
  onRowClick,
  enableColumnResizing = true,
  columnResizeMode = "onChange",
}: DataTableProps<TData>) {
  const table = useReactTable({
    data,
    columns,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    enableColumnResizing,
    columnResizeMode,
  });

  const records = variant === "records";

  return (
    <div
      className={
        records
          ? "overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest px-4 min-[500px]:px-5 md:px-0"
          : className
      }
    >
      <table
        role={records ? "table" : undefined}
        className={
          records
            ? "block w-full text-start text-body-md md:table md:table-fixed md:border-collapse"
            : (tableClassName ?? "w-full border-collapse text-left text-body-md")
        }
      >
        <TableHead table={table} records={records} />
        <TableBody
          table={table}
          emptyState={emptyState}
          getRowProps={getRowProps}
          onRowClick={onRowClick}
          records={records}
          mobileLabels={mobileLabels}
        />
      </table>
    </div>
  );
}

function TableHead<TData>({ table, records }: { table: Table<TData>; records: boolean }) {
  return (
    <thead
      role={records ? "rowgroup" : undefined}
      className={
        records
          ? "sr-only text-label-md text-on-surface-variant md:not-sr-only md:table-header-group"
          : "border-b border-outline-variant bg-surface-container-lowest font-label-md text-label-md uppercase text-on-surface-variant"
      }
    >
      {table.getHeaderGroups().map((headerGroup) => (
        <tr key={headerGroup.id} role={records ? "row" : undefined}>
          {headerGroup.headers.map((header) => (
            <th
              key={header.id}
              role={records ? "columnheader" : undefined}
              scope="col"
              className={
                records
                  ? "border-b border-outline-variant bg-surface-container-low px-4 py-3 text-start font-semibold"
                  : "relative overflow-hidden border-r border-outline-variant/40 px-6 py-5 text-left font-label-md text-label-md uppercase tracking-wider text-on-surface-variant last:border-r-0"
              }
              style={{ width: records ? (header.column.id === "actions" ? "4.25rem" : undefined) : header.getSize() }}
            >
              {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
              {header.column.getCanResize() && (
                <Button
                  type="button"
                  onMouseDown={header.getResizeHandler()}
                  onTouchStart={header.getResizeHandler()}
                  variant="resize-handle"
                  aria-pressed={header.column.getIsResizing()}
                  aria-label="Resize column"
                />
              )}
            </th>
          ))}
        </tr>
      ))}
    </thead>
  );
}

function TableBody<TData>({
  table,
  emptyState,
  getRowProps,
  onRowClick,
  records,
  mobileLabels,
}: {
  table: Table<TData>;
  records: boolean;
  mobileLabels?: Record<string, string>;
  emptyState?: ReactNode;
  getRowProps?: (row: TData) => HTMLAttributes<HTMLTableRowElement>;
  onRowClick?: (row: TData) => void;
}) {
  const rows = table.getRowModel().rows;

  if (rows.length === 0) {
    return (
      <tbody>
        <tr>
          <td className="px-8 py-10 text-body-md text-on-surface-variant" colSpan={table.getAllLeafColumns().length}>
            {emptyState ?? "No rows found."}
          </td>
        </tr>
      </tbody>
    );
  }

  return (
    <tbody
      role={records ? "rowgroup" : undefined}
      className={
        records ? "block divide-y divide-outline-variant md:table-row-group" : "divide-y divide-outline-variant"
      }
    >
      {rows.map((row) => {
        const rowProps = getRowProps?.(row.original);
        const handleClick = onRowClick
          ? (event: MouseEvent<HTMLTableRowElement>) => {
              rowProps?.onClick?.(event);
              if (canActivateRow(event)) onRowClick(row.original);
            }
          : rowProps?.onClick;
        return (
          <tr
            {...rowProps}
            key={row.id}
            role={rowProps?.role ?? (records ? "row" : undefined)}
            className={[
              rowProps?.className ??
                (records
                  ? "relative block py-3.5 transition-colors md:table-row md:h-20 md:hover:bg-surface-container-low/80"
                  : "h-16 bg-surface-container-lowest transition-colors hover:bg-surface-container-low/80"),
              onRowClick && "cursor-pointer hover:bg-surface-container-low/80 focus-within:bg-surface-container-low/80",
            ]
              .filter(Boolean)
              .join(" ")}
            onClick={handleClick}
          >
            {row.getVisibleCells().map((cell) => (
              <td
                key={cell.id}
                role={records ? "cell" : undefined}
                className={
                  records
                    ? recordCellClass(cell.column.id)
                    : "max-w-0 overflow-hidden border-r border-outline-variant/25 px-6 py-5 align-middle last:border-r-0"
                }
                style={records ? undefined : { width: cell.column.getSize() }}
              >
                {records && mobileLabels?.[cell.column.id] ? (
                  <>
                    <span aria-hidden="true" className="text-label-md text-on-surface-variant md:hidden">
                      {mobileLabels[cell.column.id]}
                    </span>
                    <div className="min-w-0 break-words [overflow-wrap:anywhere]">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </div>
                  </>
                ) : (
                  flexRender(cell.column.columnDef.cell, cell.getContext())
                )}
              </td>
            ))}
          </tr>
        );
      })}
    </tbody>
  );
}

function canActivateRow(event: MouseEvent<HTMLTableRowElement>) {
  const { currentTarget, target } = event;
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return false;
  if (!(target instanceof Element) || !currentTarget.contains(target)) return false;
  const control = target.closest(
    "a, button, input, select, textarea, label, summary, [contenteditable], [role='button'], [role='link'], [tabindex]"
  );
  if (control && control !== currentTarget && currentTarget.contains(control)) return false;
  const selection = currentTarget.ownerDocument.getSelection();
  return !selection || selection.isCollapsed || !currentTarget.contains(selection.anchorNode);
}

function recordCellClass(id: string) {
  const desktop = "md:static md:table-cell md:px-4 md:py-2 md:align-middle";
  if (id === "identity") return `mb-1.5 block pe-12 ${desktop}`;
  if (id === "actions") return `absolute end-0 top-3 block ${desktop}`;
  return `grid grid-cols-[100px_minmax(0,1fr)] items-baseline gap-x-2.5 py-1 ${desktop}`;
}
