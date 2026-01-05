
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Columns } from "lucide-react";

export type ColumnId = "id" | "name" | "gender" | "contact" | "location" | "balance" | "dob" | "spouse" | "jewish" | "tags" | "financials";

export const memberColumns: { id: ColumnId; label: string }[] = [
    { id: "id", label: "ID" },
    { id: "name", label: "Name" },
    { id: "gender", label: "Gender" },
    { id: "contact", label: "Contact Info" },
    { id: "location", label: "Location" },
    { id: "balance", label: "Balance" },
    { id: "dob", label: "Date of Birth" },
    { id: "spouse", label: "Spouse" },
    { id: "jewish", label: "Jewish Info" },
    { id: "tags", label: "Tags / Meta" },
    { id: "financials", label: "Last Donation / Login" },
];

interface MemberColumnsMenuProps {
    visibleColumns: ColumnId[];
    onToggleColumn: (id: ColumnId) => void;
}

export const MemberColumnsMenu = ({ visibleColumns, onToggleColumn }: MemberColumnsMenuProps) => {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" className="ml-2 border-dashed shadow-sm">
                    <Columns className="mr-2 h-4 w-4" />
                    Columns
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56" align="end">
                <DropdownMenuLabel>Toggle Columns</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {memberColumns.map((col) => (
                    <DropdownMenuCheckboxItem
                        key={col.id}
                        checked={visibleColumns.includes(col.id)}
                        onCheckedChange={() => onToggleColumn(col.id)}
                    >
                        {col.label}
                    </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
