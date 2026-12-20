import type { NoteSection } from "@/types";
import { markdownToHtml } from "@/lib/noteImporter";

export function downloadTextFile(filename: string, content: string): void {
  const mime = filename.toLowerCase().endsWith(".md")
    ? "text/markdown;charset=utf-8"
    : "text/plain;charset=utf-8";
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function copyTextToClipboard(content: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(content);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = content;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      return true;
    } catch {
      return false;
    }
  }
}

export const STUDY_NOTE_MD_TEMPLATE = `# 1. Đại cương & Định nghĩa

### 1.1. Định nghĩa & Phân loại
- **Định nghĩa:** Ngắn gọn theo Giáo trình / Slide Bộ môn.
- **Phân loại chính:**
  - **Nhóm A:** Đặc điểm nổi bật.
  - **Nhóm B:** Đặc điểm nổi bật.

# 2. Nguyên nhân & Bệnh sinh
- **Nguyên nhân hàng đầu:** Tỷ lệ %, tác nhân thường gặp.
  - Tác nhân 1 / yếu tố nguy cơ 1.
  - Tác nhân 2 / yếu tố nguy cơ 2.
- **Cơ chế bệnh sinh cốt lõi:** Dễ ra câu hỏi trắc nghiệm.

# 3. Lâm sàng & Cận lâm sàng

### 3.1. Triệu chứng cơ năng
- **Triệu chứng điển hình:** Mô tả ngắn gọn.
- **Triệu chứng kèm theo:**
  - Dấu hiệu A.
  - Dấu hiệu B.

### 3.2. Triệu chứng thực thể
- **Khám thực thể:** Dấu hiệu đặc hiệu.

### 3.3. Cận lâm sàng chẩn đoán & theo dõi
- **Cận lâm sàng đầu tay:**
  - *Thể A:* Hình ảnh / chỉ số đặc trưng.
  - *Thể B:* Hình ảnh / chỉ số đặc trưng.
- **Tiêu chuẩn vàng:** Tên xét nghiệm / thủ thuật.

# 4. Chẩn đoán & Phân độ

### 4.1. Tiêu chuẩn chẩn đoán
- **Chẩn đoán xác định:** Theo hướng dẫn (VD: TG18, FIGO...).

| Phân độ | Tiêu chuẩn chính | Hướng xử trí ưu tiên |
| --- | --- | --- |
| Độ I (Nhẹ) | Không có tiêu chuẩn Độ II & III | Kháng sinh + theo dõi |
| Độ II (Trung bình) | Có >= 2 yếu tố nguy cơ | Giải áp sớm |
| Độ III (Nặng) | Rối loạn chức năng >= 1 cơ quan | Hồi sức + giải áp khẩn |

### 4.2. Chẩn đoán phân biệt
- **Bệnh A vs Bệnh B:**
  - Điểm giống và điểm khác biệt cốt lõi.

# 5. Điều trị & Phác đồ

### 5.1. Nguyên tắc điều trị
- **Hồi sức & điều trị nội khoa:** Kháng sinh kinh nghiệm, liều dùng.

### 5.2. Can thiệp / Phẫu thuật
- **Chỉ định & thời điểm:** Lưu ý mốc thời gian.

# 6. Biến chứng, Tiên lượng & Bẫy đề
- **Biến chứng nguy hiểm nhất:** Dấu hiệu nhận biết sớm.

> [!DANGER] Bẫy trắc nghiệm BSNT PNT:
> - Bẫy 1: Ghi rõ chi tiết hay bị đổi mốc số liệu / đổi tên nhóm tiêu chuẩn.
> - Bẫy 2: ...
`;

// Backward-compatible alias
export const STUDY_NOTE_TXT_TEMPLATE = STUDY_NOTE_MD_TEMPLATE;

