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
- Định nghĩa ngắn gọn theo Giáo trình / Slide Bộ môn.
- Dịch tễ học nổi bật và phân loại chính.

# 2. Nguyên nhân & Bệnh sinh
- Nhóm nguyên nhân thường gặp nhất (tỷ lệ %, tác nhân hàng đầu).
- Cơ chế bệnh sinh cốt lõi dễ ra câu hỏi trắc nghiệm.

# 3. Lâm sàng & Cận lâm sàng
- Tam chứng / triệu chứng cơ năng và thực thể điển hình.
- Cận lâm sàng đầu tay vs Tiêu chuẩn vàng chẩn đoán.

# 4. Chẩn đoán & Phân độ
- Tiêu chuẩn chẩn đoán (VD: Tokyo Guidelines 2018, FIGO...).
- Bảng phân độ mức độ nặng và chẩn đoán phân biệt.

# 5. Điều trị & Phác đồ
- Nguyên tắc hồi sức & điều trị nội khoa (kháng sinh kinh nghiệm, liều).
- Chỉ định can thiệp / phẫu thuật và thời điểm mổ.

# 6. Biến chứng, Tiên lượng & Bẫy đề
- Biến chứng nguy hiểm nhất và dấu hiệu nhận biết sớm.
- Các bẫy trắc nghiệm hay gặp khi thi BSNT PNT.
`;

export const SYLLABUS_TOPICS_TXT_TEMPLATE = `1. Áp xe gan | high | BV Bình Dân
2. Viêm túi mật do sỏi | high | BV Gia Định
3. Nhiễm trùng đường mật cấp | high | TG18
4. Ung thư đại tràng | medium | BM Ngoại PNT
`;

export const AI_SKILL_SOAN_BAI_MD = `---
name: soan-bai-nu-troi
description: Soạn bài học y khoa ôn thi BSNT chuẩn định dạng .txt để import trực tiếp vào web Nụ Trối (tự động tách thành các mục Bài soạn chung).
---

# Quy tắc soạn bài chuẩn Import Web Nụ Trối (.txt)

Khi người dùng yêu cầu soạn bài học y khoa từ giáo trình, slide bộ môn hoặc tài liệu đính kèm:

1. **Nguồn kiến thức**: Bám sát 100% giáo trình và slide bộ môn người dùng cung cấp (ghi chú rõ tên sách/slide, trang/mục khi nêu mốc số liệu hoặc tiêu chuẩn phân độ). Không tự bịa số liệu hay phác đồ.
2. **Định dạng đầu ra (.txt)**:
   - Mỗi phần lớn bắt đầu bằng đúng 1 dòng tiêu đề có dấu \`# \` ở đầu dòng (web Nụ Trối sẽ tự tách mỗi dòng \`# ...\` thành 1 mục riêng trong Bài soạn chung).
   - Dùng gạch đầu dòng \`-\`, in đậm \`**từ khóa**\` cho mốc số liệu/tiêu chuẩn vàng/bẫy đề, và bảng Markdown nếu cần so sánh phân độ.
   - Không chèn lời mở đầu hay kết luận thừa ngoài nội dung bài soạn.

## Khung chuẩn 6 mục (có thể điều chỉnh theo tính chất bài):

\`\`\`txt
# 1. Đại cương & Định nghĩa
- ...

# 2. Nguyên nhân & Bệnh sinh
- ...

# 3. Lâm sàng & Cận lâm sàng
- ...

# 4. Chẩn đoán & Phân độ
- ...

# 5. Điều trị & Phác đồ
- ...

# 6. Biến chứng, Tiên lượng & Bẫy đề
- ...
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
