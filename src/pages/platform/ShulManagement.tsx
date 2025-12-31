import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, ExternalLink, MoreHorizontal, LogIn } from "lucide-react";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useShulContext } from "@/contexts/ShulContext";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

export default function ShulManagement() {
    const [searchTerm, setSearchTerm] = useState("");
    const { setActiveShul } = useShulContext();
    const navigate = useNavigate();

    const { data: shuls, isLoading } = useQuery({
        queryKey: ['platform-shuls'],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('shuls')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) {
                toast.error("Failed to fetch shuls");
                throw error;
            };
            return data;
        }
    });

    const filteredShuls = shuls?.filter(shul =>
        shul.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        shul.slug.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const handleLoginAs = (shul: any) => {
        setActiveShul(shul);
        toast.success(`Switched context to ${shul.name}`);
        navigate("/dashboard");
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-96">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-3xl font-bold tracking-tight">Shul Management</h2>
                    <p className="text-muted-foreground">
                        Manage all registered organizations
                    </p>
                </div>
            </div>

            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <CardTitle>All Shuls</CardTitle>
                        <div className="relative w-64">
                            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search shuls..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="pl-8"
                            />
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Slug</TableHead>
                                <TableHead>Location</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Created</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredShuls?.map((shul) => (
                                <TableRow key={shul.id}>
                                    <TableCell className="font-medium">{shul.name}</TableCell>
                                    <TableCell className="text-muted-foreground">/s/{shul.slug}</TableCell>
                                    <TableCell>
                                        {shul.city && shul.state
                                            ? `${shul.city}, ${shul.state}`
                                            : <span className="text-muted-foreground italic">Not set</span>
                                        }
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                                            Active
                                        </Badge>
                                    </TableCell>
                                    <TableCell>{new Date(shul.created_at).toLocaleDateString()}</TableCell>
                                    <TableCell className="text-right">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon">
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem onClick={() => handleLoginAs(shul)}>
                                                    <LogIn className="mr-2 h-4 w-4" />
                                                    Login as Admin
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => window.open(`/s/${shul.slug}`, '_blank')}>
                                                    <ExternalLink className="mr-2 h-4 w-4" />
                                                    View Public Site
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </TableCell>
                                </TableRow>
                            ))}
                            {filteredShuls?.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center h-24 text-muted-foreground">
                                        No shuls found matching your search.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
