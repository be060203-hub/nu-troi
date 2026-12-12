import type { NoteSection } from "@/types";
import { markdownToHtml } from "@/lib/noteImporter";

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const STUDY_NOTE_TXT_TEMPLATE = `# 1. Đại cương & Định nghĩa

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
- **Bẫy trắc nghiệm BSNT PNT:**
  - Bẫy 1: ...
  - Bẫy 2: ...
`;

export const SYLLABUS_TOPICS_TXT_TEMPLATE = `1. Áp xe gan | high | BV Bình Dân
2. Viêm túi mật do sỏi | high | BV Gia Định
3. Nhiễm trùng đường mật cấp | high | TG18
4. Ung thư đại tràng | medium | BM Ngoại PNT
`;

export const AI_SKILL_SOAN_BAI_MD = `---
name: soan-bai-nu-troi
description: Soạn bài học y khoa ôn thi BSNT chuẩn định dạng .txt phân cấp rõ ràng (mục con ### và thụt lề nhiều cấp) để import trực tiếp vào web Nụ Trối.
---

# Quy tắc soạn bài chuẩn Import Web Nụ Trối (.txt)

Khi người dùng yêu cầu soạn bài học y khoa từ giáo trình, slide bộ môn hoặc tài liệu đính kèm:

1. **Nguồn kiến thức**: Bám sát 100% giáo trình và slide bộ môn người dùng cung cấp (ghi chú rõ tên sách/slide, trang/mục khi nêu mốc số liệu hoặc tiêu chuẩn phân độ). Không tự bịa số liệu hay phác đồ.
2. **Cấu trúc phân cấp bắt buộc (để web hiển thị rõ ràng, không bị phẳng)**:
   - **6 mục lớn (\`# \`)**: Mỗi phần lớn bắt đầu bằng đúng 1 dòng \`# <Tên mục>\` (web Nụ Trối sẽ tự tách mỗi dòng \`# ...\` thành 1 mục riêng trong Bài soạn chung).
   - **Mục con (\`### \`)**: Khi trong 1 phần lớn có nhiều nhóm ý (như *Triệu chứng cơ năng*, *Triệu chứng thực thể*, *Cận lâm sàng*), bắt buộc dùng \`### \` (ví dụ \`### 3.1. Triệu chứng cơ năng\`) để tạo tiêu đề con có thanh nhấn nổi bật.
   - **Thụt lề nhiều cấp (\`- \`, \`  - \`, \`    - \`)**: Không liệt kê mọi dòng cùng 1 cấp. Dùng 2 dấu cách (\`  - \`) cho ý con và 4 dấu cách (\`    - \`) cho chi tiết cấp 3 dưới ý cha.
   - **Khoảng trống & nhấn mạnh**: Luôn có 1 dòng trống trước mỗi \`### \` và bảng Markdown; in đậm \`**từ khóa**\` cho mốc số liệu/tiêu chuẩn vàng/bẫy đề.

## Khung chuẩn 6 mục phân cấp:

\`\`\`txt
# 1. Đại cương & Định nghĩa

### 1.1. Định nghĩa & Phân loại
- **Định nghĩa:** ...
- **Phân loại:**
  - **Loại A:** ...
  - **Loại B:** ...

# 2. Nguyên nhân & Bệnh sinh
- **Nguyên nhân:** ...
- **Cơ chế:**
  - Bước 1: ...
  - Bước 2: ...

# 3. Lâm sàng & Cận lâm sàng

### 3.1. Triệu chứng cơ năng
- **Triệu chứng chính:** ...
  - Chi tiết A: ...
  - Chi tiết B: ...

### 3.2. Triệu chứng thực thể
- **Khám thấy:** ...

### 3.3. Cận lâm sàng
- **Siêu âm / Hình ảnh học:**
  - *Thể toàn phần:* ...
  - *Thể bán phần:* ...

# 4. Chẩn đoán & Phân độ
- **Tiêu chuẩn chẩn đoán:** ...
- **Chẩn đoán phân biệt:**
  - Bệnh A vs Bệnh B: ...

# 5. Điều trị & Phác đồ
- **Nội khoa:** ...
- **Ngoại khoa / Can thiệp:** ...

# 6. Biến chứng, Tiên lượng & Bẫy đề
- **Điểm hay ra thi:** ...
- **Bẫy thường gặp:**
  - Bẫy 1: ...
  - Bẫy 2: ...
\`\`\`

3. **Xuất file**: Cung cấp nội dung trong khối mã thuần hoặc xuất thành file \`.txt\` UTF-8 để người dùng bấm **Import .txt** trực tiếp vào bài học trên web Nụ Trối.
`;

export const AI_SKILL_DE_THI_MD = `---
name: tao-de-nu-troi
description: Tổng hợp và giải chi tiết đề thi trắc nghiệm y khoa chuẩn định dạng .txt để import trực tiếp vào web Nụ Trối.
---

# Quy tắc tạo đề thi chuẩn Import Web Nụ Trối (.txt)

Khi người dùng yêu cầu tổng hợp hoặc biên soạn đề thi trắc nghiệm để import vào web Nụ Trối:

1. **Giữ nguyên cấu trúc đề gốc** (nếu làm từ đề có sẵn): Giữ nguyên câu hỏi và số lượng phương án gốc (2, 3 hoặc 4 đáp án đều giữ nguyên, không tự chế thêm đáp án khuyết nếu người dùng yêu cầu giữ nguyên bản).
2. **Giải thích độc lập, có nguồn đối chiếu**: Đối chiếu trực tiếp Giáo trình và Slide bộ môn; ghi rõ tên sách/slide, bài, trang/slide cụ thể ở dòng \`Nguồn tài liệu:\`.
3. **Định dạng bắt buộc (.txt)**:

\`\`\`txt
Tiêu đề: [Tên đề thi]
Môn: [Ngoại Tổng Quát / Sản Phụ Khoa / Nội Khoa / Nhi Khoa / Toán XSTK / Môn Tổng Hợp Cơ Sở]
Năm: 2025

Câu 1. [Nội dung câu hỏi]
A. [Phương án A]
B. [Phương án B]
C. [Phương án C]
D. [Phương án D]
Đáp án: B
Giải thích: [Giải thích súc tích, đúng trọng tâm lâm sàng và lý do loại trừ các phương án khác]
Nguồn câu hỏi: [VD: Câu 12 (Trang 2) - Đề Y20B]
Nguồn tài liệu: [VD: Giáo trình Ngoại Tiêu Hóa PNT 2025, Bài Viêm ruột thừa, trang 84]

Câu 2. ...
\`\`\`

4. **Xuất file**: Xuất dưới dạng file \`.txt\` (UTF-8) hoặc khối văn bản thuần để người dùng bấm **Thêm đề thi → Chọn file .txt** trên web Nụ Trối.
`;

/**
 * Parse a structured .txt study note (using `# Heading` lines) into NoteSection[].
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
        id: `sec_txt_${now}_${idx}`,
        title: b.title,
        contentHtml: html,
        summary: plainSummary,
        updatedAt: new Date().toISOString(),
        revisions: [],
      };
    });
}
