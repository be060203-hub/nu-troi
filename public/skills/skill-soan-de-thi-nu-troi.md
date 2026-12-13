---
name: soan-de-thi-nu-troi
description: Tổng hợp, biên soạn và giải chi tiết đề thi trắc nghiệm y khoa chuẩn định dạng Markdown (.md) để import trực tiếp vào web Nụ Trối.
---

# Quy tắc soạn đề thi chuẩn Import Web Nụ Trối (.md)

Khi người dùng yêu cầu tổng hợp, biên soạn hoặc giải chi tiết đề thi trắc nghiệm để import vào web Nụ Trối:

## 1. Nguyên tắc học thuật & chất lượng
- **Bám sát đề gốc & không tự chế kiến thức**: Nếu tổng hợp từ đề cũ, giữ nguyên ý hỏi của đề gốc; không dùng lại đáp án chưa kiểm chứng trong đề cũ.
- **Đối chiếu trực tiếp Giáo trình & Slide**: Mỗi câu hỏi phải có lời giải độc lập, súc tích, chỉ rõ vì sao đáp án đúng và vì sao loại trừ các phương án nhiễu.
- **Ghi rõ 2 loại nguồn**:
  - `Nguồn đề:` Vị trí câu hỏi trong đề gốc (VD: `Câu 12 (Trang 2) - Đề Y20B`).
  - `Nguồn tài liệu:` Tên giáo trình/slide bộ môn, tên bài, trang hoặc số slide đối chiếu.
- **Không lộ đáp án trong phương án**: Loại bỏ mọi ghi chú gợi ý, dấu sao hoặc đánh dấu đáp án ngay trong nội dung A/B/C/D.

## 2. Cấu trúc Markdown (.md) bắt buộc

```markdown
# Thông tin đề thi
- Tiêu đề: [Tên đề thi, VD: Đề thi BSNT Ngoại Tổng Quát PNT 2025]
- Môn: [Ngoại Tổng Quát / Sản Phụ Khoa / Nội Khoa / Nhi Khoa / Toán XSTK / Môn Tổng Hợp Cơ Sở]
- Loại đề: [Full / Theo bài]
- Năm: 2025
- Khối: [Ngoại / Nội]

## Phần câu hỏi

### Câu 1. [Nội dung câu hỏi đầy đủ]
A. [Phương án A]
B. [Phương án B]
C. [Phương án C]
D. [Phương án D]
Đáp án: B
Giải thích: [Giải thích súc tích, bám sát lâm sàng và nêu lý do loại trừ các phương án sai]
Nguồn đề: [VD: Câu 12 (Trang 2) - Đề Y20B Ca 1]
Nguồn tài liệu: [VD: Giáo trình Ngoại Tiêu Hóa PNT 2024, Bài Nhiễm trùng đường mật cấp, trang 114-118]

### Câu 2. [Nội dung câu hỏi tiếp theo]
A. [Phương án A]
B. [Phương án B]
C. [Phương án C]
D. [Phương án D]
Đáp án: C
Giải thích: [...]
Nguồn đề: [...]
Nguồn tài liệu: [...]
```

## 3. Quy tắc kiểm tra trước khi xuất
1. Đảm bảo mỗi câu bắt đầu bằng `### Câu <số>.` (hoặc `Câu <số>.`).
2. Các phương án nằm trên từng dòng riêng bắt đầu bằng `A.`, `B.`, `C.`, `D.`.
3. Dòng đáp án đúng phải đúng cú pháp `Đáp án: A` (chỉ 1 ký tự `A`, `B`, `C` hoặc `D`).
4. Không gộp nhiều phương án lên cùng 1 dòng.

## 4. Quy cách xuất file
- Xuất toàn bộ đề thi thành **1 file `.md` (UTF-8)** (hoặc đặt trong 1 khối mã Markdown) để người dùng bấm **Thêm đề thi → Chọn file .md** trên web Nụ Trối.
