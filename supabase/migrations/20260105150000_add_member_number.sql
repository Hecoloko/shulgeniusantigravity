-- Add member_number column
ALTER TABLE people ADD COLUMN member_number INTEGER;

-- Create function to assign member number per shul
CREATE OR REPLACE FUNCTION assign_member_number()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.member_number IS NULL THEN
        SELECT COALESCE(MAX(member_number), 0) + 1
        INTO NEW.member_number
        FROM people
        WHERE shul_id = NEW.shul_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
CREATE TRIGGER set_member_number
BEFORE INSERT ON people
FOR EACH ROW
EXECUTE FUNCTION assign_member_number();

-- Backfill existing members
-- We use a CTE to calculate row numbers partitioned by shul_id
WITH calculated_numbers AS (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY shul_id ORDER BY created_at) as rn
    FROM people
    WHERE member_number IS NULL
)
UPDATE people
SET member_number = calculated_numbers.rn
FROM calculated_numbers
WHERE people.id = calculated_numbers.id;
