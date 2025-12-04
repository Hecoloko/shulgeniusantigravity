-- Add INSERT policy for campaign_processors
CREATE POLICY "Admins can insert campaign processors"
ON public.campaign_processors
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM campaigns c
    WHERE c.id = campaign_id
    AND user_in_shul(auth.uid(), c.shul_id)
    AND has_role(auth.uid(), 'shul_admin'::app_role)
  )
);

-- Add UPDATE policy for campaign_processors
CREATE POLICY "Admins can update campaign processors"
ON public.campaign_processors
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM campaigns c
    WHERE c.id = campaign_id
    AND user_in_shul(auth.uid(), c.shul_id)
    AND has_role(auth.uid(), 'shul_admin'::app_role)
  )
);

-- Add DELETE policy for campaign_processors
CREATE POLICY "Admins can delete campaign processors"
ON public.campaign_processors
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM campaigns c
    WHERE c.id = campaign_id
    AND user_in_shul(auth.uid(), c.shul_id)
    AND has_role(auth.uid(), 'shul_admin'::app_role)
  )
);