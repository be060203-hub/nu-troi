import type { QuizAttempt, QuizBankItem, QuizOptionKey } from "@/types/quiz";

const OPTION_KEYS: QuizOptionKey[] = ["A", "B", "C", "D"];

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

/**
 * Xuất file .doc (HTML-Word UTF-8) mở trực tiếp trên Google Docs & Microsoft Word,
 * bao gồm câu hỏi, đáp án người dùng đã đánh (highlight), đáp án đúng, giải thích & nguồn.
 */
export function exportQuizToGoogleDoc(
  quiz: QuizBankItem,
  attempt: QuizAttempt
): void {
  const total = quiz.questions.length;
  let answered = 0;
  let correct = 0;
  for (const q of quiz.questions) {
    const picked = attempt.selectedAnswers[q.id];
    if (picked) {
      answered++;
      if (q.correctAnswer && picked === q.correctAnswer) correct++;
    }
  }
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;

  const questionBlocks = quiz.questions
    .map((q) => {
      const picked = attempt.selectedAnswers[q.id];
      const isRight = picked && q.correctAnswer && picked === q.correctAnswer;
      const isFlagged = attempt.flaggedQuestionIds.includes(q.id);
      const highlights = attempt.highlightedPhrases[q.id] || [];

      let stemHtml = escapeHtml(q.stem);
      for (const phrase of highlights) {
        if (!phrase.trim()) continue;
        const escaped = escapeHtml(phrase);
        stemHtml = stemHtml.replace(
          escaped,
          `<span style="background-color:#fef08a;padding:1px 3px;">${escaped}</span>`
        );
      }

      const optionsHtml = OPTION_KEYS.map((k) => {
        const text = escapeHtml(q.options[k] || "");
        const isPicked = picked === k;
        const isCorrectOpt = q.correctAnswer === k;

        let bg = "#ffffff";
        let border = "#e2e8f0";
        let badge = "";
        if (isPicked && isCorrectOpt) {
          bg = "#dcfce7";
          border = "#16a34a";
          badge = ` <b style="color:#15803d;">[Bạn chọn — ĐÚNG]</b>`;
        } else if (isPicked && q.correctAnswer && !isCorrectOpt) {
          bg = "#fee2e2";
          border = "#dc2626";
          badge = ` <b style="color:#b91c1c;">[Bạn chọn — SAI]</b>`;
        } else if (isPicked) {
          bg = "#fef9c3";
          border = "#ca8a04";
          badge = ` <b style="color:#a16207;">[Bạn chọn]</b>`;
        } else if (isCorrectOpt) {
          bg = "#ecfdf5";
          border = "#10b981";
          badge = ` <b style="color:#047857;">[Đáp án đúng]</b>`;
        }

        return `<p style="margin:4px 0;padding:6px 10px;background-color:${bg};border-left:4px solid ${border};"><b>${k}.</b> ${text}${badge}</p>`;
      }).join("");

      const statusLabel = !picked
        ? "Chưa làm"
        : !q.correctAnswer
        ? `Đã chọn ${picked}`
        : isRight
        ? `ĐÚNG (Chọn ${picked})`
        : `SAI (Chọn ${picked} · Đáp án đúng: ${q.correctAnswer})`;

      return `
        <div style="margin-bottom:18px;padding-bottom:12px;border-bottom:1px solid #cbd5e1;">
          <p style="margin:0 0 6px 0;font-size:11.5pt;">
            <b style="color:#17368a;">Câu ${q.number}.</b>
            ${q.questionSource ? `<span style="color:#64748b;font-size:10pt;"> [Nguồn đề: ${escapeHtml(q.questionSource)}]</span>` : ""}
            ${isFlagged ? `<span style="color:#d97706;font-size:10pt;"> ★ Gắn cờ xem lại</span>` : ""}
            <br/>${stemHtml}
          </p>
          ${optionsHtml}
          <div style="margin-top:8px;padding:8px 12px;background-color:#f8fafc;border:1px solid #cbd5e1;font-size:10.5pt;">
            <p style="margin:0 0 4px 0;"><b>Kết quả:</b> ${escapeHtml(statusLabel)}${q.correctAnswer ? ` · <b>Đáp án chuẩn: ${q.correctAnswer}</b>` : ""}</p>
            ${q.explanation ? `<p style="margin:0 0 4px 0;"><b>Giải thích chi tiết:</b> ${escapeHtml(q.explanation).replace(/\n/g, "<br/>")}</p>` : ""}
            ${q.referenceSource ? `<p style="margin:0;color:#0f766e;"><b>Nguồn tài liệu đối chiếu:</b> ${escapeHtml(q.referenceSource)}</p>` : ""}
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
    Đã làm: ${answered}/${total} câu · Đúng: ${correct}/${total} (${pct}%)
  </div>
  ${questionBlocks}
</body>
</html>`;

  const blob = new Blob(["\uFEFF", docHtml], {
    type: "application/msword;charset=utf-8",
  });
  triggerDownload(blob, `${slugifyFilename(quiz.title)}-ket-qua.doc`);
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
    "Bạn chọn",
    "Đáp án đúng",
    "Kết quả",
    "Giải thích chi tiết",
    "Nguồn tài liệu",
    "Từ khóa Highlight",
    "Gắn cờ",
  ];

  const rows = quiz.questions.map((q) => {
    const picked = attempt.selectedAnswers[q.id] || "";
    const correct = q.correctAnswer || "";
    const result = !picked
      ? "Chưa làm"
      : !correct
      ? "Chưa có đáp án chuẩn"
      : picked === correct
      ? "Đúng"
      : "Sai";
    const highlights = (attempt.highlightedPhrases[q.id] || []).join("; ");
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
      result,
      q.explanation || "",
      q.referenceSource || "",
      highlights,
      flagged,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  const csvContent = "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
  triggerDownload(blob, `${slugifyFilename(quiz.title)}-bang-dap-an.csv`);
}

/**
 * Tải file mẫu chuẩn Chuẩn Nụ Trối (.doc) để người dùng mở trực tiếp trên Google Docs.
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
