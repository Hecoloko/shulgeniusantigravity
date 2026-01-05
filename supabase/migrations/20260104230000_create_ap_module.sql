-- Create Vendors Table
CREATE TABLE IF NOT EXISTS vendors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES shuls(id),
    name TEXT NOT NULL,
    contact_name TEXT,
    email TEXT,
    phone TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    zip TEXT,
    account_number TEXT, -- User's account number with the vendor
    tax_id TEXT,
    notes TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create Bills Table
CREATE TABLE IF NOT EXISTS bills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES shuls(id),
    vendor_id UUID NOT NULL REFERENCES vendors(id),
    bill_number TEXT, -- Vendor's invoice number
    amount NUMERIC NOT NULL DEFAULT 0,
    due_date DATE,
    date_received DATE DEFAULT CURRENT_DATE,
    status TEXT NOT NULL DEFAULT 'draft', -- draft, approved, paid, void
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create Bill Payments Table
CREATE TABLE IF NOT EXISTS bill_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES shuls(id),
    bill_id UUID NOT NULL REFERENCES bills(id),
    amount NUMERIC NOT NULL,
    payment_date DATE DEFAULT CURRENT_DATE,
    payment_method TEXT, -- check, ach, credit_card, cash
    reference_number TEXT, -- Check # or Transaction ID
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE bill_payments ENABLE ROW LEVEL SECURITY;

-- RLS Policies (Admins only)
CREATE POLICY "Admins can manage vendors" ON vendors
    FOR ALL
    USING (EXISTS (
        SELECT 1 FROM user_roles 
        WHERE user_roles.user_id = auth.uid() 
        AND user_roles.shul_id = vendors.shul_id
    ));

CREATE POLICY "Admins can manage bills" ON bills
    FOR ALL
    USING (EXISTS (
        SELECT 1 FROM user_roles 
        WHERE user_roles.user_id = auth.uid() 
        AND user_roles.shul_id = bills.shul_id
    ));

CREATE POLICY "Admins can manage bill payments" ON bill_payments
    FOR ALL
    USING (EXISTS (
        SELECT 1 FROM user_roles 
        WHERE user_roles.user_id = auth.uid() 
        AND user_roles.shul_id = bill_payments.shul_id
    ));
