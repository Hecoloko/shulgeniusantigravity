
import re
import os

import glob

migration_dir = r"c:\Users\MSI CYBORG\.gemini\antigravity\scratch\shulgenius2\supabase\migrations"
sql_files = glob.glob(os.path.join(migration_dir, "*.sql"))

print(f"Found {len(sql_files)} migration files to patch.")

for file_path in sql_files:
    print(f"Patching {os.path.basename(file_path)}...")
    with open(file_path, 'r', encoding='utf-8') as f:
        content = f.read()

    # 1. Clean up existing wrappers on ALTER TABLE
    unwrap_pattern = re.compile(r'DO \$\$ BEGIN\s+(ALTER TABLE ONLY public\.[\w"]+\s+ADD CONSTRAINT [\w"]+.*?);\s+EXCEPTION.*?END \$\$;', re.DOTALL)
    
    loop_count = 0
    while True:
        new_content = unwrap_pattern.sub(r'\1;', content)
        if new_content == content:
            break
        content = new_content
        loop_count += 1
        if loop_count > 10: break 

    # 2. Apply Wrapper for Constraints
    constraint_pattern = re.compile(r'ALTER TABLE ONLY public\.[\w"]+\s+ADD CONSTRAINT [\w"]+.*?;', re.DOTALL)

    def wrap_with_pkey_exception(match):
        full_stmt = match.group(0)
        return f"DO $$ BEGIN\n{full_stmt}\nEXCEPTION\n    WHEN duplicate_object THEN null;\n    WHEN SQLSTATE '42P16' THEN null;\n    WHEN SQLSTATE '42P07' THEN null;\nEND $$;"

    content = constraint_pattern.sub(wrap_with_pkey_exception, content)

    # 3. Triggers
    content = content.replace("CREATE OR REPLACE TRIGGER", "CREATE TRIGGER")
    content = content.replace("CREATE TRIGGER", "CREATE OR REPLACE TRIGGER")

    # 4. Policies
    # Improved regex to handle quotes: CREATE POLICY "..." ON "public"."table"
    # Matches: public.table, "public".table, public."table", "public"."table"
    policy_pattern = re.compile(r'CREATE POLICY "([^"]+)"\s+ON\s+(?:public|"public")\.("?[\w]+"?)\s', re.IGNORECASE)

    def prepend_drop_policy(match):
        policy_name = match.group(1)
        raw_table_name = match.group(2)
        # Normalize table name: remove quotes for safe usage in DROP (assuming simple names)
        # or keep quotes if they were there. Ideally keep them to be safe.
        # But for 'DROP POLICY ... ON ...', we usually want: ON public."table" or ON public.table.
        # Let's standardize on public.table (unquoted) if possible, but safely we should use the captured group.
        # If captured group is "user_roles", we use ON public."user_roles".
        
        # We also need to strip the quotes from the schema comparison in regex
        # But the regex consumed 'ON "public".' or 'ON public.', so we reconstruct it.
        # We'll just force 'public.' as schema.
        
        return f'DROP POLICY IF EXISTS "{policy_name}" ON public.{raw_table_name};\n{match.group(0)}'

    # Remove previously added drops (my specific format)
    content = re.sub(r'DROP POLICY IF EXISTS "[^"]+"\s+ON\s+public\.[^;]+;\s+', '', content)
    
    content = policy_pattern.sub(prepend_drop_policy, content)
    
    # 5. Tables & Indexes IF NOT EXISTS
    # Be careful not to double up "IF NOT EXISTS IF NOT EXISTS"
    content = content.replace("CREATE TABLE public.", "CREATE TABLE IF NOT EXISTS public.")
    content = content.replace("CREATE TABLE IF NOT EXISTS IF NOT EXISTS", "CREATE TABLE IF NOT EXISTS")
    
    content = content.replace("CREATE INDEX public.", "CREATE INDEX IF NOT EXISTS public.")
    content = content.replace("CREATE INDEX idx_", "CREATE INDEX IF NOT EXISTS idx_")
    content = content.replace("CREATE INDEX IF NOT EXISTS IF NOT EXISTS", "CREATE INDEX IF NOT EXISTS")

    with open(file_path, 'w', encoding='utf-8') as f:
        f.write(content)

print("All migration files patched successfully.")
