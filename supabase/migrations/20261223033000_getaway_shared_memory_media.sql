-- Memories are shared trip records, but their photos and videos could only be read by
-- the trip owner. Let anyone who can read a shared memory read the files attached to it.
create policy "invited travelers read shared memory media"
  on public.getaway_memory_media for select to authenticated
  using (
    public.getaway_trip_has_access(trip_id)
    and exists (
      select 1 from public.getaway_trip_records r
      where r.id = getaway_memory_media.record_id
        and r.trip_id = getaway_memory_media.trip_id
        and r.kind = 'memory'
        and not r.private
    )
  );

create policy "invited travelers read shared memory objects"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'getaway-memories'
    and exists (
      select 1 from public.getaway_memory_media m
      where m.storage_path = storage.objects.name
    )
  );
