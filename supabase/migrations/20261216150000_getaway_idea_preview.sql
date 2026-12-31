alter table public.getaway_trip_records add column idea_photo text
  constraint getaway_idea_photo_size check (
    idea_photo is null or (kind = 'idea' and octet_length(idea_photo) <= 96000
      and (idea_photo like 'data:image/jpeg;base64,%' or idea_photo like 'https://%'))
  );