export const EXAM_QUIZ_MD_TEMPLATE = `# Thông tin đề thi
- Tiêu đề: Đề thi BSNT Ngoại Tổng Quát PNT 2025 (Mẫu Chuẩn Nụ Trối)
- Môn: Ngoại Tổng Quát
- Loại đề: Full
- Năm: 2025
- Khối: Ngoại
- Nguồn đề tổng hợp:
  - [Đề Y20B Ca 1](https://drive.google.com/file/d/1example_de_y20b_ca1/view)
  - [Đề SDH Y20 Ngoại Tổng Quát](https://drive.google.com/file/d/1example_de_sdh_y20/view)

## Phần câu hỏi

### Câu 1. Bệnh nhân nam 72 tuổi nhập viện vì đau hạ sườn phải, sốt 39.5°C, vàng da, huyết áp 80/50 mmHg, tiểu cầu 85.000/mm³. Chẩn đoán phân độ và xử trí ưu tiên theo Tokyo Guidelines 2018?
- A. Nhiễm trùng đường mật Độ II — Kháng sinh tĩnh mạch đơn thuần
- B. Nhiễm trùng đường mật Độ III — Hồi sức + Kháng sinh + Giải áp đường mật khẩn cấp (ERCP)
- C. Nhiễm trùng đường mật Độ II — Phẫu thuật mở thám sát ống mật chủ cấp cứu
- D. Nhiễm trùng đường mật Độ I — Theo dõi nội khoa 48 giờ rồi đánh giá lại
- Đáp án: B
- Giải thích: Bệnh nhân có tam chứng Charcot kèm tụt huyết áp (rối loạn tuần hoàn) và giảm tiểu cầu <100.000/mm³ (rối loạn huyết học) -> Độ III (Nặng) theo TG18. Xử trí bắt buộc là hồi sức tích cực, kháng sinh phổ rộng và giải áp đường mật khẩn cấp (ưu tiên ERCP). Phương án A, C, D sai phân độ và chống chỉ định mổ mở khi đang sốc nhiễm trùng.
- Nguồn đề: Câu 12 (Trang 2) - Đề Y20B Ca 1
- Nguồn tài liệu: Sách Ngoại Tiêu Hóa PNT 2024 - Bài Nhiễm trùng đường mật cấp, Mục 4 & 5, Trang 114-118; Tokyo Guidelines 2018.

### Câu 2. Tiêu chuẩn nào sau đây thuộc nhóm B (Dấu hiệu viêm toàn thân) trong chẩn đoán Viêm túi mật cấp theo Tokyo Guidelines 2018?
- A. Dấu Murphy dương tính
- B. Dày thành túi mật >= 4 mm trên siêu âm
- C. CRP tăng >= 3 mg/dL hoặc Bạch cầu > 10.000/mm³
- D. Đau hoặc ấn đau vùng hạ sườn phải
- Đáp án: C
- Giải thích: Theo TG18, Nhóm A là dấu hiệu viêm tại chỗ (Murphy, khối/đau HSP); Nhóm B là dấu hiệu viêm toàn thân (Sốt, CRP tăng, tăng bạch cầu); Nhóm C là hình ảnh học đặc hiệu.
- Nguồn đề: Câu 19 (Trang 3) - Đề Y20B Ca 1
- Nguồn tài liệu: Slide Viêm túi mật cấp - BM Ngoại ĐHYK PNT, Slide 14; Tokyo Guidelines 2018.
`;

