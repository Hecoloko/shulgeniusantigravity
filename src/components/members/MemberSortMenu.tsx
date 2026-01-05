
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    DropdownMenuSub,
    DropdownMenuSubTrigger,
    DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu";
import { ArrowUpDown, Check } from "lucide-react";

export type SortField =
    | "id" | "member_number"
    | "created_at"
    | "first_name" | "last_name" | "title" | "gender" | "date_of_birth"
    | "spouse_first_name" | "spouse_last_name" | "spouse_title"
    | "email" | "phone" | "cell" | "sms_enabled" | "address" | "city" | "state" | "zip" | "country"
    | "hebrew_name" | "hebrew_last_name" | "kohen_levi_yisroel"
    | "company" | "tags_raw" | "notes"
    | "balance" | "last_donation" | "last_donation_date" | "last_login";

export type SortDirection = "asc" | "desc";

export interface SortConfig {
    key: SortField;
    direction: SortDirection;
}

interface MemberSortMenuProps {
    currentSort: SortConfig;
    onSortChange: (sort: SortConfig) => void;
}

export const MemberSortMenu = ({ currentSort, onSortChange }: MemberSortMenuProps) => {
    const handleSort = (key: SortField) => {
        if (currentSort.key === key) {
            // Toggle direction
            onSortChange({
                key,
                direction: currentSort.direction === "asc" ? "desc" : "asc",
            });
        } else {
            // Default new sort to ascending, except dates/financials usually desc
            const defaultDesc = ["last_donation_date", "last_donation", "balance", "created_at", "last_login"].includes(key);
            onSortChange({
                key,
                direction: defaultDesc ? "desc" : "asc",
            });
        }
    };

    const isSelected = (key: SortField) => currentSort.key === key;
    const SortIcon = ({ keyName }: { keyName: SortField }) => {
        if (!isSelected(keyName)) return null;
        return <Check className="ml-2 h-4 w-4" />;
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" className="ml-2 border-dashed shadow-sm">
                    <ArrowUpDown className="mr-2 h-4 w-4" />
                    Sort by
                    {currentSort.key && <span className="ml-1 font-normal text-muted-foreground capitalize">({currentSort.key.replace(/_/g, " ")})</span>}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56" align="end">
                <DropdownMenuLabel>Sort Members</DropdownMenuLabel>
                <DropdownMenuSeparator />

                <DropdownMenuGroup>
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground ml-2">Personal</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => handleSort("last_name")}>
                        Last Name <SortIcon keyName="last_name" />
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSort("first_name")}>
                        First Name <SortIcon keyName="first_name" />
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSort("title")}>
                        Title <SortIcon keyName="title" />
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSort("gender")}>
                        Gender <SortIcon keyName="gender" />
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSort("date_of_birth")}>
                        Date of Birth <SortIcon keyName="date_of_birth" />
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSort("member_number")}>
                        Member # <SortIcon keyName="member_number" />
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSort("id")}>
                        System ID <SortIcon keyName="id" />
                    </DropdownMenuItem>
                </DropdownMenuGroup>

                <DropdownMenuSeparator />

                <DropdownMenuGroup>
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground ml-2">Spouse</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => handleSort("spouse_last_name")}>
                        Spouse Last Name <SortIcon keyName="spouse_last_name" />
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSort("spouse_first_name")}>
                        Spouse First Name <SortIcon keyName="spouse_first_name" />
                    </DropdownMenuItem>
                </DropdownMenuGroup>

                <DropdownMenuSeparator />

                <DropdownMenuSub>
                    <DropdownMenuSubTrigger>Contact Info</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                        <DropdownMenuItem onClick={() => handleSort("email")}>
                            Email <SortIcon keyName="email" />
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleSort("phone")}>
                            Phone <SortIcon keyName="phone" />
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleSort("cell")}>
                            Cell <SortIcon keyName="cell" />
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleSort("sms_enabled")}>
                            SMS Enabled <SortIcon keyName="sms_enabled" />
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => handleSort("address")}>
                            Street Address <SortIcon keyName="address" />
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleSort("city")}>
                            City <SortIcon keyName="city" />
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleSort("state")}>
                            State <SortIcon keyName="state" />
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleSort("zip")}>
                            Zip <SortIcon keyName="zip" />
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleSort("country")}>
                            Country <SortIcon keyName="country" />
                        </DropdownMenuItem>
                    </DropdownMenuSubContent>
                </DropdownMenuSub>

                <DropdownMenuSub>
                    <DropdownMenuSubTrigger>Jewish / Community</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                        <DropdownMenuItem onClick={() => handleSort("hebrew_last_name")}>
                            Hebrew Last Name <SortIcon keyName="hebrew_last_name" />
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleSort("hebrew_name")}>
                            Hebrew First Name <SortIcon keyName="hebrew_name" />
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleSort("kohen_levi_yisroel")}>
                            Kohen/Levi/Yisroel <SortIcon keyName="kohen_levi_yisroel" />
                        </DropdownMenuItem>
                    </DropdownMenuSubContent>
                </DropdownMenuSub>

                <DropdownMenuSeparator />

                <DropdownMenuGroup>
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground ml-2">Financial / System</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => handleSort("balance")}>
                        Balance <SortIcon keyName="balance" />
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSort("last_donation_date")}>
                        Last Donation Date <SortIcon keyName="last_donation_date" />
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSort("last_donation")}>
                        Last Donation Amount <SortIcon keyName="last_donation" />
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSort("last_login")}>
                        Last Login <SortIcon keyName="last_login" />
                    </DropdownMenuItem>
                </DropdownMenuGroup>

                <DropdownMenuSeparator />

                <DropdownMenuGroup>
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground ml-2">Meta</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => handleSort("company")}>
                        Company <SortIcon keyName="company" />
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSort("tags_raw")}>
                        Tags <SortIcon keyName="tags_raw" />
                    </DropdownMenuItem>
                </DropdownMenuGroup>

            </DropdownMenuContent>
        </DropdownMenu>
    );
};
