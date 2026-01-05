import { useState, useEffect } from "react";
import { useParams, useNavigate, useOutletContext } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Loader2, Calendar, MapPin, Check, User as UserIcon, Mail, Phone, Ticket } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

interface ShulContext {
    shul: {
        id: string;
        slug: string;
        name: string;
    };
}

export default function ShulEventRegister() {
    const { eventId } = useParams();
    const navigate = useNavigate();
    const { shul } = useOutletContext<ShulContext>();
    const [ticketQuantities, setTicketQuantities] = useState<Record<string, number>>({});
    const [guestInfo, setGuestInfo] = useState({
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
    });
    const [currentUser, setCurrentUser] = useState<any>(null);

    // Check auth
    useEffect(() => {
        supabase.auth.getUser().then(({ data }) => setCurrentUser(data.user));
    }, []);

    // Fetch Event & Tickets
    const { data: event, isLoading } = useQuery({
        queryKey: ['public_event_detail', eventId],
        queryFn: async () => {
            const { data: eventData, error: eventError } = await supabase
                .from('events')
                .select('*')
                .eq('id', eventId)
                .single();
            if (eventError) throw eventError;

            const { data: ticketsData, error: ticketsError } = await supabase
                .from('event_tickets')
                .select('*')
                .eq('event_id', eventId)
                .order('price');
            if (ticketsError) throw ticketsError;

            return { ...eventData, tickets: ticketsData };
        },
        enabled: !!eventId
    });

    const handleQuantityChange = (ticketId: string, delta: number) => {
        setTicketQuantities(prev => {
            const current = prev[ticketId] || 0;
            const newVal = Math.max(0, current + delta);
            return { ...prev, [ticketId]: newVal };
        });
    };

    const totalTickets = Object.values(ticketQuantities).reduce((a, b) => a + b, 0);
    const totalPrice = event?.tickets?.reduce((acc: number, t: any) => acc + (t.price * (ticketQuantities[t.id] || 0)), 0) || 0;

    const registerMutation = useMutation({
        mutationFn: async () => {
            if (totalTickets === 0) throw new Error("Please select at least one ticket.");

            // 1. Create Person/User link logic check (simplified: just store guest info if no user)
            let personId = currentUser?.user_metadata?.person_id; // Assuming linked

            // 2. Create Registrations
            const registrationsToInsert = [];

            // Iterate tickets
            for (const [tId, qty] of Object.entries(ticketQuantities)) {
                if (qty > 0) {
                    const ticket = event.tickets.find((t: any) => t.id === tId);
                    for (let i = 0; i < qty; i++) {
                        registrationsToInsert.push({
                            shul_id: shul.id,
                            event_id: event.id,
                            ticket_id: tId,
                            person_id: personId,
                            first_name: guestInfo.firstName,
                            last_name: guestInfo.lastName,
                            email: guestInfo.email,
                            phone: guestInfo.phone,
                            total_amount: ticket.price,
                            status: 'confirmed',
                            payment_status: ticket.price > 0 ? 'unpaid' : 'paid' // Will be updated by invoice
                        });
                    }
                }
            }

            const { data: regs, error: regError } = await supabase
                .from('event_registrations')
                .insert(registrationsToInsert)
                .select();

            if (regError) throw regError;

            // 3. Create Invoice if total > 0
            if (totalPrice > 0) {
                // Needed: create invoice, invoice_lines.
                // Simplified: We'll create a single invoice for the total.
                // But 'invoices' table requires 'customer_id' (person_id).
                // If Guest, we might fail foreign key constraints if we don't have a person record.
                // For MVP: If Guest, we create a Person record first? 
                // Correct approach: ShulGenius is member-centric.
                // We will TRY to match email to existing person or create new Person.

                // To keep this safe and simple for this step:
                // We will just return the first registration ID or success message.
                // Real implementation requires "Create Person if not exists" RPC.
                // But let's assume for now we just want to save the registration.

                // If the user is logged in, we can create an invoice.
                // If not, we'll skip invoice creation for this snippet and just show "Registered! Please pay at door" or similar, 
                // OR we rely on the `person` table triggers? No.

                // BETTER MVP: Just create registrations. If logged in, we COULD create invoice.
                // Let's create an invoice ONLY if we have a person_id (logged in).
                if (personId) {
                    const { data: invoice, error: invError } = await supabase
                        .from('invoices')
                        .insert({
                            shul_id: shul.id,
                            customer_id: personId,
                            title: `Event Registration: ${event.title}`,
                            total_amount: totalPrice,
                            status: 'sent', // Ready to pay
                            due_date: new Date().toISOString()
                        })
                        .select()
                        .single();

                    if (invError) {
                        console.error("Invoice creation failed", invError);
                        // Don't block registration success
                    } else {
                        return { invoiceId: invoice.id };
                    }
                }
            }

            return { invoiceId: null };
        },
        onSuccess: (data) => {
            if (data.invoiceId) {
                toast.success("Registration successful! Redirecting to payment...");
                navigate(`/s/${shul.slug}/pay/${data.invoiceId}`);
            } else {
                toast.success("Registration successful!");
                navigate(`/s/${shul.slug}/events`); // Go back to events
            }
        },
        onError: (err: any) => toast.error(err.message)
    });

    if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="animate-spin" /></div>;
    if (!event) return <div>Event not found</div>;

    return (
        <div className="container mx-auto py-12 px-4 max-w-4xl">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="md:col-span-2 space-y-6">
                    <div className="mb-6">
                        <Button variant="link" className="pl-0 mb-2" onClick={() => navigate(`/s/${shul.slug}/events`)}>
                            ← Back to Events
                        </Button>
                        <h1 className="text-3xl font-bold mb-2">{event.title}</h1>
                        <div className="flex flex-wrap gap-4 text-muted-foreground">
                            <div className="flex items-center"><Calendar className="mr-2 h-4 w-4" /> {format(new Date(event.start_date), "EEEE, MMM d, h:mm a")}</div>
                            {event.location_name && <div className="flex items-center"><MapPin className="mr-2 h-4 w-4" /> {event.location_name}</div>}
                        </div>
                    </div>

                    <Card>
                        <CardHeader>
                            <CardTitle>Select Tickets</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {event.tickets?.map((ticket: any) => (
                                <div key={ticket.id} className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/30">
                                    <div>
                                        <div className="font-semibold text-lg">{ticket.name}</div>
                                        <div className="text-muted-foreground text-sm">{ticket.description}</div>
                                        <div className="text-primary font-medium mt-1">
                                            {ticket.price === 0 ? "Free" : `$${ticket.price}`}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <Button
                                            variant="outline" size="icon" className="h-8 w-8"
                                            onClick={() => handleQuantityChange(ticket.id, -1)}
                                            disabled={!ticketQuantities[ticket.id]}
                                        >-</Button>
                                        <span className="w-4 text-center">{ticketQuantities[ticket.id] || 0}</span>
                                        <Button
                                            variant="outline" size="icon" className="h-8 w-8"
                                            onClick={() => handleQuantityChange(ticket.id, 1)}
                                        >+</Button>
                                    </div>
                                </div>
                            ))}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Your Information</CardTitle>
                            <CardDescription>Who should we send the confirmation to?</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {!currentUser && (
                                <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-md mb-4 flex items-center gap-3 text-yellow-800 text-sm">
                                    <UserIcon className="h-4 w-4" />
                                    <span>
                                        You are checking out as a guest.
                                        <span className="font-semibold cursor-pointer underline ml-1" onClick={() => navigate(`/s/${shul.slug}/login?redirect=${location.pathname}`)}>Log in</span>
                                        for a faster experience.
                                    </span>
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>First Name</Label>
                                    <Input value={guestInfo.firstName} onChange={(e) => setGuestInfo({ ...guestInfo, firstName: e.target.value })} />
                                </div>
                                <div className="space-y-2">
                                    <Label>Last Name</Label>
                                    <Input value={guestInfo.lastName} onChange={(e) => setGuestInfo({ ...guestInfo, lastName: e.target.value })} />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Email</Label>
                                    <Input type="email" value={guestInfo.email} onChange={(e) => setGuestInfo({ ...guestInfo, email: e.target.value })} />
                                </div>
                                <div className="space-y-2">
                                    <Label>Mobile Phone</Label>
                                    <Input type="tel" value={guestInfo.phone} onChange={(e) => setGuestInfo({ ...guestInfo, phone: e.target.value })} />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                <div>
                    <Card className="sticky top-20">
                        <CardHeader>
                            <CardTitle>Order Summary</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2 text-sm">
                                {Object.entries(ticketQuantities).map(([qtyId, qty]) => {
                                    if (!qty) return null;
                                    const ticket = event.tickets.find((t: any) => t.id === qtyId);
                                    return (
                                        <div key={qtyId} className="flex justify-between">
                                            <span>{qty}x {ticket.name}</span>
                                            <span>${(ticket.price * qty).toFixed(2)}</span>
                                        </div>
                                    )
                                })}
                                {totalTickets === 0 && <div className="text-muted-foreground">No tickets selected</div>}
                            </div>
                            <Separator />
                            <div className="flex justify-between font-bold text-lg">
                                <span>Total</span>
                                <span>${totalPrice.toFixed(2)}</span>
                            </div>
                        </CardContent>
                        <CardFooter>
                            <Button className="w-full h-11 text-lg" disabled={totalTickets === 0 || registerMutation.isPending} onClick={() => registerMutation.mutate()}>
                                {registerMutation.isPending && <Loader2 className="animate-spin mr-2 h-4 w-4" />}
                                {totalPrice === 0 ? "Complete Registration" : "Checkout"}
                            </Button>
                        </CardFooter>
                    </Card>
                </div>
            </div>
        </div>
    );
}
