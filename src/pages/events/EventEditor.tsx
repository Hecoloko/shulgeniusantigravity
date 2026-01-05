import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useShulContext } from "@/contexts/ShulContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, Save, Loader2, Calendar as CalendarIcon, Ticket, MapPin } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { EventTicketsManager } from "@/components/events/EventTicketsManager";

export default function EventEditor() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { activeShul } = useShulContext();
    const queryClient = useQueryClient();
    const isNew = id === 'new';

    const [formData, setFormData] = useState({
        title: "",
        description: "",
        start_date: "",
        end_date: "",
        location_name: "",
        location_address: "",
        is_public: true,
        registration_enabled: false,
    });

    // Fetch Event if editing
    const { data: event, isLoading: isLoadingEvent } = useQuery({
        queryKey: ['event', id],
        queryFn: async () => {
            if (isNew) return null;
            const { data, error } = await supabase.from('events').select('*').eq('id', id).single();
            if (error) throw error;
            return data;
        },
        enabled: !isNew && !!id
    });

    useEffect(() => {
        if (event) {
            setFormData({
                title: event.title,
                description: event.description || "",
                start_date: event.start_date ? format(new Date(event.start_date), "yyyy-MM-dd'T'HH:mm") : "",
                end_date: event.end_date ? format(new Date(event.end_date), "yyyy-MM-dd'T'HH:mm") : "",
                location_name: event.location_name || "",
                location_address: event.location_address || "",
                is_public: event.is_public ?? true,
                registration_enabled: event.registration_enabled ?? false,
            });
        }
    }, [event]);

    // Mutation to save
    const saveMutation = useMutation({
        mutationFn: async (data: typeof formData) => {
            const payload = {
                ...data,
                shul_id: activeShul?.id,
                // Ensure dates are ISO
                start_date: new Date(data.start_date).toISOString(),
                end_date: data.end_date ? new Date(data.end_date).toISOString() : null,
            };

            if (isNew) {
                const { data: newEvent, error } = await supabase.from('events').insert(payload).select().single();
                if (error) throw error;
                return newEvent;
            } else {
                const { data: updatedEvent, error } = await supabase.from('events').update(payload).eq('id', id).select().single();
                if (error) throw error;
                return updatedEvent;
            }
        },
        onSuccess: (data) => {
            toast.success(isNew ? "Event created successfully" : "Event updated successfully");
            queryClient.invalidateQueries({ queryKey: ['events'] });
            if (isNew) {
                navigate(`/events/${data.id}`); // Stay on page to add tickets
            }
        },
        onError: (error: any) => {
            toast.error(error.message || "Failed to save event");
        }
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.title || !formData.start_date) {
            toast.error("Title and Start Date are required");
            return;
        }
        saveMutation.mutate(formData);
    };

    if (isLoadingEvent) return <div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>;

    return (
        <div className="container mx-auto py-8 max-w-4xl">
            <Button variant="ghost" className="mb-4" onClick={() => navigate("/events")}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Back to Events
            </Button>

            <div className="flex justify-between items-center mb-8">
                <h1 className="text-3xl font-bold">{isNew ? "Create New Event" : "Edit Event"}</h1>
                <Button onClick={handleSubmit} disabled={saveMutation.isPending}>
                    {saveMutation.isPending ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />}
                    Save Changes
                </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {/* Left Column: Main Details */}
                <div className="md:col-span-2 space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Event Details</CardTitle>
                            <CardDescription>Basic information about the event</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="title">Event Title *</Label>
                                <Input
                                    id="title"
                                    value={formData.title}
                                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                                    placeholder="e.g. Annual Gala Dinner"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="start_date">Start Date *</Label>
                                    <Input
                                        id="start_date"
                                        type="datetime-local"
                                        value={formData.start_date}
                                        onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="end_date">End Date</Label>
                                    <Input
                                        id="end_date"
                                        type="datetime-local"
                                        value={formData.end_date}
                                        onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="description">Description</Label>
                                <Textarea
                                    id="description"
                                    value={formData.description}
                                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                    placeholder="Describe your event..."
                                    className="min-h-[150px]"
                                />
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Location</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="location_name">Location Name</Label>
                                <Input
                                    id="location_name"
                                    value={formData.location_name}
                                    onChange={(e) => setFormData({ ...formData, location_name: e.target.value })}
                                    placeholder="e.g. Main Sanctuary"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="location_address">Address (Optional)</Label>
                                <Input
                                    id="location_address"
                                    value={formData.location_address}
                                    onChange={(e) => setFormData({ ...formData, location_address: e.target.value })}
                                    placeholder="123 Main St, City, State"
                                />
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Right Column: Settings & Tickets */}
                <div className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Settings</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="flex items-center justify-between">
                                <div className="space-y-0.5">
                                    <Label>Public Event</Label>
                                    <div className="text-xs text-muted-foreground">Visible on public site</div>
                                </div>
                                <Switch
                                    checked={formData.is_public}
                                    onCheckedChange={(c) => setFormData({ ...formData, is_public: c })}
                                />
                            </div>
                            <Separator />
                            <div className="flex items-center justify-between">
                                <div className="space-y-0.5">
                                    <Label>Registration</Label>
                                    <div className="text-xs text-muted-foreground">Allow users to sign up</div>
                                </div>
                                <Switch
                                    checked={formData.registration_enabled}
                                    onCheckedChange={(c) => setFormData({ ...formData, registration_enabled: c })}
                                />
                            </div>
                        </CardContent>
                    </Card>

                    {!isNew && (
                        <Card>
                            {!isNew && id && (
                                <EventTicketsManager eventId={id} />
                            )}      </Card>
                    )}
                </div>
            </div>
        </div>
    );
}
