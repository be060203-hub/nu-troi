---
name: soan-bai-nu-troi
description: Soạn bài học y khoa ôn thi BSNT chuẩn định dạng Markdown (.md) phân cấp rõ ràng để import trực tiếp vào web Nụ Trối.
---

# Quy tắc soạn bài chuẩn Import Web Nụ Trối (.md)

Khi người dùng yêu cầu soạn bài học y khoa từ giáo trình, slide bộ môn hoặc tài liệu đính kèm:

## 1. Nguyên tắc học thuật
- **Bám sát 100% tài liệu nguồn**: Chỉ sử dụng kiến thức từ giáo trình và slide bộ môn người dùng cung cấp. Ghi rõ tên sách/slide và số trang/slide khi nêu mốc số liệu, tiêu chuẩn chẩn đoán, phân độ hoặc phác đồ điều trị.
- **Không tự bịa đặt**: Không tự suy diễn liều thuốc, tiêu chuẩn hay tỷ lệ % ngoài tài liệu.

## 2. Cấu trúc Markdown (.md) bắt buộc
- **Mục lớn (`# `)**: Mỗi phần lớn bắt đầu bằng đúng 1 dòng `# <Số thứ tự>. <Tên mục>` (web Nụ Trối tự động tách mỗi dòng `# ...` thành 1 mục Toggle riêng trong Bài soạn chung).
- **Mục con (`### `)**: Khi trong 1 phần lớn có nhiều nhóm ý (VD: *Triệu chứng cơ năng*, *Triệu chứng thực thể*, *Cận lâm sàng*), bắt buộc dùng `### ` kèm 1 dòng trống phía trước.
- **Thụt lề nhiều cấp (`- `, `  - `, `    - `)**: Không liệt kê phẳng toàn bộ cùng 1 cấp. Dùng 2 dấu cách cho ý con cấp 2 và 4 dấu cách cho chi tiết cấp 3.
- **Nhấn mạnh & Định dạng nâng cao**:
  - In đậm `**từ khóa**` cho mốc số liệu, tiêu chuẩn vàng, chẩn đoán xác định.
  - Bảng so sánh dùng cú pháp Markdown table `| Cột 1 | Cột 2 |`.
  - Công thức toán/lâm sàng dùng LaTeX `$...$` (trong dòng) hoặc `$$...$$` (khối riêng).
  - Hộp Callout cảnh báo/bẫy đề dùng cú pháp:
    - `> [!INFO] Ghi chú quan trọng...`
    - `> [!TIP] Mẹo nhớ nhanh...`
    - `> [!WARNING] Lưu ý lâm sàng...`
    - `> [!DANGER] Bẫy đề thi hay gặp...`

## 3. Mẫu chuẩn bài soạn (.md)

```markdown
# 1. Đại cương & Định nghĩa

### 1.1. Định nghĩa & Dịch tễ
- **Định nghĩa:** Ngắn gọn, chính xác theo Giáo trình / Slide Bộ môn.
- **Phân loại chính:**
  - **Nhóm A:** Đặc điểm cốt lõi.
  - **Nhóm B:** Đặc điểm cốt lõi.

# 2. Nguyên nhân & Bệnh sinh
- **Nguyên nhân hàng đầu:** Tỷ lệ %, tác nhân thường gặp nhất.
  - Tác nhân 1 / yếu tố nguy cơ 1.
  - Tác nhân 2 / yếu tố nguy cơ 2.
- **Cơ chế bệnh sinh cốt lõi:** Các mắt xích dễ ra câu hỏi trắc nghiệm.

# 3. Lâm sàng & Cận lâm sàng

### 3.1. Triệu chứng cơ năng
- **Triệu chứng điển hình:** Mô tả ngắn gọn.
- **Triệu chứng kèm theo:**
  - Dấu hiệu A.
  - Dấu hiệu B.

### 3.2. Triệu chứng thực thể
- **Khám thực thể:** Dấu hiệu đặc hiệu (độ nhạy / độ đặc hiệu nếu có).

### 3.3. Cận lâm sàng chẩn đoán & theo dõi
- **Cận lâm sàng đầu tay:**
  - *Thể A:* Hình ảnh / chỉ số đặc trưng.
  - *Thể B:* Hình ảnh / chỉ số đặc trưng.
- **Tiêu chuẩn vàng:** Tên xét nghiệm / thủ thuật xác định.

# 4. Chẩn đoán & Phân độ

### 4.1. Tiêu chuẩn chẩn đoán
- **Chẩn đoán xác định:** Theo hướng dẫn (VD: TG18, FIGO...).

| Phân độ | Tiêu chuẩn chính | Hướng xử trí ưu tiên |
| --- | --- | --- |
| Độ I (Nhẹ) | Không có tiêu chuẩn Độ II & III | Kháng sinh + theo dõi |
| Độ II (Trung bình) | Có >= 2 yếu tố nguy cơ theo bảng | Giải áp sớm |
| Độ III (Nặng) | Rối loạn chức năng >= 1 cơ quan | Hồi sức + giải áp khẩn |

### 4.2. Chẩn đoán phân biệt
- **Bệnh A vs Bệnh B:** Điểm giống và điểm khác biệt cốt lõi.

# 5. Điều trị & Phác đồ

### 5.1. Nguyên tắc & Điều trị nội khoa
- **Hồi sức & kháng sinh kinh nghiệm:** Phác đồ, liều dùng, thời gian.

### 5.2. Can thiệp / Phẫu thuật
- **Chỉ định & thời điểm vàng:** Lưu ý chống chỉ định.

# 6. Biến chứng, Tiên lượng & Bẫy đề
- **Biến chứng nguy hiểm nhất:** Dấu hiệu nhận biết sớm.

> [!DANGER] Bẫy trắc nghiệm BSNT PNT:
> - Bẫy 1: Ghi rõ chi tiết hay bị đổi mốc số liệu / đổi tên nhóm tiêu chuẩn.
> - Bẫy 2: ...
```

## 4. Quy cách xuất file
- Xuất toàn bộ bài soạn thành **1 file `.md` (UTF-8)** (hoặc đặt trọn vẹn trong 1 khối mã Markdown để người dùng lưu/dán trực tiếp) và bấm **Import .md** trên web Nụ Trối.
