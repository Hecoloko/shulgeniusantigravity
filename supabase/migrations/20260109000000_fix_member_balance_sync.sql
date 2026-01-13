-- Function to calculate member balance from invoices
CREATE OR REPLACE FUNCTION public.calculate_member_balance(target_person_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_balance numeric;
BEGIN
    SELECT COALESCE(SUM(balance_due), 0)
    INTO v_balance
    FROM invoices
    WHERE person_id = target_person_id
    AND status != 'cancelled'
    AND status != 'draft'; -- Don't count drafts

    RETURN v_balance;
END;
$$;

-- Trigger Function
CREATE OR REPLACE FUNCTION public.update_member_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Handle INSERT/UPDATE
    IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') THEN
        IF NEW.person_id IS NOT NULL THEN
            UPDATE people
            SET balance = calculate_member_balance(NEW.person_id)
            WHERE id = NEW.person_id;
        END IF;

        -- Check if person_id changed (rare, but good to handle)
        IF TG_OP = 'UPDATE' AND OLD.person_id IS NOT NULL AND OLD.person_id != NEW.person_id THEN
            UPDATE people
            SET balance = calculate_member_balance(OLD.person_id)
            WHERE id = OLD.person_id;
        END IF;
    END IF;

    -- Handle DELETE
    IF (TG_OP = 'DELETE') THEN
        IF OLD.person_id IS NOT NULL THEN
            UPDATE people
            SET balance = calculate_member_balance(OLD.person_id)
            WHERE id = OLD.person_id;
        END IF;
    END IF;

    RETURN NULL;
END;
$$;

-- Create Trigger on Invoices
DROP TRIGGER IF EXISTS tr_update_member_balance ON invoices;
CREATE TRIGGER tr_update_member_balance
AFTER INSERT OR UPDATE OF balance_due, status, person_id OR DELETE
ON invoices
FOR EACH ROW
EXECUTE FUNCTION update_member_balance();

-- One-time fix: Recalculate all balances
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN SELECT id FROM people LOOP
        UPDATE people
        SET balance = calculate_member_balance(r.id)
        WHERE id = r.id;
    END LOOP;
END;
$$;
