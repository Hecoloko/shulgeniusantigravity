-- Create Events Module Tables

-- 1. Events Table
CREATE TABLE events (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),
    shul_id uuid REFERENCES shuls(id) ON DELETE CASCADE NOT NULL,
    
    title text NOT NULL,
    description text,
    image_url text,
    
    start_date timestamptz NOT NULL,
    end_date timestamptz,
    
    location_name text,
    location_address text,
    
    is_public boolean DEFAULT true,
    is_featured boolean DEFAULT false,
    registration_enabled boolean DEFAULT false,
    registration_start_date timestamptz,
    registration_end_date timestamptz
);

-- 2. Event Tickets (Types of admission)
CREATE TABLE event_tickets (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at timestamptz DEFAULT now(),
    event_id uuid REFERENCES events(id) ON DELETE CASCADE NOT NULL,
    
    name text NOT NULL, -- e.g. "General Admission", "VIP", "Member Price"
    description text,
    price numeric DEFAULT 0,
    currrency text DEFAULT 'USD',
    
    capacity integer, -- NULL means unlimited
    limit_per_order integer DEFAULT 10
);

-- 3. Event Registrations (Actual attendees)
CREATE TABLE event_registrations (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at timestamptz DEFAULT now(),
    shul_id uuid REFERENCES shuls(id) ON DELETE CASCADE NOT NULL, -- Denormalized for easy RLS/Queries
    event_id uuid REFERENCES events(id) ON DELETE CASCADE NOT NULL,
    ticket_id uuid REFERENCES event_tickets(id) ON DELETE SET NULL,
    
    -- Link to member if known
    person_id uuid REFERENCES people(id) ON DELETE SET NULL,
    
    -- Guest Info (if not logged in or buying for others)
    first_name text,
    last_name text,
    email text,
    phone text,
    
    quantity integer DEFAULT 1,
    total_amount numeric DEFAULT 0,
    
    status text DEFAULT 'confirmed', -- pending, confirmed, cancelled, waitlist
    payment_status text DEFAULT 'unpaid', -- unpaid, paid, refunded
    payment_id uuid REFERENCES payments(id) ON DELETE SET NULL
);

-- RLS Policies

-- Enable RLS
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_registrations ENABLE ROW LEVEL SECURITY;

-- EVENTS Policies
-- Public read access to public events
CREATE POLICY "Public events are viewable by everyone" ON events
    FOR SELECT USING (is_public = true);

-- Admins can view all events for their shul
CREATE POLICY "Admins can view all events for their shul" ON events
    FOR SELECT TO authenticated 
    USING (shul_id IN (
        SELECT shul_id FROM user_roles WHERE user_id = auth.uid()
    ));

-- Admins can manage events
CREATE POLICY "Admins can manage events" ON events
    FOR ALL TO authenticated
    USING (shul_id IN (
        SELECT shul_id FROM user_roles WHERE user_id = auth.uid()
    ));

-- EVENT TICKETS Policies
-- Viewable if event is viewable
CREATE POLICY "Tickets viewable if event is viewable" ON event_tickets
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM events 
            WHERE id = event_tickets.event_id 
            AND (is_public = true OR shul_id IN (SELECT shul_id FROM user_roles WHERE user_id = auth.uid()))
        )
    );

-- Admins can manage tickets
CREATE POLICY "Admins can manage tickets" ON event_tickets
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM events 
            JOIN user_roles ON events.shul_id = user_roles.shul_id
            WHERE events.id = event_tickets.event_id 
            AND user_roles.user_id = auth.uid()
        )
    );

-- REGISTRATIONS Policies
-- Admins can view all registrations
CREATE POLICY "Admins can view all registrations" ON event_registrations
    FOR ALL TO authenticated
    USING (shul_id IN (
        SELECT shul_id FROM user_roles WHERE user_id = auth.uid()
    ));

-- Public can create registrations
CREATE POLICY "Public can create registrations" ON event_registrations
    FOR INSERT WITH CHECK (true);