export const EXAM_QUIZ_BY_LESSON_MD_TEMPLATE = `# Thông tin đề thi
- Tiêu đề: Đề thi BSNT Ngoại Tổng Quát PNT (Sắp xếp theo bài học)
- Môn: Ngoại Tổng Quát
- Loại đề: Full
- Năm: 2025
- Khối: Ngoại
- Nguồn đề tổng hợp:
  - [Đề Y20B Ca 1](https://drive.google.com/file/d/1example_de_y20b_ca1/view)
  - [Đề SDH Y20 Ngoại Tổng Quát](https://drive.google.com/file/d/1example_de_sdh_y20/view)

## Phần câu hỏi

## Bài 1: Nhiễm trùng đường mật cấp

### Câu 1. Bệnh nhân nam 72 tuổi nhập viện vì đau hạ sườn phải, sốt 39.5°C, vàng da, huyết áp 80/50 mmHg, tiểu cầu 85.000/mm³. Chẩn đoán phân độ và xử trí ưu tiên theo Tokyo Guidelines 2018?
- A. Nhiễm trùng đường mật Độ II — Kháng sinh tĩnh mạch đơn thuần
- B. Nhiễm trùng đường mật Độ III — Hồi sức + Kháng sinh + Giải áp đường mật khẩn cấp (ERCP)
- C. Nhiễm trùng đường mật Độ II — Phẫu thuật mở thám sát ống mật chủ cấp cứu
- D. Nhiễm trùng đường mật Độ I — Theo dõi nội khoa 48 giờ rồi đánh giá lại
- Đáp án: B
- Giải thích: Bệnh nhân có tam chứng Charcot kèm tụt huyết áp và giảm tiểu cầu <100.000/mm³ -> Độ III (Nặng) theo TG18. Xử trí bắt buộc là hồi sức tích cực, kháng sinh phổ rộng và giải áp đường mật khẩn cấp (ưu tiên ERCP).
- Nguồn đề: Câu 12 (Trang 2) - Đề Y20B Ca 1
- Nguồn tài liệu: Sách Ngoại Tiêu Hóa PNT 2024 - Bài Nhiễm trùng đường mật cấp, Trang 114-118; Tokyo Guidelines 2018.

## Bài 2: Viêm túi mật cấp

### Câu 2. Tiêu chuẩn nào sau đây thuộc nhóm B (Dấu hiệu viêm toàn thân) trong chẩn đoán Viêm túi mật cấp theo Tokyo Guidelines 2018?
- A. Dấu Murphy dương tính
- B. Dày thành túi mật >= 4 mm trên siêu âm
- C. CRP tăng >= 3 mg/dL hoặc Bạch cầu > 10.000/mm³
- D. Đau hoặc ấn đau vùng hạ sườn phải
- Đáp án: C
- Giải thích: Theo TG18, Nhóm A là dấu hiệu viêm tại chỗ; Nhóm B là dấu hiệu viêm toàn thân (Sốt, CRP tăng, tăng bạch cầu); Nhóm C là hình ảnh học đặc hiệu.
- Nguồn đề: Câu 19 (Trang 3) - Đề Y20B Ca 1
- Nguồn tài liệu: Slide Viêm túi mật cấp - BM Ngoại ĐHYK PNT, Slide 14; Tokyo Guidelines 2018.
`;

export const SYLLABUS_TOPICS_MD_TEMPLATE = `Áp xe gan | high | BV Bình Dân
Viêm túi mật do sỏi | high | BV Gia Định
Nhiễm trùng đường mật cấp | high | TG18
Ung thư đại tràng | medium | BM Ngoại PNT
`;

export const SYLLABUS_TOPICS_TXT_TEMPLATE = SYLLABUS_TOPICS_MD_TEMPLATE;

export const AI_SKILL_SOAN_BAI_FILENAME = "SKILL.md";
export const AI_SKILL_DE_THI_FILENAME = "SKILL.md";

