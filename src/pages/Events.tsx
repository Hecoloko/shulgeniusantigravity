import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useShulContext } from "@/contexts/ShulContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Calendar, Plus, MapPin, Users, Loader2, ArrowRight } from "lucide-react";
import { format } from "date-fns";

type Event = {
    id: string;
    title: string;
    start_date: string;
    end_date: string | null;
    location_name: string | null;
    is_public: boolean;
    registration_enabled: boolean;
    event_registrations: { count: number }[];
};

export default function Events() {
    const navigate = useNavigate();
    const { activeShul } = useShulContext();

    const { data: events, isLoading } = useQuery({
        queryKey: ['events', activeShul?.id],
        queryFn: async () => {
            if (!activeShul?.id) return [];

            const { data, error } = await supabase
                .from('events')
                .select(`
          *,
          event_registrations:event_registrations(count)
        `)
                .eq('shul_id', activeShul.id)
                .order('start_date', { ascending: true });

            if (error) throw error;
            return data as any[];
        },
        enabled: !!activeShul?.id
    });

    if (!activeShul) return null;

    return (
        <div className="container mx-auto py-8">
            <div className="flex justify-between items-center mb-8">
                <div>
                    <h1 className="text-3xl font-bold">Events</h1>
                    <p className="text-muted-foreground">Manage your upcoming events and registrations</p>
                </div>
                <Button onClick={() => navigate("/events/new")}>
                    <Plus className="mr-2 h-4 w-4" />
                    Create Event
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center">
                        <Calendar className="mr-2 h-5 w-5" />
                        Upcoming Events
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="flex justify-center py-8">
                            <Loader2 className="h-8 w-8 animate-spin text-primary" />
                        </div>
                    ) : events?.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                            No events found. Create your first event to get started.
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Title</TableHead>
                                    <TableHead>Location</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Registered</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {events?.map((event: any) => (
                                    <TableRow key={event.id} className="cursor-pointer hover:bg-muted/50" onClick={() => navigate(`/events/${event.id}`)}>
                                        <TableCell>
                                            <div className="font-medium">
                                                {format(new Date(event.start_date), "MMM d, yyyy")}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {format(new Date(event.start_date), "h:mm a")}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <span className="font-semibold">{event.title}</span>
                                        </TableCell>
                                        <TableCell>
                                            {event.location_name && (
                                                <div className="flex items-center text-sm text-muted-foreground">
                                                    <MapPin className="mr-1 h-3 w-3" />
                                                    {event.location_name}
                                                </div>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex gap-2">
                                                {event.is_public ? (
                                                    <Badge variant="secondary" className="bg-green-100 text-green-800 hover:bg-green-100">Public</Badge>
                                                ) : (
                                                    <Badge variant="outline">Private</Badge>
                                                )}
                                                {event.registration_enabled && (
                                                    <Badge variant="secondary" className="bg-blue-100 text-blue-800 hover:bg-blue-100">Reg Open</Badge>
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center">
                                                <Users className="mr-1 h-3 w-3 text-muted-foreground" />
                                                {event.event_registrations?.[0]?.count || 0}
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="ghost" size="sm">
                                                Edit <ArrowRight className="ml-2 h-3 w-3" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
