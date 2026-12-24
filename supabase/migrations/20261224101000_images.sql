-- Profile photos and project covers.
--
-- The bucket is public: anyone who knows the random name of a picture can open it, which is what
-- lets phones cache them. Nobody can list, add, replace or delete pictures outside their own folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 5 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Every name is the person's id, a slash, and a random id: too long to guess.
create policy "People add images to their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'images'
    and name ~ (
      '^' || (select auth.uid())::text
      || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    )
  );

create policy "People list the images in their own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "People delete images from their own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- A picture has to be uploaded before a profile or project can use it, and only by the same person.
create function private.check_image(p_owner_id uuid, p_path text)
returns void
language plpgsql stable
set search_path = ''
as $$
begin
  if p_path is not null and not exists (
    select from storage.objects o
    where o.bucket_id = 'images'
      and o.name = p_path
      and (storage.foldername(o.name))[1] = p_owner_id::text
  ) then
    raise exception 'image_rejected';
  end if;
end;
$$;
