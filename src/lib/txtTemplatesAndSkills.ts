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

export const AI_SKILL_SOAN_BAI_FILENAME = "soan-bai-nu-troi-SKILL.md";
export const AI_SKILL_DE_THI_FILENAME = "de-moi-hlh-SKILL.md";
export const AI_SKILL_THEM_DE_FILENAME = "them-de-hlh-SKILL.md";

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
name: de-moi-hlh
description: "Tổng hợp và định dạng lại đề thi BSNT từ Google Drive (đề thi, nguồn đề, đáp án, giáo trình, slide) thành 1 file Markdown (.md) chuẩn duy nhất để import lên web Nụ Trối cho cả 3 kiểu: đề 1 bài, đề cả môn sắp xếp theo nhiều bài, và đề cả môn liền mạch; giữ trọn bộ chùm câu tình huống liên hoàn đúng thứ tự đề gốc. Sử dụng khi người dùng gọi de moi HLH, yêu cầu tạo đề mới, tổng hợp đề theo bài hoặc đề cả môn để up lên web Nụ Trối."
---
# de moi HLH - Tạo đề thi mới chuẩn Import Web Nụ Trối (.md)

Skill này chuyển đổi toàn bộ tài liệu người dùng gửi từ Google Drive (đề thi, nguồn đề, đáp án, giáo trình/slide) thành **1 file Markdown (.md) chuẩn duy nhất** để web Nụ Trối tự động nhận diện cả 3 kiểu đề mà không bị lỗi.

## 1. Nhận diện 3 kiểu đề (1 chuẩn duy nhất)

