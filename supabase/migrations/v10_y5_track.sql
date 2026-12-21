-- Nụ Trối — Migration v10: Thêm tab Y5 (Học kỳ 2 · 9 môn lâm sàng chuyên khoa)
-- Chạy file này 1 lần trong Supabase SQL Editor để cho phép đồng bộ Cloud cho tab Y5.

do $$
declare
  tbl text;
  study_track_tables text[] := array[
    'study_phases',
    'weekly_sprints',
    'group_sessions',
    'exam_papers',
    'timeline_events',
    'study_notes',
    'exam_quizzes',
    'exam_quiz_attempts'
  ];
  resource_track_tables text[] := array[
    'sections',
    'topics',
    'resources'
  ];
  con record;
begin
  -- Mở rộng check constraint cho các bảng dùng StudyTrack ('noi', 'ngoai', 'y5')
  foreach tbl in array study_track_tables loop
    if exists (
      select 1 from information_schema.tables
      where table_schema = 'public' and table_name = tbl
    ) then
      for con in
        select c.conname
        from pg_constraint c
        join pg_class t on t.oid = c.conrelid
        join pg_namespace n on n.oid = t.relnamespace
        where n.nspname = 'public'
          and t.relname = tbl
          and c.contype = 'c'
          and pg_get_constraintdef(c.oid) ilike '%track%'
      loop
        execute format('alter table public.%I drop constraint if exists %I', tbl, con.conname);
      end loop;
      execute format(
        'alter table public.%I add constraint %I check (track in (''noi'', ''ngoai'', ''y5''))',
        tbl,
        tbl || '_track_check'
      );
    end if;
  end loop;

  -- Mở rộng check constraint cho các bảng dùng ResourceTrack ('noi', 'ngoai', 'y5', 'both')
  foreach tbl in array resource_track_tables loop
    if exists (
      select 1 from information_schema.tables
      where table_schema = 'public' and table_name = tbl
    ) then
      for con in
        select c.conname
        from pg_constraint c
        join pg_class t on t.oid = c.conrelid
        join pg_namespace n on n.oid = t.relnamespace
        where n.nspname = 'public'
          and t.relname = tbl
          and c.contype = 'c'
          and pg_get_constraintdef(c.oid) ilike '%track%'
      loop
        execute format('alter table public.%I drop constraint if exists %I', tbl, con.conname);
      end loop;
      execute format(
        'alter table public.%I add constraint %I check (track in (''noi'', ''ngoai'', ''y5'', ''both''))',
        tbl,
        tbl || '_track_check'
      );
    end if;
  end loop;
end $$;

-- Nạp sẵn 9 môn Y5 Học kỳ 2
insert into public.subjects (id, name, category, description, sort_order) values
  ('sub_y5_lao', 'Lao', 'chuyen_nganh', 'Học phần Lao (Y5 HK2 — LAO_030123 · 2 TC: 15 tiết LT, 2 tuần TH).', 101),
  ('sub_y5_tmh', 'Tai Mũi Họng', 'chuyen_nganh', 'Học phần Tai Mũi Họng (Y5 HK2 — TMH_030121 · 2 TC: 15 tiết LT, 2 tuần TH).', 102),
  ('sub_y5_lao_khoa', 'Lão khoa', 'chuyen_nganh', 'Học phần Lão khoa (Y5 HK2 — LKH_030127 · 2 TC: 15 tiết LT, 2 tuần TH). Tên bài học sẽ cập nhật sau.', 103),
  ('sub_y5_dalieu', 'Da Liễu', 'chuyen_nganh', 'Học phần Da Liễu (Y5 HK2 — DLH_030117 · 2 TC: 15 tiết LT, 2 tuần TH).', 104),
  ('sub_y5_tamthan', 'Tâm Thần', 'chuyen_nganh', 'Học phần Tâm Thần (Y5 HK2 — TTH_030118 · 2 TC: 15 tiết LT, 2 tuần TH).', 105),
  ('sub_y5_huyethoc', 'Huyết Học', 'chuyen_nganh', 'Học phần Huyết Học (Y5 HK2 — HUH_030119 · 2 TC: 15 tiết LT, 2 tuần TH).', 106),
  ('sub_y5_mat', 'Mắt', 'chuyen_nganh', 'Học phần Mắt (Y5 HK2 — MAT_030120 · 2 TC: 15 tiết LT, 2 tuần TH).', 107),
  ('sub_y5_ngoaitk', 'Ngoại Thần Kinh', 'chuyen_nganh', 'Học phần Ngoại Thần Kinh (Y5 HK2 — NGT_030128 · 2 TC: 15 tiết LT, 2 tuần TH).', 108),
  ('sub_y5_noitk', 'Nội Thần Kinh', 'chuyen_nganh', 'Học phần Nội Thần Kinh (Y5 HK2 — NTK_030124 · 2 TC: 15 tiết LT, 2 tuần TH).', 109)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  sort_order = excluded.sort_order;

