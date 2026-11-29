create policy "No client access to email deliveries"
on public.email_deliveries
for all
to anon, authenticated
using (false)
with check (false);
