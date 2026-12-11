# Nụ Trối — Study Hub Ôn Thi BSNT ĐHYK PNT (Khối Ngoại)

Ứng dụng web hỗ trợ nhóm **3–4 người** ôn luyện kỳ thi **Bác sĩ Nội trú ĐHYK Phạm Ngọc Thạch — Khối Ngoại**, xây dựng theo kinh nghiệm thực chiến từ *Review Khối Ngoại Kỳ Thi BSNT PNT 2024*.

## Tính năng chính
1. **Tổng quan (Dashboard):** Đếm ngược ngày thi, việc cần làm hôm nay (Spaced Repetition, Sprint tuần, Bài chờ review), theo dõi chứng chỉ Ngoại ngữ (miễn thi), bảng tiến độ 4 thành viên.
2. **Ma trận Tiến độ (Syllabus Tracker):** Đề cương đầy đủ 8 môn (Ngoại Tổng Quát, Sản Phụ Khoa, Toán XSTK, Hóa Sinh - HSLS - SHPT, Sinh Lý, Giải Phẫu, Di Truyền, Ngoại Ngữ), trạng thái 4 thành viên trên 1 bảng, gắn thẻ giảng viên/bệnh viện (BV Bình Dân, BV 115, BV Hùng Vương...), import hàng loạt từ CSV/text.
3. **Không gian Bài học (Topic Workspace):**
   - Trình soạn thảo **Tiptap** hỗ trợ bảng phân độ/thang điểm (Tokyo 2018...), highlight bẫy đề thi, mục lục tự động, khung chuẩn Ngoại khoa 8 mục & quy trình soạn–review chéo.
   - Tài liệu & Đề thi gắn kèm (xem nhanh Google Drive ngay trên web + ghi chú số trang).
   - Ghi chú cá nhân & lịch ôn lặp lại ngắt quãng (Spaced Repetition).
4. **Timeline & Kế hoạch Tuần:** Chia 3 chặng khoa học, gán bài theo tuần, tự động gom các bài có ≥ 2 thành viên gắn cờ *"Cần xem lại"* vào agenda buổi họp nhóm cuối tuần.
5. **Thư viện Tài liệu & Đề thi các năm:** Tập trung sách, slide, file Word, clip bài giảng, đề thi NT & đề HK phụ.
6. **Sổ Hỏi Thầy/Cô Lâm sàng & Giảng đường:** Lưu các câu hỏi còn tranh cãi để hỏi trực tiếp thầy/cô khi đi giảng đường hoặc lâm sàng.

## Chạy ở máy cá nhân (Local Mode)
```powershell
cd "e:\Antigravity\Nụ Trối"
npm.cmd install
npm.cmd run dev
```
Mở `http://localhost:3000`. Không cần cấu hình database vẫn có thể trải nghiệm toàn bộ dữ liệu mẫu và chuyển đổi góc nhìn giữa 4 thành viên.

## Kết nối Supabase cho cả nhóm dùng chung
1. Tạo project miễn phí trên [Supabase](https://supabase.com).
2. Mở **SQL Editor** và chạy toàn bộ nội dung file `supabase/schema.sql`.
3. Tạo 4 tài khoản thành viên trong **Authentication → Users** và thêm dòng tương ứng vào bảng `profiles`.
4. Tạo file `.env.local` từ `.env.example`, điền `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
5. Deploy lên Vercel miễn phí.
