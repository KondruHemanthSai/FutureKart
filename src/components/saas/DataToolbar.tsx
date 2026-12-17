import { ReactNode, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, SlidersHorizontal, Columns } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface ColumnOption {
  key: string;
  label: string;
  visible: boolean;
}

interface DataToolbarProps {
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  quickFilters?: ReactNode;
  advancedFilters?: ReactNode;
  columns?: ColumnOption[];
  onToggleColumn?: (key: string) => void;
  rightActions?: ReactNode;
}

export function DataToolbar({
  search,
  onSearchChange,
  searchPlaceholder = "Search records...",
  quickFilters,
  advancedFilters,
  columns,
  onToggleColumn,
  rightActions,
}: DataToolbarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-1 flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-8 h-9 text-sm bg-background"
          />
        </div>
        {quickFilters}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {advancedFilters && (
          <>
            <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5" onClick={() => setDrawerOpen(true)}>
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
            </Button>
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetContent className="sm:max-w-sm">
                <SheetHeader>
                  <SheetTitle>Advanced Filters</SheetTitle>
                  <SheetDescription>Refine table results without cluttering the toolbar.</SheetDescription>
                </SheetHeader>
                <div className="space-y-4">{advancedFilters}</div>
              </SheetContent>
            </Sheet>
          </>
        )}

        {columns && onToggleColumn && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5">
                <Columns className="h-3.5 w-3.5" />
                Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Toggle Columns</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {columns.map((c) => (
                <DropdownMenuItem key={c.key} onClick={() => onToggleColumn(c.key)}>
                  <input type="checkbox" readOnly checked={c.visible} className="mr-1.5" />
                  {c.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {rightActions}
      </div>
    </div>
  );
}
