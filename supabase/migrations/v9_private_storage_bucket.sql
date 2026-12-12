-- ============================================================================
-- NỤ TRỐI v9: KHO LƯU TRỮ TÀI LIỆU RIÊNG TƯ (PRIVATE STORAGE BUCKET)
-- File tải từ máy tính lên sẽ lưu bảo mật trong Supabase Private Bucket
-- (KHÔNG công khai, KHÔNG lưu lên GitHub public repo).
-- Chỉ thành viên đã đăng nhập (có hồ sơ trong public.profiles) mới được xem/tải.
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('private-materials', 'private-materials', false, 52428800)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 52428800;

DROP POLICY IF EXISTS "private_materials_select_members" ON storage.objects;
CREATE POLICY "private_materials_select_members"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'private-materials'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "private_materials_insert_members" ON storage.objects;
CREATE POLICY "private_materials_insert_members"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'private-materials'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "private_materials_update_members" ON storage.objects;
CREATE POLICY "private_materials_update_members"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'private-materials'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "private_materials_delete_members" ON storage.objects;
CREATE POLICY "private_materials_delete_members"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'private-materials'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid())
  );
