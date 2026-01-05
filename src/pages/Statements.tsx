import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Printer, Search, FileText } from "lucide-react";
import { format, subDays, startOfYear, endOfYear } from "date-fns";
import { DateRange } from "react-day-picker";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useRequireShul } from "@/contexts/ShulContext";

export default function Statements() {
    const { activeShulId: shulId } = useRequireShul();
    const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
    const [dateRange, setDateRange] = useState<DateRange | undefined>({
        from: startOfYear(new Date()),
        to: new Date(),
    });

    // Search state for member combobox (simplified as Select for MVP or need async?)
    // Using simplified fetching of all people for now. 
    // TODO: Use the Async Combobox we built for EnterAliyahs if list is huge.
    // For MVP, standard Select is fine if < 1000 members, but let's use a search input + list if needed.
    // Actually, 'People' page uses pagination.
    // Let's implement a simple "Search People" input that filters the dropdown.

    const [searchTerm, setSearchTerm] = useState("");

    const { data: people, isLoading: peopleLoading } = useQuery({
        queryKey: ['people_search', searchTerm],
        queryFn: async () => {
            if (!searchTerm) return [];
            const { data, error } = await supabase
                .from('people')
                .select('id, first_name, last_name, email')
                .eq('shul_id', shulId)
                .or(`first_name.ilike.%${searchTerm}%,last_name.ilike.%${searchTerm}%,email.ilike.%${searchTerm}%`)
                .limit(10);
            if (error) throw error;
            return data;
        },
        enabled: searchTerm.length > 1
    });

    const { data: statementData, isLoading: statementLoading, refetch: generateStatement } = useQuery({
        queryKey: ['statement', selectedPersonId, dateRange],
        queryFn: async () => {
            if (!selectedPersonId || !dateRange?.from || !dateRange?.to) return null;

            // Call RPC
            const { data, error } = await supabase.rpc('get_statement_data', {
                p_shul_id: shulId,
                p_person_id: selectedPersonId,
                p_start_date: dateRange.from.toISOString(),
                p_end_date: dateRange.to.toISOString()
            });

            if (error) throw error;
            return data as { opening_balance: number, transactions: any[] };
        },
        enabled: false // Only run on button click
    });

    const calculateRunningBalance = () => {
        if (!statementData) return [];
        let balance = statementData.opening_balance;
        return statementData.transactions.map((t: any) => {
            balance += t.effect;
            return { ...t, balance };
        });
    };

    const rows = calculateRunningBalance();
    const closingBalance = rows.length > 0 ? rows[rows.length - 1].balance : (statementData?.opening_balance || 0);

    return (
        <div className="container mx-auto p-6 space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-bold tracking-tight">Statements</h1>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Generate Statement</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-2">
                            <Label>Member Search</Label>
                            <div className="relative">
                                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Type name..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="pl-8"
                                />
                            </div>
                            {searchTerm.length > 1 && people && (
                                <div className="absolute z-10 w-[300px] mt-1 bg-popover border rounded-md shadow-md">
                                    {people.map(p => (
                                        <div
                                            key={p.id}
                                            className="p-2 hover:bg-muted cursor-pointer text-sm"
                                            onClick={() => {
                                                setSelectedPersonId(p.id);
                                                setSearchTerm(`${p.first_name} ${p.last_name}`);
                                            }}
                                        >
                                            {p.first_name} {p.last_name}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="space-y-2">
                            <Label>Date Range</Label>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant={"outline"}
                                        className={cn(
                                            "w-full justify-start text-left font-normal",
                                            !dateRange && "text-muted-foreground"
                                        )}
                                    >
                                        <Calendar className="mr-2 h-4 w-4" />
                                        {dateRange?.from ? (
                                            dateRange.to ? (
                                                <>
                                                    {format(dateRange.from, "LLL dd, y")} -{" "}
                                                    {format(dateRange.to, "LLL dd, y")}
                                                </>
                                            ) : (
                                                format(dateRange.from, "LLL dd, y")
                                            )
                                        ) : (
                                            <span>Pick a date</span>
                                        )}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar
                                        initialFocus
                                        mode="range"
                                        defaultMonth={dateRange?.from}
                                        selected={dateRange}
                                        onSelect={setDateRange}
                                        numberOfMonths={2}
                                    />
                                </PopoverContent>
                            </Popover>
                        </div>

                        <div className="flex items-end">
                            <Button
                                className="w-full"
                                onClick={() => generateStatement()}
                                disabled={!selectedPersonId || !dateRange?.from || !dateRange?.to || statementLoading}
                            >
                                {statementLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
                                Generate Activity Report
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {statementData && (
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <div>
                            <CardTitle>Statement Preview</CardTitle>
                            <p className="text-sm text-muted-foreground mt-1">
                                Opening Balance: <strong>${statementData.opening_balance.toFixed(2)}</strong>
                            </p>
                        </div>
                        <Button variant="outline">
                            <Printer className="mr-2 h-4 w-4" /> Print PDF
                        </Button>
                    </CardHeader>
                    <CardContent>
                        <div className="rounded-md border">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b bg-muted/50">
                                        <th className="p-3 text-left font-medium">Date</th>
                                        <th className="p-3 text-left font-medium">Transaction</th>
                                        <th className="p-3 text-left font-medium">Description</th>
                                        <th className="p-3 text-right font-medium">Amount</th>
                                        <th className="p-3 text-right font-medium">Balance</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="p-4 text-center text-muted-foreground">
                                                No activity found in this period.
                                            </td>
                                        </tr>
                                    ) : (
                                        rows.map((row: any, i: number) => (
                                            <tr key={i} className="border-b last:border-0 hover:bg-muted/5">
                                                <td className="p-3">{format(new Date(row.date), "MM/dd/yyyy")}</td>
                                                <td className="p-3 capitalize">{row.type}</td>
                                                <td className="p-3">{row.description}</td>
                                                <td className={cn("p-3 text-right", row.effect < 0 ? "text-green-600" : "")}>
                                                    {row.effect < 0 ? "-" : ""}${Math.abs(row.amount).toFixed(2)}
                                                </td>
                                                <td className="p-3 text-right font-medium">${row.balance.toFixed(2)}</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                                <tfoot className="bg-muted/50 font-medium">
                                    <tr>
                                        <td colSpan={4} className="p-3 text-right">Closing Balance</td>
                                        <td className="p-3 text-right">${closingBalance.toFixed(2)}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