export const AI_SKILL_SOAN_BAI_MD = `---
name: soan-bai-nu-troi
description: Soạn bài học y khoa ôn thi BSNT chuẩn định dạng Markdown (.md) phân cấp rõ ràng để import trực tiếp vào web Nụ Trối. Giữ đầy đủ nguyên văn tất cả các phần trong tài liệu nguồn (chỉ chỉnh sửa câu từ cho mạch lạc), đề mục linh hoạt tùy theo từng bài.
---

# Quy tắc soạn bài chuẩn Import Web Nụ Trối (.md)

Khi người dùng yêu cầu soạn bài học y khoa từ giáo trình, slide bộ môn hoặc tài liệu đính kèm:

## 1. Nguyên tắc nội dung & độ đầy đủ
- **Soạn đầy đủ tất cả các phần trong tài liệu nguồn**: Phải soạn trọn vẹn toàn bộ các phần có trong tài liệu người dùng gửi lên hoặc chỉ định muốn soạn. Không tự ý cắt xén, rút gọn quá mức hay bỏ sót chi tiết, số liệu, bảng biểu, ghi chú nguồn, ca lâm sàng hoặc bẫy đề trong tài liệu.
- **Giữ nguyên văn, chỉ trau chuốt câu từ**: Bám sát và giữ nguyên văn nội dung kiến thức từ tài liệu nguồn; chỉ biên tập, chỉnh sửa câu từ và sắp xếp lại cấu trúc trình bày cho mạch lạc, dễ đọc, đúng chuẩn văn phong y khoa.
- **Không tự bịa đặt**: Tuyệt đối không tự suy diễn liều thuốc, tiêu chuẩn chẩn đoán, phân độ hay tỷ lệ % ngoài tài liệu nguồn. Ghi rõ tên sách/slide hoặc ký hiệu nguồn nếu tài liệu gốc có nêu.
- **Đề mục linh hoạt theo từng bài**: Không ép cứng vào một khung mục cố định. Tên và số lượng các đề mục lớn (\`# \`) cũng như mục con (\`### \`) thay đổi linh hoạt theo đúng bố cục và đặc thù của từng bài trong tài liệu gốc.

## 2. Cấu trúc Markdown (.md) bắt buộc
- **Mục lớn (\`# \`)**: Mỗi đề mục lớn bắt đầu bằng đúng 1 dòng \`# <Số thứ tự>. <Tên mục>\` (web Nụ Trối tự động tách mỗi dòng \`# ...\` thành 1 mục Toggle riêng trong Bài soạn chung).
- **Mục con (\`### \`)**: Khi trong 1 phần lớn có nhiều nhóm ý, bắt buộc dùng \`### \` kèm 1 dòng trống phía trước để phân tách rõ ràng.
- **Thụt lề nhiều cấp (\`- \`, \`  - \`, \`    - \`)**: Không liệt kê phẳng toàn bộ cùng 1 cấp. Dùng 2 dấu cách cho ý con cấp 2 và 4 dấu cách cho chi tiết cấp 3.
- **Nhấn mạnh & Định dạng nâng cao**:
  - In đậm \`**từ khóa**\` cho mốc số liệu, tiêu chuẩn vàng, chẩn đoán xác định, điểm quan trọng.
  - Bảng so sánh dùng cú pháp Markdown table \`| Cột 1 | Cột 2 |\`.
  - Công thức toán/lâm sàng dùng LaTeX \`$...$\` (trong dòng) hoặc \`$$...$$\` (khối riêng).
  - Hộp Callout cảnh báo/bẫy đề dùng cú pháp:
    - \`> [!INFO] Ghi chú quan trọng...\`
    - \`> [!TIP] Mẹo nhớ nhanh...\`
    - \`> [!WARNING] Lưu ý lâm sàng...\`
    - \`> [!DANGER] Bẫy đề thi hay gặp...\`

## 3. Ví dụ minh họa cấu trúc (.md)

*(Số lượng và tên các mục \`# \` thay đổi linh hoạt tùy theo từng bài học cụ thể)*

\`\`\`markdown
${STUDY_NOTE_MD_TEMPLATE.trim()}
\`\`\`

## 4. Quy cách xuất file
- Xuất toàn bộ bài soạn thành **1 file \`.md\` (UTF-8)** (hoặc đặt trọn vẹn trong 1 khối mã Markdown để người dùng lưu/dán trực tiếp) và bấm **Import .md** trên web Nụ Trối.
`;

