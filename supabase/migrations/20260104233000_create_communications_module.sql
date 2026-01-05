-- Create Communication Jobs Table
CREATE TABLE IF NOT EXISTS communication_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shul_id UUID NOT NULL REFERENCES shuls(id),
    name TEXT NOT NULL, -- Internal name
    type TEXT NOT NULL CHECK (type IN ('email', 'sms')),
    subject TEXT, -- Email subject
    content TEXT NOT NULL, -- Message body
    audience_config JSONB NOT NULL DEFAULT '{}'::jsonb, -- e.g. { "type": "all_members" } or { "type": "tag", "tag": "board" }
    status TEXT NOT NULL DEFAULT 'draft', -- draft, scheduled, processing, completed, failed
    scheduled_for TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create Communication Logs Table (Recipients)
CREATE TABLE IF NOT EXISTS communication_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID NOT NULL REFERENCES communication_jobs(id),
    person_id UUID REFERENCES people(id),
    email TEXT,
    phone TEXT,
    status TEXT NOT NULL DEFAULT 'pending', -- pending, sent, failed
    error_message TEXT,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE communication_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE communication_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Admins can manage communication jobs" ON communication_jobs
    FOR ALL
    USING (EXISTS (
        SELECT 1 FROM user_roles 
        WHERE user_roles.user_id = auth.uid() 
        AND user_roles.shul_id = communication_jobs.shul_id
    ));

CREATE POLICY "Admins can view communication logs" ON communication_logs
    FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM communication_jobs
        JOIN user_roles ON user_roles.shul_id = communication_jobs.shul_id
        WHERE communication_jobs.id = communication_logs.job_id
        AND user_roles.user_id = auth.uid()
    ));
