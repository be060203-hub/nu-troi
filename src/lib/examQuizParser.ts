import type { ExamScope, StudyTrack } from "@/types";
import type { QuizOptionKey, QuizOptionsMap, QuizQuestion, QuizSourceExam } from "@/types/quiz";
import { sanitizeExternalUrl } from "@/lib/utils";

export interface ParsedExamMetadata {
  title: string;
  subjectId: string | null;
  examScope: ExamScope;
  year: number | null;
  track: StudyTrack | null;
  sourceExams: QuizSourceExam[];
}

export interface ParsedQuizDocument {
  metadata: ParsedExamMetadata;
  questions: QuizQuestion[];
  warnings: string[];
}

export const SAMPLE_GOOGLE_DOC_TEMPLATE = `# Thông tin đề thi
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

export const SAMPLE_MULTI_LESSON_TEMPLATE = `# Thông tin đề thi
- Tiêu đề: Đề thi Ngoại Tổng Quát theo nhiều bài (Mẫu Mới Nụ Trối)
- Môn: Ngoại Tổng Quát
- Loại đề: Full
- Năm: 2025
- Khối: Ngoại
- Nguồn đề tổng hợp:
  - [Đề Y20B Ca 1](https://drive.google.com/file/d/1example_de_y20b_ca1/view)

## Phần câu hỏi

## Bài 1: Nhiễm trùng đường mật cấp
### Câu 1. Bệnh nhân nam 72 tuổi nhập viện vì đau hạ sườn phải, sốt 39.5°C, vàng da, huyết áp 80/50 mmHg, tiểu cầu 85.000/mm³. Chẩn đoán phân độ và xử trí ưu tiên theo Tokyo Guidelines 2018?
- A. Nhiễm trùng đường mật Độ II — Kháng sinh tĩnh mạch đơn thuần
- B. Nhiễm trùng đường mật Độ III — Hồi sức + Kháng sinh + Giải áp đường mật khẩn cấp (ERCP)
- C. Nhiễm trùng đường mật Độ II — Phẫu thuật mở thám sát ống mật chủ cấp cứu
- D. Nhiễm trùng đường mật Độ I — Theo dõi nội khoa 48 giờ rồi đánh giá lại
- Đáp án: B
- Giải thích: Có rối loạn tuần hoàn và giảm tiểu cầu <100.000/mm³ -> Độ III (Nặng) theo TG18.
- Nguồn đề: Câu 12 (Trang 2) - Đề Y20B Ca 1
- Nguồn tài liệu: Sách Ngoại Tiêu Hóa PNT 2024 - Bài Nhiễm trùng đường mật cấp.

## Bài 2: Viêm túi mật cấp
### Câu 2. Tiêu chuẩn nào sau đây thuộc nhóm B (Dấu hiệu viêm toàn thân) trong chẩn đoán Viêm túi mật cấp theo Tokyo Guidelines 2018?
- A. Dấu Murphy dương tính
- B. Dày thành túi mật >= 4 mm trên siêu âm
- C. CRP tăng >= 3 mg/dL hoặc Bạch cầu > 10.000/mm³
- D. Đau hoặc ấn đau vùng hạ sườn phải
- Đáp án: C
- Giải thích: Nhóm B là dấu hiệu viêm toàn thân (Sốt, CRP tăng, tăng bạch cầu).
- Nguồn đề: Câu 19 (Trang 3) - Đề Y20B Ca 1
- Nguồn tài liệu: Slide Viêm túi mật cấp - BM Ngoại ĐHYK PNT, Slide 14.
`;

function cleanText(raw: string): string {
  return raw
    .replace(/\uFEFF/g, "")
    .replace(/\u200B/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\\([[\]])/g, "$1")
    .replace(/\*\*(.*?)\*\*/g, "$1");
}

function expandCollapsedQuestionLines(lines: string[]): string[] {
  const result: string[] = [];
  const metaSplitRegex =
    /\s+(?=(?:[-*]\s+)?(?:Đáp án(?:\s*đúng)?|Dap an(?:\s*dung)?|Answer|Giải thích|Giai thich|Phân tích|Phan tich|Explanation|Nguồn đề|Nguon de|Nguồn câu hỏi|Nguon cau hoi|Nguồn gốc|Nguon goc|Nguồn tài liệu|Nguon tai lieu|Tài liệu đối chiếu|Tai lieu doi chieu|Trích dẫn|Trich dan|Nguồn tham khảo|Nguon tham khao|Reference)\s*[:：\-])/gi;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      result.push(rawLine);
      continue;
    }

    // Split inline metadata markers (Đáp án:, Giải thích:, Nguồn đề:, Nguồn tài liệu:)
    const metaSegments = trimmed.split(metaSplitRegex);
    for (const seg of metaSegments) {
      const s = seg.trim();
      if (!s) continue;

      // If this segment starts with option A. and also has inline B./C./D./E., split them onto separate lines
      if (
        /^(?:[-*]\s+)?A\s*[.)：:]\s+/i.test(s) &&
        /\s+B\s*[.)：:]\s+/i.test(s)
      ) {
        const optParts = s.split(/\s+(?=[BCDE]\s*[.)：:]\s+)/);
        for (const p of optParts) {
          const pt = p.trim();
          if (pt) result.push(pt);
        }
      } else {
        result.push(s);
      }
    }
  }
  return result;
}

function detectSubjectId(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s.includes("ngoại thần kinh") || s.includes("ngoai than kinh") || s.includes("ngoại tk") || s.includes("ngoai tk"))
    return "sub_y5_ngoaitk";
  if (s.includes("nội thần kinh") || s.includes("noi than kinh") || s.includes("nội tk") || s.includes("noi tk"))
    return "sub_y5_noitk";
  if (s.includes("lão") || s.includes("lao khoa")) return "sub_y5_lao_khoa";
  if (s === "lao" || s.includes("bệnh lao") || s.includes("lao phổi") || s.includes("lao phoi"))
    return "sub_y5_lao";
  if (s.includes("tmh") || s.includes("tai mũi họng") || s.includes("tai mui hong"))
    return "sub_y5_tmh";
  if (s.includes("da liễu") || s.includes("da lieu")) return "sub_y5_dalieu";
  if (s.includes("tâm thần") || s.includes("tam than")) return "sub_y5_tamthan";
  if (s.includes("huyết học") || s.includes("huyet hoc")) return "sub_y5_huyethoc";
  if (s === "mắt" || s === "mat" || s.includes("nhãn khoa") || s.includes("nhan khoa"))
    return "sub_y5_mat";
  if (s.includes("ngoại") || s.includes("ngoai")) return "sub_ngoai";
  if (s.includes("sản") || s.includes("san") || s.includes("phụ khoa")) return "sub_san";
  if (s.includes("nội") || s.includes("noi")) return "sub_noi";
  if (s.includes("nhi")) return "sub_nhi";
  if (s.includes("toán") || s.includes("toan") || s.includes("xstk") || s.includes("thống kê"))
    return "sub_toan";
  if (
    s.includes("tổng hợp") ||
    s.includes("tong hop") ||
    s.includes("cơ sở") ||
    s.includes("co so") ||
    s.includes("giải phẫu") ||
    s.includes("sinh lý") ||
    s.includes("hóa sinh")
  )
    return "sub_tonghop";
  return null;
}

function parseSourceExamEntries(raw: string): QuizSourceExam[] {
  const cleaned = raw
    .replace(/[\uFEFF\u200B\u200C\u200D]/g, "")
    .trim()
    .replace(/^(?:[-*+•]\s+|\d+[.)]\s+)/, "")
    .trim();
  if (!cleaned) return [];

  // Match one or more Markdown links on the line (supports nested brackets like [[ĐÂM BANG 2.0] ...](url))
  const mdLinkRegex = /\[((?:[^[\]]|\[[^[\]]*\])+)\]\(\s*<?([^)\s>]+)>?\s*\)/g;
  const mdMatches = Array.from(cleaned.matchAll(mdLinkRegex));
  if (mdMatches.length > 0) {
    const entries: QuizSourceExam[] = [];
    for (const m of mdMatches) {
      const name = m[1].replace(/[`*]/g, "").trim();
      const rawUrl = m[2].replace(/[`*]/g, "").trim();
      const url = sanitizeExternalUrl(rawUrl);
      if (url) {
        entries.push({ name: name || url, url });
      } else if (name) {
        entries.push({ name });
      }
    }
    if (entries.length > 0) return entries;
  }

  // Pipe / dash / colon + URL: "Tên đề | https://..." or "Tên đề - docs.google.com/..."
  const urlMatch = cleaned.match(
    /(https?:\/\/[^\s)>]+|(?:drive|docs|sheets|slides)\.google\.com\/[^\s)>]+)/i
  );
  if (urlMatch && typeof urlMatch.index === "number") {
    const url = sanitizeExternalUrl(urlMatch[1]);
    const before = cleaned
      .slice(0, urlMatch.index)
      .replace(/[\s|:\-–—(<]+$/, "")
      .replace(/^\[|\]$/g, "")
      .trim();
    if (url) {
      return [{ name: before || url, url }];
    }
  }

  // Plain exam name without URL
  return [{ name: cleaned }];
}

function parseMetadata(text: string): ParsedExamMetadata {
  const meta: ParsedExamMetadata = {
    title: "",
    subjectId: null,
    examScope: "full",
    year: null,
    track: null,
    sourceExams: [],
  };

  // Restrict metadata parsing to header section before "## Phần câu hỏi" / "# Danh sách câu hỏi" or first "Câu 1"
  const splitMatch = text.match(
    /^(?:#{1,3}\s*(?:PHẦN CÂU HỎI|PHAN CAU HOI|DANH SÁCH CÂU HỎI|DANH SACH CAU HOI)\b|(?:#{1,4}\s+)?(?:Câu|Cau|Question|Q)\s*1(?:\s*[.:：)\-]|\s*$))/im
  );
  const headerText =
    splitMatch && typeof splitMatch.index === "number"
      ? text.slice(0, splitMatch.index)
      : text.slice(0, 4000);

  const titleMatch = headerText.match(/^(?:[-*]\s+)?(?:Tiêu đề|Tieu de|Tên đề|Ten de)\s*[:：]\s*(.+)$/im);
  if (titleMatch) meta.title = titleMatch[1].trim();

  const subjectMatch = headerText.match(/^(?:[-*]\s+)?(?:Môn|Mon|Môn học|Mon hoc)\s*[:：]\s*(.+)$/im);
  if (subjectMatch) meta.subjectId = detectSubjectId(subjectMatch[1]);

  const scopeMatch = headerText.match(/^(?:[-*]\s+)?(?:Loại đề|Loai de|Phạm vi|Pham vi)\s*[:：]\s*(.+)$/im);
  if (scopeMatch) {
    const val = scopeMatch[1].toLowerCase();
    meta.examScope = val.includes("bài") || val.includes("bai") || val.includes("topic") ? "topic" : "full";
  }

  const yearMatch = headerText.match(/^(?:[-*]\s+)?(?:Năm|Nam|Năm thi|Nam thi)\s*[:：]\s*(\d{4})/im);
  if (yearMatch) meta.year = Number.parseInt(yearMatch[1], 10);

  const trackMatch = headerText.match(/^(?:[-*]\s+)?(?:Khối|Khoi|Khối thi|Khoi thi)\s*[:：]\s*(.+)$/im);
  if (trackMatch) {
    const v = trackMatch[1].toLowerCase();
    if (v.includes("y5")) meta.track = "y5";
    else if (v.includes("nội") || v.includes("noi")) meta.track = "noi";
    else if (v.includes("ngoại") || v.includes("ngoai")) meta.track = "ngoai";
  }

  // Parse source exams list from "- Nguồn đề tổng hợp:" or "## Nguồn đề tổng hợp"
  const headerLines = headerText.split("\n");
  const seenMap = new Map<string, QuizSourceExam>();
  const addSourceEntries = (entries: QuizSourceExam[]) => {
    for (const entry of entries) {
      const key = (entry.name || entry.url || "").toLowerCase();
      if (!key) continue;
      const existing = seenMap.get(key);
      if (!existing) {
        seenMap.set(key, entry);
        meta.sourceExams.push(entry);
      } else if (!existing.url && entry.url) {
        existing.url = entry.url;
      }
    }
  };

  let inSourcesBlock = false;
  for (const rawLine of headerLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (inSourcesBlock) {
        // Keep reading across blank lines only if we're in a ## heading section; otherwise end bullet block
        continue;
      }
      continue;
    }

    // Standalone heading: "## Nguồn đề tổng hợp" / "## Link đề gốc" / "## Danh sách đề gốc"
    if (
      /^#{1,3}\s*(?:Nguồn đề tổng hợp|Nguon de tong hop|Nguồn đề gốc|Nguon de goc|Danh sách đề gốc|Danh sach de goc|Link đề gốc|Link de goc)\s*[:：]?\s*$/i.test(
        trimmed
      )
    ) {
      inSourcesBlock = true;
      continue;
    }

    // Bullet key under "# Thông tin đề thi": "- Nguồn đề tổng hợp: ..."
    const srcHeaderMatch = trimmed.match(
      /^(?:[-*]\s+)?(?:Nguồn đề tổng hợp|Nguon de tong hop|Nguồn đề gốc|Nguon de goc|Danh sách đề gốc|Danh sach de goc|Link đề gốc|Link de goc)\s*[:：]\s*(.*)$/i
    );
    if (srcHeaderMatch) {
      inSourcesBlock = true;
      const inlineVal = srcHeaderMatch[1].trim();
      if (inlineVal) {
        for (const piece of inlineVal.split(/\s*;\s*/)) {
          addSourceEntries(parseSourceExamEntries(piece));
        }
      }
      continue;
    }

    if (inSourcesBlock) {
      // Stop if another top-level heading or another top-level metadata key starts (e.g. "- Giáo trình & Slide đối chiếu:", "- Bài học:", "- Tiêu đề:")
      const isTopLevelBulletKey =
        /^[-*]\s+[^[\n]+[:：]\s*$/.test(rawLine) &&
        !/https?:\/\//i.test(trimmed) &&
        !/\[[^\]]+\]\([^)]+\)/.test(trimmed);
      if (
        /^#{1,4}\s+/.test(trimmed) ||
        isTopLevelBulletKey ||
        /^(?:[-*]\s+)?(?:Tiêu đề|Tieu de|Tên đề|Ten de|Môn|Mon|Môn học|Mon hoc|Bài học|Bai hoc|Loại đề|Loai de|Phạm vi|Pham vi|Năm|Nam|Năm thi|Nam thi|Khối|Khoi|Khối thi|Khoi thi|Thời gian|Thoi gian|Số câu|So cau|Giáo trình|Giao trinh|Tài liệu|Tai lieu)\b[^:\n]*[:：]/i.test(
          trimmed
        )
      ) {
        inSourcesBlock = false;
        continue;
      }
      addSourceEntries(parseSourceExamEntries(trimmed));
    }
  }

  if (!meta.title) {
    const firstNonEmpty = headerText
      .split("\n")
      .map((l) => l.trim())
      .find(
        (l) =>
          l &&
          !l.startsWith("===") &&
          !/^#*\s*(?:THÔNG TIN ĐỀ THI|PHẦN CÂU HỎI|NGUỒN ĐỀ TỔNG HỢP|NGUỒN ĐỀ GỐC|DANH SÁCH ĐỀ GỐC|LINK ĐỀ GỐC)/i.test(l) &&
          !/^#*\s*Câu\s+\d+/i.test(l)
      );
    if (firstNonEmpty && firstNonEmpty.length <= 160) {
      meta.title = firstNonEmpty.replace(/^#+\s*/, "").trim();
    }
  }

  return meta;
}

function extractAnswerKeyMap(answerSection: string): Record<
  number,
  {
    correctAnswer: QuizOptionKey | null;
    explanation: string;
    referenceSource: string;
    questionSource: string;
  }
> {
  const map: Record<
    number,
    {
      correctAnswer: QuizOptionKey | null;
      explanation: string;
      referenceSource: string;
      questionSource: string;
    }
  > = {};

  if (!answerSection.trim()) return map;

  const lines = answerSection.split("\n");
  let currentNum: number | null = null;
  let currentLines: string[] = [];

  const flush = () => {
    if (currentNum === null) return;
    const block = currentLines.join("\n").trim();
    const ansMatch =
      block.match(/(?:Đáp án(?:\s*đúng)?|Dap an(?:\s*dung)?|Chọn|Chon)\s*[:：\-]?\s*([ABCDE])\b/i) ||
      block.match(/^(?:Câu|Cau)\s*\d+\s*[:：.\-\s]+\s*([ABCDE])\b/i);
    const correctAnswer = ansMatch ? (ansMatch[1].toUpperCase() as QuizOptionKey) : null;

    const qSourceMatch = block.match(/\[(?:Nguồn đề|Nguon de|Nguồn|Nguon)\s*[:：]\s*([^\]]+)\]/i);
    const questionSource = qSourceMatch ? qSourceMatch[1].trim() : "";

    const refMatch = block.match(
      /(?:Nguồn tài liệu|Nguon tai lieu|Tài liệu đối chiếu|Tai lieu doi chieu|Trích dẫn|Trich dan|Nguồn tham khảo|Nguon tham khao)\s*[:：]\s*([\s\S]+?)$/i
    );
    const referenceSource = refMatch ? refMatch[1].trim() : "";

    let explanation = "";
    const expMatch = block.match(
      /(?:Giải thích|Giai thich|Phân tích|Phan tich)\s*[:：]\s*([\s\S]+?)(?=(?:\n(?:Nguồn tài liệu|Nguon tai lieu|Tài liệu đối chiếu|Tai lieu doi chieu|Trích dẫn|Trich dan|Nguồn tham khảo|Nguon tham khao)\s*[:：])|$)/i
    );
    if (expMatch) {
      explanation = expMatch[1].trim();
    } else {
      // Fallback: strip header & reference
      explanation = block
        .replace(/^(?:Câu|Cau)\s*\d+\s*[:：.\-\s]*/i, "")
        .replace(/\[(?:Nguồn đề|Nguon de|Nguồn|Nguon)\s*[:：]\s*[^\]]+\]/gi, "")
        .replace(/(?:Đáp án(?:\s*đúng)?|Dap an(?:\s*dung)?)\s*[:：\-]?\s*[ABCD]\b\.?/i, "")
        .replace(/(?:Nguồn tài liệu|Nguon tai lieu|Tài liệu đối chiếu|Tai lieu doi chieu|Trích dẫn|Trich dan)\s*[:：][\s\S]*$/i, "")
        .replace(/^[|\-–—:\s]+/, "")
        .trim();
    }

    map[currentNum] = {
      correctAnswer,
      explanation,
      referenceSource,
      questionSource,
    };
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const startMatch = line.match(/^(?:Câu|Cau)\s*(\d+)\s*(?:[.:：\-–—\s]|$)/i);
    if (startMatch) {
      flush();
      currentNum = Number.parseInt(startMatch[1], 10);
      currentLines = [line];
    } else if (currentNum !== null) {
      currentLines.push(rawLine);
    }
  }
  flush();

  return map;
}

export function parseQuizFromText(rawText: string): ParsedQuizDocument {
  const text = cleanText(rawText);
  const metadata = parseMetadata(text);
  const warnings: string[] = [];

  // Split optional end-of-document answer key section (RHM FULL style)
  const answerHeadingRegex =
    /^(?:={2,}\s*)?(?:TAB\s*\d*\s*[:：\-]?\s*)?(?:ĐÁP ÁN VÀ GIẢI THÍCH|DAP AN VA GIAI THICH|BẢNG ĐÁP ÁN|BANG DAP AN|PHẦN ĐÁP ÁN|PHAN DAP AN).*$/im;
  const answerHeadingMatch = text.match(answerHeadingRegex);

  let questionsPart = text;
  let answerPart = "";
  if (answerHeadingMatch && typeof answerHeadingMatch.index === "number") {
    questionsPart = text.slice(0, answerHeadingMatch.index);
    answerPart = text.slice(answerHeadingMatch.index + answerHeadingMatch[0].length);
  }

  const endAnswerMap = extractAnswerKeyMap(answerPart);

  // Split questions by "Câu X." or "Câu X:" or "Question X."
  const lines = questionsPart.split("\n");
  const rawBlocks: Array<{ number: number; sectionLabel: string; lines: string[] }> = [];
  let currentSection = "";
  let currentBlock: { number: number; sectionLabel: string; lines: string[] } | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (currentBlock) currentBlock.lines.push("");
      continue;
    }

    // Track section / TAB labels (ignore standard header headings)
    if (
      /^#{1,3}\s*(?:THÔNG TIN ĐỀ THI|PHẦN CÂU HỎI|DANH SÁCH CÂU HỎI|NGUỒN ĐỀ TỔNG HỢP|NGUỒN ĐỀ GỐC|DANH SÁCH ĐỀ GỐC|LINK ĐỀ GỐC)\s*$/i.test(
        trimmed
      )
    ) {
      continue;
    }
    if (
      /^(?:TAB\s+\d+|PHẦN\s+[A-Z0-9]+|===\s*[^=]+===)/i.test(trimmed) &&
      !/THÔNG TIN ĐỀ THI|PHẦN CÂU HỎI|DANH SÁCH CÂU HỎI/i.test(trimmed)
    ) {
      currentSection = trimmed.replace(/^=+\s*|\s*=+$/g, "").trim();
      continue;
    }

    const qMatch = trimmed.match(/^(?:#{1,4}\s+)?(?:Câu|Cau|Question|Q)\s*(\d+)(?:\s*[.:：)\-]\s*(.*)|\s*)$/i);
    if (qMatch) {
      if (currentBlock) rawBlocks.push(currentBlock);
      const inlineStem = (qMatch[2] || "").trim();
      currentBlock = {
        number: Number.parseInt(qMatch[1], 10),
        sectionLabel: currentSection,
        lines: inlineStem ? [inlineStem] : [],
      };
    } else if (/^#{2,3}\s+\S/.test(trimmed)) {
      currentSection = trimmed.replace(/^#{2,3}\s+/, "").trim();
      continue;
    } else if (currentBlock) {
      currentBlock.lines.push(trimmed);
    }
  }
  if (currentBlock) rawBlocks.push(currentBlock);

  const questions: QuizQuestion[] = [];

  for (let i = 0; i < rawBlocks.length; i++) {
    const blk = rawBlocks[i];
    const options: QuizOptionsMap = { A: "", B: "", C: "", D: "" };
    const stemLines: string[] = [];
    let activeField: "stem" | QuizOptionKey | "explanation" | "reference" | "source" = "stem";
    let correctAnswer: QuizOptionKey | null = null;
    const explanationLines: string[] = [];
    const referenceLines: string[] = [];
    let questionSource = "";

    const expandedLines = expandCollapsedQuestionLines(blk.lines);
    for (const line of expandedLines) {
      const t = line.trim();
      if (!t) continue;

      // Check inline metadata fields
      const ansMatch = t.match(/^(?:[-*]\s+)?(?:Đáp án(?:\s*đúng)?|Dap an(?:\s*dung)?|Answer)\s*[:：\-]\s*([ABCDE])\b(.*)$/i);
      if (ansMatch) {
        correctAnswer = ansMatch[1].toUpperCase() as QuizOptionKey;
        const rest = ansMatch[2].trim();
        if (rest && !/^[.)]+$/.test(rest)) {
          // Sometimes people write "Đáp án: B - Giải thích: ..."
          const inlineExp = rest.match(/(?:Giải thích|Giai thich)\s*[:：]\s*(.+)$/i);
          if (inlineExp) explanationLines.push(inlineExp[1].trim());
        }
        activeField = "explanation";
        continue;
      }

      const expMatch = t.match(/^(?:[-*]\s+)?(?:Giải thích|Giai thich|Phân tích|Phan tich|Explanation)\s*[:：]\s*(.*)$/i);
      if (expMatch) {
        if (expMatch[1].trim()) explanationLines.push(expMatch[1].trim());
        activeField = "explanation";
        continue;
      }

      const refMatch = t.match(
        /^(?:[-*]\s+)?(?:Nguồn tài liệu|Nguon tai lieu|Tài liệu đối chiếu|Tai lieu doi chieu|Trích dẫn|Trich dan|Nguồn tham khảo|Nguon tham khao|Reference)\s*[:：]\s*(.*)$/i
      );
      if (refMatch) {
        if (refMatch[1].trim()) referenceLines.push(refMatch[1].trim());
        activeField = "reference";
        continue;
      }

      const qSrcLineMatch = t.match(/^(?:[-*]\s+)?(?:Nguồn đề|Nguon de|Nguồn câu hỏi|Nguon cau hoi|Nguồn gốc|Nguon goc)\s*[:：]\s*(.*)$/i);
      if (qSrcLineMatch) {
        questionSource = qSrcLineMatch[1].trim();
        activeField = "source";
        continue;
      }

      // Check A. / B. / C. / D. / E. options (only before explanation/reference starts)
      if (activeField === "stem" || activeField === "A" || activeField === "B" || activeField === "C" || activeField === "D" || activeField === "E") {
        const optMatch = t.match(/^(?:[-*]\s+)?([ABCDE])\s*[.)：:]\s*(.+)$/i);
        if (optMatch) {
          const key = optMatch[1].toUpperCase() as QuizOptionKey;
          options[key] = optMatch[2].trim();
          activeField = key;
          continue;
        }
      }

      // Continuation lines
      if (activeField === "stem") {
        stemLines.push(t);
      } else if (activeField === "A" || activeField === "B" || activeField === "C" || activeField === "D" || activeField === "E") {
        options[activeField] = `${options[activeField] || ""} ${t}`.trim();
      } else if (activeField === "explanation") {
        explanationLines.push(t);
      } else if (activeField === "reference") {
        referenceLines.push(t);
      } else if (activeField === "source") {
        questionSource = `${questionSource} ${t}`.trim();
      }
    }

    // Extract inline [Nguồn đề: ...] or [Nguồn: ...] from stem
    let stem = stemLines.join(" ").trim();
    const bracketSrc = stem.match(/\[(?:Nguồn đề|Nguon de|Nguồn|Nguon)\s*[:：]\s*([^\]]+)\]/i);
    if (bracketSrc) {
      if (!questionSource) questionSource = bracketSrc[1].trim();
      stem = stem.replace(bracketSrc[0], "").replace(/\s{2,}/g, " ").trim();
    }

    // Merge with end-of-doc answer key if inline is missing
    const endKey = endAnswerMap[blk.number];
    if (!correctAnswer && endKey?.correctAnswer) {
      correctAnswer = endKey.correctAnswer;
    }
    let explanation = explanationLines.join("\n").trim();
    if (!explanation && endKey?.explanation) {
      explanation = endKey.explanation;
    }
    let referenceSource = referenceLines.join("\n").trim();
    if (!referenceSource && endKey?.referenceSource) {
      referenceSource = endKey.referenceSource;
    }
    if (!questionSource && endKey?.questionSource) {
      questionSource = endKey.questionSource;
    }

    const missingOpts = (["A", "B", "C", "D"] as QuizOptionKey[]).filter((k) => !options[k]);
    if (missingOpts.length > 0) {
      warnings.push(`Câu ${blk.number}: thiếu phương án ${missingOpts.join(", ")}.`);
    }
    if (!correctAnswer) {
      warnings.push(`Câu ${blk.number}: chưa có dòng "Đáp án: A/B/C/D".`);
    }

    questions.push({
      id: `q_${blk.number}_${i}`,
      number: blk.number,
      stem: stem || `(Câu ${blk.number})`,
      options,
      correctAnswer,
      explanation,
      questionSource,
      referenceSource,
      sectionLabel: blk.sectionLabel || undefined,
    });
  }

  if (questions.length === 0) {
    warnings.push(
      'Không tìm thấy câu hỏi nào. Hãy đảm bảo mỗi câu bắt đầu bằng "Câu 1.", "Câu 2." và các đáp án bắt đầu bằng "A.", "B.", "C.", "D.".'
    );
  }

  return { metadata, questions, warnings };
}

export function extractGoogleDocId(url: string): string | null {
  const m = url.trim().match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/);
  return m ? m[1] : null;
}

export async function fetchGoogleDocPlainText(url: string): Promise<string> {
  const docId = extractGoogleDocId(url);
  if (!docId) {
    throw new Error("Link không phải Google Docs hợp lệ (dạng https://docs.google.com/document/d/...).");
  }
  const exportUrl = `https://docs.google.com/document/d/${docId}/export?format=txt`;
  try {
    const res = await fetch(exportUrl, { mode: "cors" });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const txt = await res.text();
    if (!txt.trim() || txt.includes("<!DOCTYPE html>")) {
      throw new Error("File đang ở chế độ riêng tư hoặc yêu cầu đăng nhập Google.");
    }
    return txt;
  } catch {
    throw new Error(
      'Không thể tải trực tiếp do trình duyệt chặn CORS hoặc file Google Docs đang đặt chế độ Riêng tư. Cách xử lý nhanh (5 giây): mở file Google Docs -> chọn "Tệp (File) -> Tải xuống -> Microsoft Word (.docx)" hoặc "Văn bản thuần túy (.txt)" rồi tải lên ở tab bên cạnh, HOẶC bấm Ctrl+A, Ctrl+C rồi dán vào tab "Dán văn bản".'
    );
  }
}

export async function readDocxFileAsText(file: File): Promise<string> {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value || "";
}