1. **Kiểu 1 - Đề theo 1 bài (chỉ 1 bài học)**:
   - Ghi \`- Loại đề: Bài\`.
   - Dưới \`## Phần câu hỏi\`, liệt kê trực tiếp \`### Câu 1.\`, \`### Câu 2.\`... (không dùng dòng \`## Bài ...\`).
2. **Kiểu 2 - Đề cả môn sắp xếp theo nhiều bài**:
   - Ghi \`- Loại đề: Full\`.
   - Dưới \`## Phần câu hỏi\`, phân nhóm từng bài bằng dòng \`## Bài <số>: <Tên bài học>\` ngay phía trên các câu thuộc bài đó.
   - Đánh số \`### Câu 1.\`, \`### Câu 2.\`... **liên tục xuyên suốt cả file** (không reset về Câu 1 khi sang bài mới).
3. **Kiểu 3 - Đề cả môn không sắp xếp theo bài**:
   - Ghi \`- Loại đề: Full\`.
   - Dưới \`## Phần câu hỏi\`, liệt kê liền mạch \`### Câu 1.\` đến \`### Câu N.\` (không chèn \`## Bài ...\`).

## 2. Nguyên tắc xử lý nguồn tài liệu người dùng gửi

- **Tổng hợp toàn bộ đề trong link Drive người dùng gửi**: Xem toàn bộ thư mục/link Drive người dùng cung cấp là kho đề chính thức của đúng môn học đó (không tự ý loại bỏ file với suy đoán môn khác). Quét đầy đủ mọi file đề trong Drive (kể cả Google Docs, \`.docx\`, \`.pdf\`, \`.md\` và cả PDF dạng ảnh chụp/Google Form cần OCR) - chỉ cần có câu thuộc bài người dùng yêu cầu là tổng hợp đủ, đồng thời đối chiếu đáp án độc lập theo giáo trình/slide chính gốc.
- **Giữ trọn bộ chùm câu tình huống liên hoàn (1 case lâm sàng dùng cho nhiều câu)**: Khi đề gốc có 1 tình huống lâm sàng dùng chung để trả lời nhiều câu hỏi sau (VD: 4-5 câu liên hoàn), nếu khi tổng hợp 1 bài nào đó chỉ có 1 câu liên quan còn các câu khác không liên quan thì **vẫn bắt buộc tổng hợp trọn vẹn cả case lâm sàng đó và đầy đủ tất cả các câu hỏi trong chùm**, xếp liền kề nhau theo **đúng thứ tự đề gốc** (không tách rời, không cắt bớt, không đảo thứ tự). Đặt nguyên văn đoạn case ở đầu câu dẫn câu đầu tiên trong chùm (\`[Tình huống lâm sàng cho Câu X-Y] ...\`) và ghi \`[Theo tình huống Câu X]\` ở các câu sau trong chùm.
- **Xếp câu trùng nối tiếp nhau - Chỉ bỏ bớt khi trùng lặp quá nhiều lần**: Giữ lại và xếp nối tiếp liền kề nhau các câu trùng/biến thể (nhất là các bản đổi chữ, đổi phương án nhiễu hoặc đổi kiểu hỏi) với bản mới nhất/đầy đủ nhất đứng trước để người dùng tự kiểm tra; chỉ bỏ bớt bản dư thừa khi một câu bị trùng lặp quá nhiều lần giống hệt nhau nguyên văn (từ 3 bản y hệt trở lên: giữ 1-2 bản mới nhất/đầy đủ nhất và ghi gộp toàn bộ nguồn trùng vào dòng \`- Nguồn đề:\`).
- **Giữ nguyên văn 100% đề gốc**: Không tự ý sửa chữ trong câu dẫn và các phương án \`A\`, \`B\`, \`C\`, \`D\` (hỗ trợ cả phương án \`E\` nếu đề gốc có 5 phương án), không đảo thứ tự đáp án. Xóa bỏ các dấu khoanh sẵn hoặc ghi chú lộ đáp án trong phương án.
- **Tách rõ 2 loại nguồn**:
  - Trên đầu file (\`- Nguồn đề tổng hợp:\`): chỉ liệt kê các link Google Drive của file đề gốc dạng \`  - [Tên đề gốc](link Drive)\`. Không trộn link giáo trình/slide vào mục này.
  - Dưới mỗi câu hỏi: \`- Nguồn đề:\` chỉ ghi văn bản thuần gồm số câu (và trang nếu có) + tên đề gốc, không gắn link Drive; \`- Nguồn tài liệu:\` ghi tên sách/slide, bài, mục, trang/slide đối chiếu.

## 3. Cấu trúc Markdown (.md) bắt buộc

\`\`\`markdown
# Thông tin đề thi
- Tiêu đề: <Tên đề thi đầy đủ>
- Môn: <Ngoại Tổng Quát / Sản Phụ Khoa / Nội Tổng Quát / Nhi Khoa / Toán XSTK / Môn Tổng Hợp>
- Loại đề: <Full hoặc Bài>
- Năm: <Năm mới nhất, VD: 2026>
- Khối: <Ngoại hoặc Nội>
- Nguồn đề tổng hợp:
  - [<Tên file đề gốc 1>](<Link Google Drive đề 1>)
  - [<Tên file đề gốc 2>](<Link Google Drive đề 2>)

## Phần câu hỏi

## Bài 1: <Tên bài học 1 - chỉ ghi dòng này khi làm Kiểu 2 sắp xếp theo bài>

### Câu 1. <Nguyên văn 100% nội dung câu dẫn trên cùng 1 dòng>
- A. <Nguyên văn phương án A>
- B. <Nguyên văn phương án B>
- C. <Nguyên văn phương án C>
- D. <Nguyên văn phương án D>
- Đáp án: B
- Giải thích: <Giải thích súc tích vì sao đúng và loại trừ phương án nhiễu>
- Nguồn đề: Câu 12 (Trang 2) - Đề Y20B Ca 1
- Nguồn tài liệu: <Tên sách / Slide chính gốc - bài, mục, trang/slide>

## Bài 2: <Tên bài học 2 - chỉ ghi khi làm Kiểu 2>

### Câu 2. <Nguyên văn câu 5 phương án nếu đề gốc có E>
- A. <Phương án A>
- B. <Phương án B>
- C. <Phương án C>
- D. <Phương án D>
- E. <Phương án E>
- Đáp án: E
- Giải thích: <Giải thích chi tiết>
- Nguồn đề: Câu 19 - Đề Y21
- Nguồn tài liệu: <Tên sách / Slide chính gốc>
\`\`\`

## 4. Checklist kiểm tra trước khi xuất file

1. Đủ 6 dòng thông tin dưới \`# Thông tin đề thi\`, link Drive chỉ nằm ở \`- Nguồn đề tổng hợp:\`.
2. Mọi chùm câu tình huống liên hoàn (1 case dùng cho nhiều câu) có ít nhất 1 câu liên quan đều đã được giữ trọn vẹn cả case và đủ tất cả các câu hỏi theo đúng thứ tự đề gốc.
3. Mọi câu hỏi bắt đầu bằng \`### Câu <số>. <Nội dung>\` (có dấu chấm và cùng dòng), số câu tăng liên tục từ 1 đến hết file.
4. Mọi phương án có gạch đầu dòng \`- A.\`, \`- B.\`, \`- C.\`, \`- D.\` (thêm \`- E.\` nếu có 5 phương án).
5. Mọi câu có đủ \`- Đáp án:\` (1 ký tự duy nhất A/B/C/D/E), \`- Giải thích:\`, \`- Nguồn đề:\`, \`- Nguồn tài liệu:\`.
6. Xuất thành 1 file \`.md\` (UTF-8) để người dùng bấm **Thêm đề thi -> Chọn file .md** trên web Nụ Trối.
`;