export const AI_SKILL_DE_THI_MD = `---
name: tong-hop-de-theo-bai-nu-troi
description: Tổng hợp đề thi nội trú (BSNT) chuẩn đồng nhất cho cả đề theo từng bài học, đề cả môn sắp xếp theo bài (dùng tiêu đề ## Bài ...) và đề bổ sung để import trực tiếp vào web Nụ Trối (lọc trùng, ưu tiên đề mới nhất, giữ nguyên văn 100% đề gốc, kèm nguồn đề + link Drive ở đầu file và đối chiếu Giáo trình/Slide).
---

# Quy tắc tổng hợp & soạn đề thi chuẩn Import Web Nụ Trối (.md)

Áp dụng **đồng nhất 1 chuẩn duy nhất** cho cả 3 trường hợp:
- **Chế độ 1 — Đề theo 1 bài học / Đề lẻ**: liệt kê các câu hỏi ngay dưới \`## Phần câu hỏi\`.
- **Chế độ 2 — Đề cả môn sắp xếp theo bài học**: dùng **y hệt toàn bộ quy tắc** của Chế độ 1, chỉ chèn thêm dòng \`## Bài <số>: <Tên bài học>\` ngay phía trên nhóm câu hỏi của từng bài dưới \`## Phần câu hỏi\` để web Nụ Trối tự tạo Mục lục từng bài.
- **Chế độ 3 — Import thêm câu hỏi nối tiếp vào đề đang làm**: xuất đúng cấu trúc \`.md\` này (có thể kèm \`## Bài <số>: <Tên bài>\` nếu đang bổ sung cho đề sắp xếp theo bài) để bấm **Import thêm** ngay trong màn hình làm đề.

## 1. Nguyên tắc học thuật & chất lượng
- **Quét toàn bộ đề trong Drive & lọc trùng**: Ưu tiên lấy từ các đề **mới nhất** trước (lùi dần về các khóa cũ hơn / trắc nghiệm cuối sách); khi tổng hợp theo 1 bài chọn **20–30 câu** không trùng lặp; khi tổng hợp đề cả môn sắp xếp theo bài thì gom đầy đủ theo từng bài trong đề cương (trùng giữa các đề chỉ giữ 1 bản mới nhất và đầy đủ nhất).
- **Giữ nguyên văn 100% đề thi gốc**: Chép đúng nguyên văn câu dẫn và các phương án A/B/C/D (hoặc E nếu đề gốc có 5 phương án); không tự ý sửa chữ, không đảo thứ tự đáp án A/B/C/D, loại bỏ mọi ghi chú/gợi ý sinh viên trong phương án.
- **Sắp xếp tuần tự**: Với đề lẻ/theo 1 bài, sắp xếp theo tuần tự từng đề (từ mới đến cũ). Với đề cả môn sắp xếp theo bài, sắp xếp theo đúng thứ tự các bài học (\`## Bài 1: ...\`, \`## Bài 2: ...\`), trong mỗi bài sắp xếp các câu theo tuần tự đề từ mới đến cũ và đánh số \`### Câu X.\` liên tục.
- **Đối chiếu trực tiếp Giáo trình & Slide**: Kiểm chứng độc lập từng đáp án theo Giáo trình/Slide chính gốc (không chép mù quáng đáp án khoanh sẵn trong đề cũ). Giải thích súc tích vì sao đáp án đúng và vì sao loại trừ các phương án nhiễu.
- **Ghi rõ danh sách nguồn đề + link Drive ở trên cùng**: Dưới mục \`# Thông tin đề thi\`, bắt buộc có mục \`- Nguồn đề tổng hợp:\` liệt kê toàn bộ các đề gốc đã tổng hợp kèm link Google Drive dạng \`  - [Tên đề gốc](https://drive.google.com/...)\` để web Nụ Trối hiển thị trong khung Nguồn đề thu gọn ở góc trái tựa đề (và tự gộp khi Import thêm).
- **Ghi rõ 2 loại nguồn dưới mỗi câu hỏi**:
  - \`- Nguồn đề:\` Chỉ ghi số câu (kèm số trang nếu có) và tên đề gốc (VD: \`Câu 12 (Trang 2) - Đề Y20B Ca 1\`), **không gắn link Drive dưới từng câu**.
  - \`- Nguồn tài liệu:\` Tên giáo trình/slide bộ môn, tên bài, mục, trang hoặc số slide đối chiếu.

## 2. Cấu trúc Markdown (.md) bắt buộc

### 2.1. Mẫu đề theo 1 bài / đề liền mạch
\`\`\`markdown
${EXAM_QUIZ_MD_TEMPLATE.trim()}
\`\`\`

### 2.2. Mẫu đề cả môn sắp xếp theo bài học (đồng nhất cấu trúc, thêm \`## Bài ...\`)
\`\`\`markdown
${EXAM_QUIZ_BY_LESSON_MD_TEMPLATE.trim()}
\`\`\`

## 3. Quy tắc kiểm tra trước khi xuất
1. Dưới \`# Thông tin đề thi\` có đúng các khóa \`- Tiêu đề:\`, \`- Môn:\`, \`- Loại đề:\`, \`- Năm:\`, \`- Khối:\`, và \`- Nguồn đề tổng hợp:\` liệt kê đầy đủ tên đề + link Google Drive dạng \`  - [Tên đề](link Drive)\` (không trộn link giáo trình/slide vào dưới \`- Nguồn đề tổng hợp:\`).
2. Dùng tiêu đề \`## Phần câu hỏi\`. Nếu là **đề cả môn sắp xếp theo bài**, mỗi nhóm bài bắt đầu bằng đúng 1 dòng \`## Bài <số>: <Tên bài học>\` ngay trước các câu hỏi của bài đó.
3. Mỗi câu bắt đầu bằng \`### Câu <số>. <Nội dung câu hỏi>\` (có dấu chấm sau số câu).
4. Các phương án nằm trên từng dòng riêng bắt đầu bằng \`- A.\`, \`- B.\`, \`- C.\`, \`- D.\` (và \`- E.\` nếu đề gốc có 5 phương án; có dấu \`- \` để tránh gộp dòng khi xuất/copy Markdown).
5. Dòng đáp án đúng phải đúng cú pháp \`- Đáp án: A\` (chiếm 1 ký tự \`A\`, \`B\`, \`C\`, \`D\` hoặc \`E\`).
6. Mỗi câu có đủ \`- Đáp án:\`, \`- Giải thích:\`, \`- Nguồn đề:\` (chỉ ghi số câu và tên đề, không gắn link), \`- Nguồn tài liệu:\`.

## 4. Quy cách xuất file
- Xuất toàn bộ đề thi thành **1 file \`.md\` (UTF-8)** (hoặc đặt trong 1 khối mã Markdown) để người dùng bấm **Thêm đề thi → Chọn file .md** hoặc bấm **Import thêm** ngay trong màn hình làm đề trên web Nụ Trối.
`;

/**
 * Parse a structured .md / .txt study note (using `# Heading` lines) into NoteSection[].
 */
export function parseStudyNoteTxt(rawText: string): NoteSection[] {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const blocks: Array<{ title: string; bodyLines: string[] }> = [];
  let current: { title: string; bodyLines: string[] } | null = null;

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,2}\s+(.+)$/);
    if (headingMatch) {
      if (current) blocks.push(current);
      current = { title: headingMatch[1].trim(), bodyLines: [] };
    } else {
      if (!current) {
        if (!line.trim()) continue;
        current = { title: "1. Nội dung bài soạn", bodyLines: [] };
      }
      current.bodyLines.push(line);
    }
  }
  if (current) blocks.push(current);

  const now = Date.now();
  return blocks
    .filter((b) => b.title.trim().length > 0)
    .map((b, idx) => {
      const md = b.bodyLines.join("\n").trim();
      const html = md ? markdownToHtml(md) : "";
      const plainSummary = md
        .replace(/[#*_`>-]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
      return {
        id: `sec_md_${now}_${idx}`,
        title: b.title,
        contentHtml: html,
        summary: plainSummary,
        updatedAt: new Date().toISOString(),
        revisions: [],
      };
    });
}