-- Nạp sẵn nhóm bài giảng mặc định cho 9 môn Y5
insert into public.sections (id, subject_id, name, track, sort_order) values
  ('sec_y5_lao_lt', 'sub_y5_lao', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_tmh_lt', 'sub_y5_tmh', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_laokhoa_lt', 'sub_y5_lao_khoa', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_dalieu_lt', 'sub_y5_dalieu', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_tamthan_lt', 'sub_y5_tamthan', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_huyethoc_lt', 'sub_y5_huyethoc', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_mat_lt', 'sub_y5_mat', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_ngoaitk_lt', 'sub_y5_ngoaitk', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_noitk_lt', 'sub_y5_noitk', 'Bài giảng Lý thuyết', 'y5', 1)
on conflict (id) do nothing;

-- Nạp sẵn 84 bài học cho 8 môn Y5 Học kỳ 2 (Lão khoa sẽ cập nhật sau)
insert into public.topics (id, section_id, title, priority, lecturer_tag, track, sort_order) values
  -- 1. Lao (10 bài)
  ('top_y5_lao_01', 'sec_y5_lao_lt', 'Vi khuẩn lao và các phương pháp chẩn đoán lao', 'medium', 'TS.BS Đặng Thị Minh Hà', 'y5', 1),
  ('top_y5_lao_02', 'sec_y5_lao_lt', 'Chẩn đoán Lao phổi – Thách thức trong chẩn đoán – Chiến lược chấm dứt bệnh lao', 'medium', 'TS.BS Nguyễn Hữu Lân', 'y5', 2),
  ('top_y5_lao_03', 'sec_y5_lao_lt', 'Điều trị bệnh lao', 'medium', 'ThS.BSCKII Nguyễn Đình Thắng', 'y5', 3),
  ('top_y5_lao_04', 'sec_y5_lao_lt', 'Lao màng não', 'medium', 'ThS.BS Trần Thái Thụ', 'y5', 4),
  ('top_y5_lao_05', 'sec_y5_lao_lt', 'Lao màng phổi', 'medium', 'ThS.BSCKII Lê Thành Đạt', 'y5', 5),
  ('top_y5_lao_06', 'sec_y5_lao_lt', 'Lao màng ngoài tim', 'medium', 'ThS.BSCKII Lê Thành Đạt', 'y5', 6),
  ('top_y5_lao_07', 'sec_y5_lao_lt', 'Lao tiết niệu sinh dục', 'medium', 'ThS.BSCKII Lê Thành Đạt', 'y5', 7),
  ('top_y5_lao_08', 'sec_y5_lao_lt', 'Bệnh lao & bệnh phổi với nhiễm HIV/AIDS', 'medium', 'ThS.BSCKII Nguyễn Đình Thắng', 'y5', 8),
  ('top_y5_lao_09', 'sec_y5_lao_lt', 'Phát hiện và xử trí tác dụng không mong muốn của thuốc lao hàng 1', 'medium', 'ThS.BSCKII Nguyễn Đình Thắng', 'y5', 9),
  ('top_y5_lao_10', 'sec_y5_lao_lt', 'Lao hạch', 'medium', 'ThS.BS Lâm Hồ Gia Phúc', 'y5', 10),
  -- 2. Tai Mũi Họng (8 bài)
  ('top_y5_tmh_01', 'sec_y5_tmh_lt', 'Chấn thương trong tai mũi họng', 'medium', 'TS.BS Phạm Ngọc Hoàng Long', 'y5', 1),
  ('top_y5_tmh_02', 'sec_y5_tmh_lt', 'Dị vật đường ăn, đường thở', 'medium', 'PGS.TS.BS Trần Việt Hồng', 'y5', 2),
  ('top_y5_tmh_03', 'sec_y5_tmh_lt', 'Viêm mũi xoang cấp, mạn', 'medium', 'PGS.TS.BS Trần Viết Luân · TS.BS Ngô Hồng Ngọc', 'y5', 3),
  ('top_y5_tmh_04', 'sec_y5_tmh_lt', 'Nghe kém và sinh lý nghe', 'medium', 'TS.BS Lê Quang', 'y5', 4),
  ('top_y5_tmh_05', 'sec_y5_tmh_lt', 'Viêm amidan – VA', 'medium', 'ThS.BSCKI Trần Thịnh', 'y5', 5),
  ('top_y5_tmh_06', 'sec_y5_tmh_lt', 'Ung thư vòm – thanh quản', 'medium', 'ThS.BSCKII Lý Phạm Hoàng Xuân', 'y5', 6),
  ('top_y5_tmh_07', 'sec_y5_tmh_lt', 'Viêm tai giữa cấp', 'medium', 'TS.BS Lê Trần Quang Minh · TS.BS Lê Quang', 'y5', 7),
  ('top_y5_tmh_08', 'sec_y5_tmh_lt', 'Viêm tai giữa mủ mạn', 'medium', 'TS.BS Lê Trần Quang Minh · TS.BS Lê Quang', 'y5', 8),
  -- 3. Da Liễu (18 bài)
  ('top_y5_dl_01', 'sec_y5_dalieu_lt', 'Bệnh mồng gà (Sùi mào gà)', 'medium', 'TS.BS Nguyễn Ngọc Trai', 'y5', 1),
  ('top_y5_dl_02', 'sec_y5_dalieu_lt', 'Bệnh ghẻ', 'medium', 'TS.BS Nguyễn Ngọc Trai', 'y5', 2),
  ('top_y5_dl_03', 'sec_y5_dalieu_lt', 'Giải phẫu, sinh lý, sinh hóa da', 'medium', 'PGS.TS.BS Ngô Minh Vinh', 'y5', 3),
  ('top_y5_dl_04', 'sec_y5_dalieu_lt', 'Thương tổn cơ bản (Sang thương cơ bản)', 'medium', 'PGS.TS.BS Ngô Minh Vinh', 'y5', 4),
  ('top_y5_dl_05', 'sec_y5_dalieu_lt', 'Dị ứng da do thuốc', 'medium', 'ThS.BS Nguyễn Trần Ngọc Huyền', 'y5', 5),
  ('top_y5_dl_06', 'sec_y5_dalieu_lt', 'Bệnh da bóng nước tự miễn (Pemphigus)', 'medium', 'TS.BS Huỳnh Thị Xuân Tâm', 'y5', 6),
  ('top_y5_dl_07', 'sec_y5_dalieu_lt', 'Lupus đỏ - Bản đầy đủ', 'medium', 'TS.BS Huỳnh Thị Xuân Tâm', 'y5', 7),
  ('top_y5_dl_08', 'sec_y5_dalieu_lt', 'Lupus đỏ - Bản ghép Pemphigus', 'medium', 'TS.BS Huỳnh Thị Xuân Tâm', 'y5', 8),
  ('top_y5_dl_09', 'sec_y5_dalieu_lt', 'Hội chứng tiết dịch niệu đạo & âm đạo (Tiếp cận STD)', 'medium', 'ThS.BS Nguyễn Hoàng Liên', 'y5', 9),
  ('top_y5_dl_10', 'sec_y5_dalieu_lt', 'Viêm niệu đạo do lậu', 'medium', 'ThS.BS Nguyễn Hoàng Liên', 'y5', 10),
  ('top_y5_dl_11', 'sec_y5_dalieu_lt', 'Viêm niệu đạo không do lậu', 'medium', 'ThS.BS Nguyễn Hoàng Liên', 'y5', 11),
  ('top_y5_dl_12', 'sec_y5_dalieu_lt', 'Bệnh phong', 'medium', 'ThS.BSCKII Nguyễn Việt Thanh Phúc', 'y5', 12),
  ('top_y5_dl_13', 'sec_y5_dalieu_lt', 'Bệnh vi nấm cạn (Nấm da)', 'medium', 'ThS.BSCKII Nguyễn Việt Thanh Phúc', 'y5', 13),
  ('top_y5_dl_14', 'sec_y5_dalieu_lt', 'Bệnh giang mai', 'medium', 'TS.BS Mai Phi Long', 'y5', 14),
  ('top_y5_dl_15', 'sec_y5_dalieu_lt', 'Viêm da cơ địa', 'medium', 'TS.BS Mai Phi Long', 'y5', 15),
  ('top_y5_dl_16', 'sec_y5_dalieu_lt', 'Bệnh vảy nến', 'medium', 'ThS.BSCKII Võ Nguyễn Thúy Anh', 'y5', 16),
  ('top_y5_dl_17', 'sec_y5_dalieu_lt', 'Mụn trứng cá', 'medium', 'ThS.BSCKII Võ Nguyễn Thúy Anh', 'y5', 17),
  ('top_y5_dl_18', 'sec_y5_dalieu_lt', 'Herpes Zoster & Herpes Simplex', 'medium', null, 'y5', 18),
  -- 4. Tâm Thần (13 bài)
  ('top_y5_tt_01', 'sec_y5_tamthan_lt', 'Giới thiệu Tâm thần học – Hệ thống phân loại rối loạn tâm thần', 'medium', 'ThS.BS Lê Ngọc Phương Uyên', 'y5', 1),
  ('top_y5_tt_02', 'sec_y5_tamthan_lt', 'Cơ sở sinh hóa và giải phẫu hành vi (Đọc thêm)', 'low', 'ThS.BS Lê Ngọc Phương Uyên', 'y5', 2),
  ('top_y5_tt_03', 'sec_y5_tamthan_lt', 'Nhóm rối loạn loạn thần – Tâm thần phân liệt', 'medium', 'ThS.BS Lê Ngọc Phương Uyên', 'y5', 3),
  ('top_y5_tt_04', 'sec_y5_tamthan_lt', 'Triệu chứng tâm thần – Hỏi bệnh và khám bệnh tâm thần', 'medium', 'TS.BS Trần Thị Ngọc Hà', 'y5', 4),
  ('top_y5_tt_05', 'sec_y5_tamthan_lt', 'Nhóm rối loạn khí sắc', 'medium', 'ThS.BS Đỗ Quốc Quỳnh Như', 'y5', 5),
  ('top_y5_tt_06', 'sec_y5_tamthan_lt', 'Nhóm rối loạn lo âu', 'medium', 'ThS.BS Nguyễn Thị Quỳnh Giang', 'y5', 6),
  ('top_y5_tt_07', 'sec_y5_tamthan_lt', 'Rối loạn ám ảnh cưỡng chế', 'medium', 'ThS.BS Nguyễn Thị Quỳnh Giang', 'y5', 7),
  ('top_y5_tt_08', 'sec_y5_tamthan_lt', 'Rối loạn sử dụng chất', 'medium', 'ThS.BS Lê Thành Tân', 'y5', 8),
  ('top_y5_tt_09', 'sec_y5_tamthan_lt', 'Rối loạn liên quan stress và sang chấn (Đọc thêm)', 'low', 'ThS.BS Lê Thành Tân', 'y5', 9),
  ('top_y5_tt_10', 'sec_y5_tamthan_lt', 'Rối loạn phát triển ở trẻ em', 'medium', 'ThS.BS Hoàng Phương Anh', 'y5', 10),
  ('top_y5_tt_11', 'sec_y5_tamthan_lt', 'Rối loạn triệu chứng cơ thể (Đọc thêm)', 'low', 'ThS.BS Hoàng Phương Anh', 'y5', 11),
  ('top_y5_tt_12', 'sec_y5_tamthan_lt', 'Cấp cứu Tâm thần', 'medium', 'ThS.BS Huỳnh Đoàn Phương Trúc', 'y5', 12),
  ('top_y5_tt_13', 'sec_y5_tamthan_lt', 'Đại cương hóa dược trị liệu (Đọc thêm)', 'low', 'ThS.BS Huỳnh Đoàn Phương Trúc', 'y5', 13),
  -- 5. Huyết Học (9 bài)
  ('top_y5_hh_01', 'sec_y5_huyethoc_lt', 'Bệnh lý đông máu huyết tương', 'medium', 'ThS.BS Phạm Đỗ Phương Anh', 'y5', 1),
  ('top_y5_hh_02', 'sec_y5_huyethoc_lt', 'Bệnh lý tiểu cầu', 'medium', 'ThS.BS Phạm Đỗ Phương Anh', 'y5', 2),
  ('top_y5_hh_03', 'sec_y5_huyethoc_lt', 'Các chế phẩm máu', 'medium', 'TS.BSCKII Trương Thị Kim Dung', 'y5', 3),
  ('top_y5_hh_04', 'sec_y5_huyethoc_lt', 'Tai biến truyền máu', 'medium', 'TS.BSCKII Trương Thị Kim Dung', 'y5', 4),
  ('top_y5_hh_05', 'sec_y5_huyethoc_lt', 'Bệnh bạch cầu cấp', 'medium', 'TS.BS Nguyễn Thị Mỹ Hoà', 'y5', 5),
  ('top_y5_hh_06', 'sec_y5_huyethoc_lt', 'Thiếu máu', 'medium', 'ThS.BS Nguyễn Kim Sơn', 'y5', 6),
  ('top_y5_hh_07', 'sec_y5_huyethoc_lt', 'Bệnh hemoglobin – Thalassemia', 'medium', 'TS.BS Võ Thị Kim Hoa', 'y5', 7),
  ('top_y5_hh_08', 'sec_y5_huyethoc_lt', 'Bệnh suy tủy', 'medium', 'TS.BS Võ Thị Kim Hoa', 'y5', 8),
  ('top_y5_hh_09', 'sec_y5_huyethoc_lt', 'Hội chứng tủy tăng sinh', 'medium', 'TS.BSCKII Phù Chí Dũng', 'y5', 9),
  -- 6. Mắt (11 bài)
  ('top_y5_mat_01', 'sec_y5_mat_lt', 'Giải phẫu – Sinh lý mắt và ứng dụng lâm sàng', 'medium', 'ThS.BS Lê Ngọc Vân Anh', 'y5', 1),
  ('top_y5_mat_02', 'sec_y5_mat_lt', 'Viêm kết mạc', 'medium', 'ThS.BS Trần Công Anh', 'y5', 2),
  ('top_y5_mat_03', 'sec_y5_mat_lt', 'Viêm loét giác mạc', 'medium', 'ThS.BS Trần Công Anh', 'y5', 3),
  ('top_y5_mat_04', 'sec_y5_mat_lt', 'Glaucoma', 'medium', 'TS.BS Đoàn Kim Thành', 'y5', 4),
  ('top_y5_mat_05', 'sec_y5_mat_lt', 'Đục thủy tinh thể', 'medium', 'ThS.BSCKII Hà Minh Hữu Tài', 'y5', 5),
  ('top_y5_mat_06', 'sec_y5_mat_lt', 'Viêm màng bồ đào', 'medium', 'ThS.BS Lê Quốc Tuấn', 'y5', 6),
  ('top_y5_mat_07', 'sec_y5_mat_lt', 'Tật khúc xạ', 'medium', 'ThS.BS Nguyễn Trịnh Bảo An', 'y5', 7),
  ('top_y5_mat_08', 'sec_y5_mat_lt', 'Chăm sóc mắt ban đầu', 'medium', 'ThS.BS Nguyễn Trịnh Bảo An', 'y5', 8),
  ('top_y5_mat_09', 'sec_y5_mat_lt', 'Chấn thương mắt – Bỏng mắt', 'medium', 'ThS.BS Tôn Tường Trí Hải', 'y5', 9),
  ('top_y5_mat_10', 'sec_y5_mat_lt', 'Mắt và các bệnh toàn thân', 'medium', 'ThS.BS Lê Nhật Minh', 'y5', 10),
  ('top_y5_mat_11', 'sec_y5_mat_lt', 'Các bệnh lý bán phần sau thường gặp', 'medium', 'TS.BS Đoàn Thị Hồng Hạnh', 'y5', 11),
  -- 7. Ngoại Thần Kinh (7 bài)
  ('top_y5_ntk_ng_01', 'sec_y5_ngoaitk_lt', 'Chấn thương sọ não', 'medium', null, 'y5', 1),
  ('top_y5_ntk_ng_02', 'sec_y5_ngoaitk_lt', 'Chấn thương cột sống - tủy sống ngực - thắt lưng', 'medium', null, 'y5', 2),
  ('top_y5_ntk_ng_03', 'sec_y5_ngoaitk_lt', 'Thoát vị đĩa đệm cột sống thắt lưng', 'medium', null, 'y5', 3),
  ('top_y5_ntk_ng_04', 'sec_y5_ngoaitk_lt', 'Xuất huyết dưới nhện', 'medium', null, 'y5', 4),
  ('top_y5_ntk_ng_05', 'sec_y5_ngoaitk_lt', 'Dị dạng động tĩnh mạch não (AVM)', 'medium', null, 'y5', 5),
  ('top_y5_ntk_ng_06', 'sec_y5_ngoaitk_lt', 'Bệnh đầu nước (Giãn não thất)', 'medium', null, 'y5', 6),
  ('top_y5_ntk_ng_07', 'sec_y5_ngoaitk_lt', 'Tổng quan U cột sống', 'medium', null, 'y5', 7),
  -- 8. Nội Thần Kinh (8 bài)
  ('top_y5_ntk_noi_01', 'sec_y5_noitk_lt', 'Khám thần kinh sọ', 'medium', null, 'y5', 1),
  ('top_y5_ntk_noi_02', 'sec_y5_noitk_lt', 'Đột quỵ', 'medium', null, 'y5', 2),
  ('top_y5_ntk_noi_03', 'sec_y5_noitk_lt', 'Tiếp cận chẩn đoán và điều trị bệnh Parkinson', 'medium', null, 'y5', 3),
  ('top_y5_ntk_noi_04', 'sec_y5_noitk_lt', 'Tiếp cận chẩn đoán và điều trị Động kinh', 'medium', null, 'y5', 4),
  ('top_y5_ntk_noi_05', 'sec_y5_noitk_lt', 'Tiếp cận chẩn đoán Liệt vận động', 'medium', null, 'y5', 5),
  ('top_y5_ntk_noi_06', 'sec_y5_noitk_lt', 'Tiếp cận chẩn đoán bệnh Thần kinh ngoại biên (TKNB)', 'medium', null, 'y5', 6),
  ('top_y5_ntk_noi_07', 'sec_y5_noitk_lt', 'Tiếp cận chẩn đoán và điều trị Chóng mặt', 'medium', null, 'y5', 7),
  ('top_y5_ntk_noi_08', 'sec_y5_noitk_lt', 'Tiếp cận chẩn đoán và điều trị Đau đầu', 'medium', null, 'y5', 8)
on conflict (id) do nothing;
