-- Drop existing trigger if it exists (it doesn't, but be safe)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- Create trigger to fire the handle_new_user function on signup
CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();