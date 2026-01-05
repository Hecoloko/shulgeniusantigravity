import * as React from "react"
import { Check, ChevronsUpDown, Loader2, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandItem,
    CommandList,
} from "@/components/ui/command"
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"
import { supabase } from "@/integrations/supabase/client"
import { Input } from "@/components/ui/input"

export interface Person {
    id: string;
    first_name: string;
    last_name: string;
    hebrew_name?: string;
}

interface AsyncPersonSelectProps {
    value: string;
    onChange: (value: string) => void;
    shulId?: string; // Optional if we just query by user context rules (RLS)
    placeholder?: string;
}

export function AsyncPersonSelect({ value, onChange, placeholder = "Select member..." }: AsyncPersonSelectProps) {
    const [open, setOpen] = React.useState(false)
    const [query, setQuery] = React.useState("")
    const [debouncedQuery, setDebouncedQuery] = React.useState("")
    const [items, setItems] = React.useState<Person[]>([])
    const [loading, setLoading] = React.useState(false)
    const [selectedLabel, setSelectedLabel] = React.useState("")

    // Debounce search
    React.useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedQuery(query);
        }, 300);
        return () => clearTimeout(handler);
    }, [query]);

    // Fetch Logic
    React.useEffect(() => {
        async function fetchPeople() {
            setLoading(true);
            try {
                let req = supabase
                    .from('people')
                    .select('id, first_name, last_name, hebrew_name')
                    .order('last_name', { ascending: true })
                    .limit(20); // Always limit to 20 results

                if (debouncedQuery) {
                    // Search first name OR last name
                    req = req.or(`first_name.ilike.%${debouncedQuery}%,last_name.ilike.%${debouncedQuery}%,hebrew_name.ilike.%${debouncedQuery}%`);
                }

                const { data, error } = await req;
                if (!error && data) {
                    setItems(data);
                }
            } finally {
                setLoading(false);
            }
        }

        if (open) {
            // Only fetch if open
            fetchPeople();
        }
    }, [debouncedQuery, open]);

    // Resolve selected label
    React.useEffect(() => {
        async function resolve() {
            if (!value) {
                setSelectedLabel("");
                return;
            }
            // If the selected item is in our current list, use it
            const found = items.find(i => i.id === value);
            if (found) {
                setSelectedLabel(`${found.first_name} ${found.last_name}`);
                return;
            }
            // Otherwise fetch it specifically (for initial load)
            const { data } = await supabase.from('people').select('first_name, last_name').eq('id', value).single();
            if (data) {
                setSelectedLabel(`${data.first_name} ${data.last_name}`);
            }
        }
        resolve();
    }, [value, items]);


    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={open}
                    className="w-full justify-between"
                >
                    {selectedLabel || placeholder}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[300px] p-0" align="start">
                <Command shouldFilter={false}> {/* Disable client-side filtering since we do it server-side */}
                    <div className="flex items-center border-b px-3" cmdk-input-wrapper="">
                        <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                        <Input
                            className="flex h-11 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 border-0 focus-visible:ring-0 px-0"
                            placeholder="Type to search..."
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                        />
                    </div>
                    <CommandList>
                        {loading && (
                            <div className="py-6 text-center text-sm text-muted-foreground flex items-center justify-center">
                                <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading...
                            </div>
                        )}
                        {!loading && items.length === 0 && (
                            <CommandEmpty>No members found.</CommandEmpty>
                        )}
                        {!loading && items.map((item) => (
                            <CommandItem
                                key={item.id}
                                value={item.id}
                                onSelect={(currentValue) => {
                                    onChange(item.id)
                                    setOpen(false)
                                }}
                            >
                                <Check
                                    className={cn(
                                        "mr-2 h-4 w-4",
                                        value === item.id ? "opacity-100" : "opacity-0"
                                    )}
                                />
                                <div className="flex flex-col">
                                    <span>{item.first_name} {item.last_name}</span>
                                    {item.hebrew_name && <span className="text-xs text-muted-foreground">{item.hebrew_name}</span>}
                                </div>
                            </CommandItem>
                        ))}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    )
}