export const AI_SKILL_THEM_DE_MD = `---
name: them-de-hlh
description: "Soạn và định dạng các câu hỏi mới từ Google Drive thành file Markdown (.md) để bấm Import thêm trực tiếp vào một đề thi đang có sẵn trên web Nụ Trối (tự động gộp câu mới vào đúng bài có sẵn hoặc tạo bài mới trong đề cả môn sắp xếp theo bài; giữ trọn bộ chùm câu tình huống liên hoàn đúng thứ tự đề gốc). Sử dụng khi người dùng gọi them de HLH, yêu cầu thêm câu hỏi mới, cập nhật đề mới vào đề có sẵn, hoặc nối thêm bài mới vào đề trên web Nụ Trối."
---
# them de HLH - Thêm câu hỏi vào đề có sẵn trên Web Nụ Trối (.md)

Skill này dùng khi bạn đã có sẵn một đề thi trên web Nụ Trối (đề 1 bài, đề cả môn liền mạch, hoặc **đề cả môn sắp xếp theo bài**) và muốn **Import thêm** câu hỏi mới vào đề đó mà không cần tạo đề mới từ đầu.

## 1. Quy tắc gộp bài thông minh với Web Nụ Trối

- **Khớp đúng bài đã có sẵn**: Khi bổ sung câu hỏi cho một bài đã có trong đề, đặt các câu đó dưới dòng \`## <Tên bài có sẵn>\` (ví dụ \`## Bài 1: Nhiễm trùng đường mật cấp\` hoặc \`## Nhiễm trùng đường mật cấp\`). Web Nụ Trối sẽ tự nhận diện tên bài trùng khớp và **chèn câu mới ngay vào cuối nhóm bài đó**, không đẩy xuống cuối đề.
- **Tự thêm bài mới nếu chưa có**: Nếu câu mới thuộc một bài chưa có trong đề hiện tại, đặt dưới dòng \`## Bài <số>: <Tên bài mới>\` (hoặc \`## <Tên bài mới>\`). Web sẽ tự tạo nhóm bài mới ở cuối đề.
- **Đề không chia bài (đề 1 bài hoặc đề cả môn liền mạch)**: Bỏ qua dòng \`## Bài ...\`, liệt kê trực tiếp các câu mới dưới \`## Phần câu hỏi\`.
- **Tự đánh lại số câu và gộp nguồn đề**: Trong file xuất thêm, chỉ cần đánh số từ \`### Câu 1.\`, \`### Câu 2.\`... liên tục cho đợt câu mới; khi bấm **Import thêm**, web sẽ tự đánh lại số thứ tự toàn đề và tự gộp thêm link nguồn đề mới vào mục \`Nguồn đề tổng hợp\`.

## 2. Nguyên tắc xử lý dữ liệu nguồn

- Chỉ xuất **các câu hỏi mới cần thêm** (tránh lặp lại các câu đã có trong đề cũ nếu người dùng gửi kèm danh sách câu cũ).
- **Giữ trọn bộ chùm câu tình huống liên hoàn (1 case lâm sàng dùng cho nhiều câu)**: Nếu đề bổ sung có 1 tình huống lâm sàng dùng chung cho 4-5 câu hỏi nối tiếp nhau và chỉ có 1 câu liên quan đến bài đang bổ sung (còn các câu khác không liên quan), **vẫn bắt buộc tổng hợp trọn vẹn cả case lâm sàng đó và đầy đủ tất cả các câu hỏi trong chùm**, đặt liền kề nhau theo **đúng thứ tự đề gốc** (không cắt bớt, không tách rời, không đảo thứ tự). Đặt nguyên văn đoạn case ở đầu câu dẫn câu đầu tiên trong chùm (\`[Tình huống lâm sàng cho Câu X-Y] ...\`) và ghi \`[Theo tình huống Câu X]\` ở các câu sau.
- Giữ nguyên văn 100% câu dẫn và phương án \`A\`, \`B\`, \`C\`, \`D\` (và \`E\` nếu có 5 phương án), không đảo đáp án, bỏ dấu khoanh sẵn/gợi ý lộ đáp án.
- Đối chiếu đáp án theo nguồn đáp án và giáo trình/slide người dùng gửi.
- Nếu có nguồn đề mới từ Google Drive, liệt kê ở mục \`- Nguồn đề tổng hợp:\` trên đầu file để web tự gộp vào danh sách nguồn của đề đang làm.

## 3. Cấu trúc Markdown (.md) bắt buộc khi Import thêm

\`\`\`markdown
# Thông tin đề thi
- Nguồn đề tổng hợp:
  - [<Tên file đề mới bổ sung>](<Link Google Drive đề mới>)

## Phần câu hỏi

## <Tên bài đã có sẵn trong đề - web tự chèn vào đúng bài này>

### Câu 1. <Nguyên văn 100% nội dung câu hỏi mới>
- A. <Phương án A>
- B. <Phương án B>
- C. <Phương án C>
- D. <Phương án D>
- Đáp án: A
- Giải thích: <Giải thích súc tích theo giáo trình/slide>
- Nguồn đề: Câu 5 (Trang 1) - Đề BSNT 2026
- Nguồn tài liệu: <Tên sách / Slide chính gốc>

## <Tên bài mới chưa có trong đề - web tự tạo bài mới>

### Câu 2. <Nguyên văn 100% nội dung câu hỏi thuộc bài mới>
- A. <Phương án A>
- B. <Phương án B>
- C. <Phương án C>
- D. <Phương án D>
- Đáp án: C
- Giải thích: <Giải thích súc tích>
- Nguồn đề: Câu 18 (Trang 3) - Đề BSNT 2026
- Nguồn tài liệu: <Tên sách / Slide chính gốc>
\`\`\`

## 4. Checklist trước khi xuất file

1. Tên bài sau \`## \` viết chuẩn, sạch (nếu muốn gộp vào bài đã có thì viết khớp tên bài trong đề đang mở).
2. Mọi chùm câu tình huống liên hoàn (1 case dùng cho nhiều câu) có ít nhất 1 câu liên quan đều đã được giữ trọn vẹn cả case và đủ tất cả các câu hỏi theo đúng thứ tự đề gốc.
3. Mọi câu đều dùng \`### Câu <số>. <Nội dung>\`, phương án \`- A.\` đến \`- D.\` (hoặc \`- E.\`), kèm đủ \`- Đáp án:\`, \`- Giải thích:\`, \`- Nguồn đề:\`, \`- Nguồn tài liệu:\`.
4. Xuất thành 1 file \`.md\` (UTF-8) để người dùng mở đề đang làm trên web Nụ Trối và bấm **Import thêm**.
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
