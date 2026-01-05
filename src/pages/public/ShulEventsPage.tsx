import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Calendar, MapPin, Loader2, ArrowRight } from "lucide-react";
import { format } from "date-fns";

interface ShulContext {
    shul: {
        id: string;
        name: string;
        slug: string;
    };
}

export default function ShulEventsPage() {
    const { shul } = useOutletContext<ShulContext>();

    const { data: events, isLoading } = useQuery({
        queryKey: ['public_events', shul.id],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('events')
                .select('*')
                .eq('shul_id', shul.id)
                .eq('is_public', true)
                .gte('start_date', new Date().toISOString())
                .order('start_date', { ascending: true });

            if (error) throw error;
            return data;
        }
    });

    if (isLoading) {
        return (
            <div className="min-h-[50vh] flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="py-12 bg-muted/10 min-h-screen">
            <div className="container mx-auto px-4">
                <div className="text-center mb-12">
                    <h1 className="text-4xl font-bold text-primary mb-4">Upcoming Events</h1>
                    <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
                        Join us for our upcoming community events. secure your spot today!
                    </p>
                </div>

                {events?.length === 0 ? (
                    <div className="text-center py-16 bg-card rounded-lg border shadow-sm max-w-md mx-auto">
                        <Calendar className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
                        <h3 className="text-lg font-medium">No Upcoming Events</h3>
                        <p className="text-muted-foreground mt-2">
                            Check back soon for new announcements.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {events?.map((event) => (
                            <Card key={event.id} className="flex flex-col h-full hover:shadow-lg transition-shadow duration-300">
                                {event.image_url && (
                                    <div className="h-48 overflow-hidden rounded-t-lg">
                                        <img src={event.image_url} alt={event.title} className="w-full h-full object-cover transition-transform hover:scale-105 duration-500" />
                                    </div>
                                )}
                                <CardHeader>
                                    <div className="flex items-center text-sm text-primary font-medium mb-2">
                                        <Calendar className="mr-2 h-4 w-4" />
                                        {format(new Date(event.start_date), "MMM d, yyyy • h:mm a")}
                                    </div>
                                    <CardTitle className="text-xl line-clamp-2">{event.title}</CardTitle>
                                    <CardDescription className="line-clamp-2 mt-2">
                                        {event.description}
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="flex-grow">
                                    {event.location_name && (
                                        <div className="flex items-center text-sm text-muted-foreground">
                                            <MapPin className="mr-2 h-4 w-4 flex-shrink-0" />
                                            {event.location_name}
                                        </div>
                                    )}
                                </CardContent>
                                <CardFooter className="pt-4 border-t">
                                    {event.registration_enabled ? (
                                        <Link to={`/s/${shul.slug}/events/${event.id}`} className="w-full">
                                            <Button className="w-full">
                                                Get Tickets <ArrowRight className="ml-2 h-4 w-4" />
                                            </Button>
                                        </Link>
                                    ) : (
                                        <Button variant="outline" className="w-full" disabled>
                                            Registration Closed
                                        </Button>
                                    )}
                                </CardFooter>
                            </Card>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
