import type {
  HighlightColor,
  QuizAttempt,
  QuizBankItem,
  QuizOptionKey,
  TextHighlight,
} from "@/types/quiz";

const OPTION_KEYS: QuizOptionKey[] = ["A", "B", "C", "D"];

const HIGHLIGHT_BG_HEX: Record<HighlightColor, string> = {
  yellow: "#fef08a",
  green: "#bbf7d0",
  pink: "#fbcfe8",
  blue: "#bfdbfe",
  red: "#fecdd3",
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeCsvCell(s: string): string {
  const clean = (s ?? "").replace(/\r?\n/g, " | ");
  if (/[",\n]/.test(clean)) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function slugifyFilename(title: string): string {
  return (
    title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 60) || "de-thi-nu-troi"
  );
}

function applyHtmlHighlights(text: string, highlights: TextHighlight[]): string {
  let html = escapeHtml(text);
  for (const h of highlights) {
    if (!h.text?.trim()) continue;
    const escaped = escapeHtml(h.text);
    const bg = HIGHLIGHT_BG_HEX[h.color] || HIGHLIGHT_BG_HEX.yellow;
    html = html.replace(
      escaped,
      `<span style="background-color:${bg};padding:1px 3px;">${escaped}</span>`
    );
  }
  return html;
}

/**
 * Xuất file .doc (HTML-Word UTF-8) mở trực tiếp trên Google Docs & Microsoft Word,
 * bao gồm câu hỏi, highlight từ khóa, phương án bạn đánh dấu, ghi chú cá nhân,
 * đáp án chuẩn mới nhất (đã gồm chỉnh sửa của bạn), giải thích chi tiết & nguồn.
 */
export function exportQuizToGoogleDoc(
  quiz: QuizBankItem,
  attempt: QuizAttempt
): void {
  const total = quiz.questions.length;
  let markedCount = 0;
  let editedCount = 0;
  let notedCount = 0;

  for (const q of quiz.questions) {
    if (attempt.selectedAnswers[q.id]) markedCount++;
    if (q.editedAt) editedCount++;
    if (attempt.notes?.[q.id]?.trim()) notedCount++;
  }

  const questionBlocks = quiz.questions
    .map((q) => {
      const picked = attempt.selectedAnswers[q.id];
      const note = attempt.notes?.[q.id]?.trim() || "";
      const isFlagged = attempt.flaggedQuestionIds.includes(q.id);
      const qHighlights = attempt.textHighlights?.[q.id] || {};
      const stemHighlights = qHighlights.stem || [];

      const stemHtml = applyHtmlHighlights(q.stem, stemHighlights);

      const optionsHtml = OPTION_KEYS.map((k) => {
        const optHighlights = qHighlights[k] || [];
        const textHtml = applyHtmlHighlights(q.options[k] || "", optHighlights);
        const isPicked = picked === k;
        const isCorrectOpt = q.correctAnswer === k;

        let bg = "#ffffff";
        let border = "#e2e8f0";
        let badge = "";

        if (isPicked && isCorrectOpt) {
          bg = "#fef9c3";
          border = "#16a34a";
          badge = ` <b style="color:#15803d;">[Ans của tôi · Đáp án đúng]</b>`;
        } else if (isPicked) {
          bg = "#fef9c3";
          border = "#eab308";
          badge = ` <b style="color:#a16207;">[Ans của tôi]</b>`;
        } else if (isCorrectOpt) {
          bg = "#ecfdf5";
          border = "#10b981";
          badge = ` <b style="color:#047857;">[Đáp án đúng]</b>`;
        }

        return `<p style="margin:4px 0;padding:6px 10px;background-color:${bg};border-left:4px solid ${border};"><b>${k}.</b> ${textHtml}${badge}</p>`;
      }).join("");

      const editedTag = q.editedAt
        ? ` <span style="color:#2563eb;font-size:9.5pt;">(Đã đính chính ${new Date(
            q.editedAt
          ).toLocaleDateString("vi-VN")})</span>`
        : "";

      return `
        <div style="margin-bottom:18px;padding-bottom:12px;border-bottom:1px solid #cbd5e1;">
          <p style="margin:0 0 6px 0;font-size:11.5pt;">
            <b style="color:#17368a;">Câu ${q.number}.</b>
            ${
              q.questionSource
                ? `<span style="color:#64748b;font-size:10pt;"> [Nguồn đề: ${escapeHtml(
                    q.questionSource
                  )}]</span>`
                : ""
            }
            ${
              isFlagged
                ? `<span style="color:#d97706;font-size:10pt;"> ★ Xem lại</span>`
                : ""
            }
            <br/>${stemHtml}
          </p>
          ${optionsHtml}
          ${
            note
              ? `<div style="margin-top:8px;padding:7px 11px;background-color:#fffbeb;border-left:4px solid #f59e0b;font-size:10.5pt;"><b>Ghi chú của tôi:</b> ${escapeHtml(
                  note
                ).replace(/\n/g, "<br/>")}</div>`
              : ""
          }
          <div style="margin-top:8px;padding:8px 12px;background-color:#f8fafc;border:1px solid #cbd5e1;font-size:10.5pt;">
            <p style="margin:0 0 4px 0;">
              <b>Đáp án chuẩn:</b> ${q.correctAnswer || "Chưa có"}${editedTag}
              ${picked ? ` · <b>Ans bạn đánh dấu:</b> ${picked}` : ""}
            </p>
            ${
              q.explanation
                ? `<p style="margin:0 0 4px 0;"><b>Giải thích chi tiết:</b> ${escapeHtml(
                    q.explanation
                  ).replace(/\n/g, "<br/>")}</p>`
                : ""
            }
            ${
              q.referenceSource
                ? `<p style="margin:0;color:#0f766e;"><b>Nguồn tài liệu đối chiếu:</b> ${escapeHtml(
                    q.referenceSource
                  )}</p>`
                : ""
            }
          </div>
        </div>
      `;
    })
    .join("\n");

  const docHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(quiz.title)}</title>
  <style>
    body { font-family: Arial, "Be Vietnam Pro", sans-serif; font-size: 11pt; line-height: 1.5; color: #0f172a; }
    h1 { color: #17368a; font-size: 16pt; margin-bottom: 4px; }
    .meta { color: #475569; font-size: 10pt; margin-bottom: 16px; }
  </style>
</head>
<body>
  <h1>${escapeHtml(quiz.title)}</h1>
  <div class="meta">
    Xuất từ Nụ Trối Study Hub · Ngày xuất: ${new Date().toLocaleDateString("vi-VN")} ·
    Tổng: ${total} câu · Đã highlight ans: ${markedCount} · Có ghi chú: ${notedCount} · Đã chỉnh sửa lời giải: ${editedCount}
  </div>
  ${questionBlocks}
</body>
</html>`;

  const blob = new Blob(["\uFEFF", docHtml], {
    type: "application/msword;charset=utf-8",
  });
  triggerDownload(blob, `${slugifyFilename(quiz.title)}-on-tap.doc`);
}

/**
 * Xuất file .csv (UTF-8 BOM) mở trực tiếp trong Google Sheets không lỗi font tiếng Việt.
 */
export function exportQuizToGoogleSheetCsv(
  quiz: QuizBankItem,
  attempt: QuizAttempt
): void {
  const headers = [
    "STT",
    "Nguồn đề",
    "Câu hỏi",
    "Đáp án A",
    "Đáp án B",
    "Đáp án C",
    "Đáp án D",
    "Ans của tôi",
    "Đáp án đúng",
    "Đã chỉnh sửa",
    "Ghi chú cá nhân",
    "Giải thích chi tiết",
    "Nguồn tài liệu",
    "Từ khóa Highlight",
    "Gắn cờ",
  ];

  const rows = quiz.questions.map((q) => {
    const picked = attempt.selectedAnswers[q.id] || "";
    const correct = q.correctAnswer || "";
    const edited = q.editedAt
      ? `Đã sửa (${new Date(q.editedAt).toLocaleDateString("vi-VN")})`
      : "";
    const note = attempt.notes?.[q.id] || "";
    const qHighlights = attempt.textHighlights?.[q.id] || {};
    const allHighlights = Object.values(qHighlights)
      .flat()
      .map((h) => h.text)
      .filter(Boolean)
      .join("; ");
    const flagged = attempt.flaggedQuestionIds.includes(q.id) ? "Có" : "";

    return [
      String(q.number),
      q.questionSource || "",
      q.stem,
      q.options.A || "",
      q.options.B || "",
      q.options.C || "",
      q.options.D || "",
      picked,
      correct,
      edited,
      note,
      q.explanation || "",
      q.referenceSource || "",
      allHighlights,
      flagged,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  const csvContent =
    "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
  triggerDownload(blob, `${slugifyFilename(quiz.title)}-bang-dap-an.csv`);
}

/**
 * Xuất đề thi gốc đã import ra file .md chuẩn form Nụ Trối
 * để người dùng có thể gửi AI tổng hợp hoặc chỉnh sửa rồi import lại.
 */
export function exportQuizToMarkdown(
  quiz: QuizBankItem,
  meta?: {
    subjectName?: string;
    examScopeLabel?: string;
    year?: number | null;
  }
): void {
  const lines: string[] = [
    "# Thông tin đề thi",
    `- Tiêu đề: ${quiz.title}`,
    `- Môn: ${meta?.subjectName || ""}`,
    `- Loại đề: ${meta?.examScopeLabel || "Theo bài"}`,
    `- Năm: ${meta?.year || new Date().getFullYear()}`,
    "",
    "## Phần câu hỏi",
    "",
  ];

  quiz.questions.forEach((q, idx) => {
    const num = q.number || idx + 1;
    lines.push(`### Câu ${num}. ${q.stem || ""}`.trim());
    for (const key of OPTION_KEYS) {
      lines.push(`${key}. ${q.options?.[key] || ""}`.trimEnd());
    }
    if (q.correctAnswer) {
      lines.push(`Đáp án: ${q.correctAnswer}`);
    }
    if (q.explanation?.trim()) {
      lines.push(`Giải thích: ${q.explanation.trim()}`);
    }
    if (q.questionSource?.trim()) {
      lines.push(`Nguồn đề: ${q.questionSource.trim()}`);
    }
    if (q.referenceSource?.trim()) {
      lines.push(`Nguồn tài liệu: ${q.referenceSource.trim()}`);
    }
    lines.push("");
  });

  const blob = new Blob(["\uFEFF", lines.join("\n")], {
    type: "text/markdown;charset=utf-8",
  });
  triggerDownload(blob, `${slugifyFilename(quiz.title)}.md`);
}

/**
 * Tải file mẫu chuẩn Nụ Trối (.md UTF-8).
 */
export function downloadSampleTxtTemplate(templateText: string): void {
  const blob = new Blob(["\uFEFF", templateText], {
    type: "text/markdown;charset=utf-8",
  });
  triggerDownload(blob, "mau-de-thi-nu-troi.md");
}

/**
 * Tải file mẫu chuẩn Chuẩn Nụ Trối (.doc) để tương thích ngược.
 */
export function downloadSampleGoogleDoc(templateText: string): void {
  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>Mau-De-Thi-Chuan-Nu-Troi</title></head>
<body style="font-family:Arial,sans-serif;font-size:11pt;white-space:pre-wrap;line-height:1.5;">${escapeHtml(
    templateText
  )}</body></html>`;
  const blob = new Blob(["\uFEFF", html], {
    type: "application/msword;charset=utf-8",
  });
  triggerDownload(blob, "mau-de-thi-chuan-nu-troi.doc");
}
