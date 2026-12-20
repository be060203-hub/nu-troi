"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Lightbulb,
  MessageCircleQuestion,
  Sparkles,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { cn, SUBJECT_COLOR_HEX, topicHref, TRACK_META } from "@/lib/utils";
import {
  CORE_PRINCIPLES,
  EXAM_OVERVIEW,
  SUBJECT_STRATEGIES,
  type SubjectStrategy,
} from "@/data/studyGuide";
import { ClinicQAPanel } from "@/components/ClinicQAPanel";
import {
  AI_SKILL_DE_THI_FILENAME,
  AI_SKILL_DE_THI_MD,
  AI_SKILL_SOAN_BAI_FILENAME,
  AI_SKILL_SOAN_BAI_MD,
  AI_SKILL_THEM_DE_FILENAME,
  AI_SKILL_THEM_DE_MD,
  copyTextToClipboard,
  downloadTextFile,
  EXAM_QUIZ_BY_LESSON_MD_TEMPLATE,
  EXAM_QUIZ_MD_TEMPLATE,
  STUDY_NOTE_MD_TEMPLATE,
} from "@/lib/txtTemplatesAndSkills";

type GuideFilter =
  | "all"
  | "overview"
  | "principles"
  | "strat_ngoai"
  | "strat_san"
  | "strat_toan"
  | "strat_coso";

const FILTER_PILLS: Array<{ key: GuideFilter; label: string }> = [
  { key: "all", label: "Tất cả" },
  { key: "overview", label: "Tổng quan & Điều kiện" },
  { key: "principles", label: "Nguyên tắc vàng" },
  { key: "strat_ngoai", label: "Ngoại Tổng Quát" },
  { key: "strat_san", label: "Sản Phụ Khoa" },
  { key: "strat_toan", label: "Toán XSTK" },
  { key: "strat_coso", label: "4 Môn Cơ sở" },
];

export default function GuidePage() {
  const { visibleClinicQuestions, activeTrack } = useStore();
  const [activeTab, setActiveTab] = useState<"strategy" | "clinic_qa" | "ai_skills">(
    "strategy"
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "clinic_qa" || tab === "ai_skills" || tab === "strategy") {
      setActiveTab(tab);
    }
  }, []);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sectionFilter, setSectionFilter] = useState<GuideFilter>("all");
  const [collapsedSections, setCollapsedSections] = useState<
    Record<string, boolean>
  >({});

  const pendingQACount = useMemo(
    () => visibleClinicQuestions.filter((q) => q.status === "pending").length,
    [visibleClinicQuestions]
  );

  const toggleSection = (key: string) => {
    setCollapsedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const showSection = (key: GuideFilter) =>
    sectionFilter === "all" || sectionFilter === key;

  const displayedStrategies = useMemo(() => {
    if (sectionFilter === "all") return SUBJECT_STRATEGIES;
    return SUBJECT_STRATEGIES.filter((s) => s.id === sectionFilter);
  }, [sectionFilter]);

  return (
    <div className="space-y-5">
      {/* Header + Top Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Compass className="h-5 w-5 text-surgical-600" />
            Cẩm nang Ôn thi BSNT &amp; Sổ Hỏi Thầy/Cô
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Tổng hợp chiến thuật thực chiến từ Review Thủ khoa Khối Ngoại PNT
            2024 và ghi chú hỏi giảng viên lâm sàng.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab("strategy")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
              activeTab === "strategy"
                ? "bg-white text-surgical-700 shadow-sm dark:bg-slate-900 dark:text-surgical-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
            )}
          >
            <BookOpenCheck className="h-3.5 w-3.5" />
            Chiến thuật ôn thi (Review BSNT PNT 2024)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("clinic_qa")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
              activeTab === "clinic_qa"
                ? "bg-white text-surgical-700 shadow-sm dark:bg-slate-900 dark:text-surgical-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
            )}
          >
            <MessageCircleQuestion className="h-3.5 w-3.5" />
            Sổ Hỏi Thầy/Cô
            {pendingQACount > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800 dark:bg-amber-900/70 dark:text-amber-200">
                {pendingQACount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ai_skills")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
              activeTab === "ai_skills"
                ? "bg-white text-purple-700 shadow-sm dark:bg-slate-900 dark:text-purple-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
            )}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Skill AI &amp; Mẫu .md
          </button>
        </div>
      </div>

      {activeTab === "clinic_qa" ? (
        <ClinicQAPanel hideHeader />
      ) : activeTab === "ai_skills" ? (
        <div className="space-y-4">
          <div className="glass-card border-l-4 border-l-purple-500 p-4 sm:p-5">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Sparkles className="h-4 w-4 text-purple-600" />
              Bộ 3 Skill AI chuẩn Nụ Trối (Đồng bộ 100% với Gemini Skills)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Tất cả <strong>Bài soạn chung</strong>, <strong>Tạo đề mới (de moi HLH)</strong> và <strong>Thêm câu vào đề có sẵn (them de HLH)</strong> đều dùng chung 1 chuẩn Markdown (<strong>.md</strong>) và YAML frontmatter hợp lệ để mọi thành viên tải về upload trực tiếp lên Gemini Skills không bị lỗi.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                <p className="font-bold text-slate-900 dark:text-white">Bước 1: Nạp Skill vào AI</p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Tải file <code>SKILL.md</code> (up thẳng lên Gemini Skills hoặc đính kèm vào cuộc trò chuyện) cùng tài liệu nguồn.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                <p className="font-bold text-slate-900 dark:text-white">Bước 2: AI xuất nội dung .md</p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  AI sẽ tự chia mục Toggle <code>#</code> (với bài soạn) hoặc chia <code>### Câu 1.</code>, đáp án, giải thích, nguồn (với đề thi).
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                <p className="font-bold text-slate-900 dark:text-white">Bước 3: Import 1 nút lên web</p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Lưu file <code>.md</code> hoặc dán trực tiếp vào nút <strong>Import .md</strong> trong Bài học hoặc Đề thi.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Skill 1: Soạn bài */}
            <section className="glass-card flex flex-col justify-between p-4 sm:p-5 space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                    <FileText className="h-3.5 w-3.5" />
                    Skill 1 · Bài soạn chung
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {AI_SKILL_SOAN_BAI_FILENAME}
                  </span>
                </div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  Skill AI Soạn Bài Giảng Y Khoa (.md)
                </h4>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Hướng dẫn AI soạn bài học theo chuẩn Notion/Nụ Trối: tách tự động các mục Toggle bằng tiêu đề <code>#</code>, hỗ trợ Callout bẫy đề, bảng so sánh, công thức LaTeX (<code>$...$</code>) và bám sát giáo trình/slide PNT.
                </p>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 max-h-44 overflow-y-auto whitespace-pre-wrap">
                  {STUDY_NOTE_MD_TEMPLATE}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(AI_SKILL_SOAN_BAI_FILENAME, AI_SKILL_SOAN_BAI_MD)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-purple-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải SKILL.md (Soạn bài)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(AI_SKILL_SOAN_BAI_MD);
                    if (ok) {
                      setCopiedId("skill_bai");
                      setTimeout(() => setCopiedId(null), 2000);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300 bg-purple-50 px-3 py-2 text-xs font-semibold text-purple-700 hover:bg-purple-100 dark:border-purple-700 dark:bg-purple-950/40 dark:text-purple-300"
                >
                  {copiedId === "skill_bai" ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === "skill_bai" ? "Đã copy Skill" : "Copy nội dung Skill"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile("mau-bai-soan-nu-troi.md", STUDY_NOTE_MD_TEMPLATE)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  Tải file mẫu (.md)
                </button>
              </div>
            </section>

            {/* Skill 2: de moi HLH */}
            <section className="glass-card flex flex-col justify-between p-4 sm:p-5 space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <FileText className="h-3.5 w-3.5" />
                    Skill 2 · de moi HLH (Tạo đề mới)
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {AI_SKILL_DE_THI_FILENAME}
                  </span>
                </div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  Skill AI de moi HLH — Tạo Đề Mới (Cả 3 Kiểu)
                </h4>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Đồng nhất 1 chuẩn <code>.md</code> cho cả 3 kiểu: <strong>đề 1 bài</strong>, <strong>đề cả môn sắp xếp theo bài</strong> (<code>## Bài ...</code>), và <strong>đề cả môn liền mạch</strong>. Hỗ trợ 4–5 phương án A–E, giữ nguyên văn đề gốc và nguồn Drive.
                </p>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 max-h-44 overflow-y-auto whitespace-pre-wrap">
                  {EXAM_QUIZ_MD_TEMPLATE}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(AI_SKILL_DE_THI_FILENAME, AI_SKILL_DE_THI_MD)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải de moi HLH (.md)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(AI_SKILL_DE_THI_MD);
                    if (ok) {
                      setCopiedId("skill_de");
                      setTimeout(() => setCopiedId(null), 2000);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  {copiedId === "skill_de" ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === "skill_de" ? "Đã copy Skill" : "Copy nội dung Skill"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile("mau-de-thi-nu-troi.md", EXAM_QUIZ_MD_TEMPLATE)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  Tải file mẫu (.md)
                </button>
              </div>
            </section>

            {/* Skill 3: them de HLH */}
            <section className="glass-card flex flex-col justify-between p-4 sm:p-5 space-y-4 lg:col-span-2">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-700 dark:bg-teal-950/50 dark:text-teal-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Skill 3 · them de HLH (Import thêm vào đề có sẵn)
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {AI_SKILL_THEM_DE_FILENAME}
                  </span>
                </div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  Skill AI them de HLH — Nối Thêm Câu Mới Vào Đề Có Sẵn (Tự Gộp Đúng Bài)
                </h4>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Dùng khi bấm <strong>Import thêm</strong> ngay trong màn hình làm đề. Với đề cả môn sắp xếp theo bài, các câu có tiêu đề <code>## &lt;Tên bài&gt;</code> khớp bài có sẵn sẽ tự động chèn vào cuối đúng bài đó; bài chưa có sẽ tự tạo nhóm bài mới và đánh lại số câu liên tục.
                </p>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 max-h-40 overflow-y-auto whitespace-pre-wrap">
                  {EXAM_QUIZ_BY_LESSON_MD_TEMPLATE}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(AI_SKILL_THEM_DE_FILENAME, AI_SKILL_THEM_DE_MD)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải them de HLH (.md)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(AI_SKILL_THEM_DE_MD);
                    if (ok) {
                      setCopiedId("skill_them_de");
                      setTimeout(() => setCopiedId(null), 2000);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/40 dark:text-teal-300"
                >
                  {copiedId === "skill_them_de" ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === "skill_them_de" ? "Đã copy Skill" : "Copy nội dung Skill"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      "mau-de-nhieu-bai-nu-troi.md",
                      EXAM_QUIZ_BY_LESSON_MD_TEMPLATE
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  Tải file mẫu nhiều bài (.md)
                </button>
              </div>
            </section>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Track-aware Hint */}
          {activeTrack === "noi" && (
            <div className="glass-card border-l-4 border-l-rose-500 px-4 py-2.5 text-xs text-slate-700 dark:text-slate-200">
              <span className="font-bold text-rose-700 dark:text-rose-300">
                {TRACK_META.noi.shortLabel}:
              </span>{" "}
              Tổng quan, 4 Nguyên tắc vàng, Toán XSTK và Môn Tổng Hợp (4 môn Cơ
              sở) áp dụng trực tiếp cho khối thi của bạn. Phần Ngoại Tổng Quát
              &amp; Sản Phụ Khoa bên dưới là kinh nghiệm tham khảo thêm từ
              Review Thủ khoa Khối Ngoại 2024.
            </div>
          )}

          {/* Quick Filter Pills */}
          <div className="flex flex-wrap gap-2">
            {FILTER_PILLS.map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setSectionFilter(pill.key)}
                className={cn(
                  "rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                  sectionFilter === pill.key
                    ? "bg-surgical-700 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                )}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* 1. Tổng quan & Điều kiện */}
          {showSection("overview") && (
            <section className="glass-card p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-surgical-50 px-2.5 py-0.5 text-[11px] font-bold text-surgical-700 dark:bg-surgical-950/60 dark:text-surgical-300">
                    <Award className="h-3.5 w-3.5" />
                    {EXAM_OVERVIEW.author}
                  </div>
                  <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">
                    {EXAM_OVERVIEW.title}
                  </h3>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {EXAM_OVERVIEW.scoreBreakdown}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSection("overview")}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Thu gọn / Mở rộng"
                >
                  {collapsedSections["overview"] ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronUp className="h-4 w-4" />
                  )}
                </button>
              </div>

              {!collapsedSections["overview"] && (
                <div className="space-y-4">
                  {/* Requirements */}
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                    {EXAM_OVERVIEW.requirements.map((req) => (
                      <div
                        key={req.title}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40"
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {req.title}
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                          {req.detail}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Exam Structure */}
                  <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3.5 dark:border-sky-900 dark:bg-sky-950/30 space-y-2">
                    <p className="text-xs font-bold text-sky-900 dark:text-sky-200">
                      Cấu trúc thi: {EXAM_OVERVIEW.structureSummary}
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {EXAM_OVERVIEW.subjects.map((slot) => (
                        <div
                          key={slot.slot}
                          className="rounded-lg bg-white/90 p-2.5 text-xs shadow-sm dark:bg-slate-900/90"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[10px] font-bold uppercase text-sky-700 dark:text-sky-300">
                              {slot.slot}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {slot.format}
                            </span>
                          </div>
                          <p className="mt-0.5 font-bold text-slate-900 dark:text-slate-100">
                            {slot.subject}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                            {slot.note}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 3 Official PNT Links */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      3 Cổng thông tin chính thức ĐHYK Phạm Ngọc Thạch
                    </p>
                    <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                      {EXAM_OVERVIEW.officialLinks.map((link) => (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex flex-col justify-between rounded-xl border border-slate-200 p-3 text-xs transition hover:border-surgical-400 hover:bg-surgical-50/40 dark:border-sky-300/20 dark:hover:border-sky-400/50 dark:hover:bg-sky-500/10"
                        >
                          <div>
                            <p className="font-bold text-surgical-700 group-hover:underline dark:text-surgical-300 flex items-center justify-between gap-1">
                              <span>{link.label}</span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500">
                              {link.note}
                            </p>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 2. Nguyên tắc vàng */}
          {showSection("principles") && (
            <section className="glass-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-500" />4 Nguyên tắc
                  vàng xuyên suốt kỳ ôn thi
                </h3>
                <button
                  type="button"
                  onClick={() => toggleSection("principles")}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {collapsedSections["principles"] ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronUp className="h-4 w-4" />
                  )}
                </button>
              </div>

              {!collapsedSections["principles"] && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {CORE_PRINCIPLES.map((prin) => (
                    <div
                      key={prin.id}
                      className="rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 dark:border-teal-900 dark:bg-teal-950/25 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-700 font-mono text-[11px] font-bold text-white">
                          {prin.order}
                        </span>
                        <h4 className="text-xs font-bold text-teal-950 dark:text-teal-100">
                          {prin.title}
                        </h4>
                      </div>
                      {prin.quote && (
                        <p className="rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] italic font-medium text-teal-800 dark:bg-slate-900/70 dark:text-teal-200">
                          &ldquo;{prin.quote}&rdquo;
                        </p>
                      )}
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        {prin.summary}
                      </p>
                      <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-disc pl-4">
                        {prin.actionItems.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 3. Subject Strategies */}
          {displayedStrategies.map((strat) => (
            <StrategyCard
              key={strat.id}
              strategy={strat}
              collapsed={!!collapsedSections[strat.id]}
              onToggle={() => toggleSection(strat.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function StrategyCard({
  strategy,
  collapsed,
  onToggle,
}: {
  strategy: SubjectStrategy;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const hex = SUBJECT_COLOR_HEX[strategy.subjectId] || "#2350C6";
  return (
    <section className="glass-card p-4 sm:p-5 space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: hex }}
            />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {strategy.title}
            </h3>
            {strategy.id === "strat_coso" && (
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                1 Đề kết hợp 4 môn Cơ sở
              </span>
            )}
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              Mục tiêu: {strategy.targetScore}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{strategy.examFormat}</p>
        </div>

        <button
          type="button"
          onClick={onToggle}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Thu gọn / Mở rộng"
        >
          {collapsed ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronUp className="h-4 w-4" />
          )}
        </button>
      </div>

      {!collapsed && (
        <div className="space-y-4">
          {/* Core Strategy + Pitfalls */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-xl border border-surgical-200 bg-surgical-50/40 p-3.5 dark:border-surgical-900 dark:bg-surgical-950/25 space-y-2">
              <p className="flex items-center gap-1.5 text-xs font-bold text-surgical-800 dark:text-surgical-200">
                <Lightbulb className="h-3.5 w-3.5" />
                Chiến thuật cốt lõi
              </p>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200 list-disc pl-4">
                {strategy.coreStrategy.map((line, i) => (
                  <li key={i} className="leading-relaxed">
                    {line}
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5 space-y-3">
              {strategy.pitfalls.length > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5 dark:border-rose-900 dark:bg-rose-950/25 space-y-1.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Bẫy đề thi &amp; Sai lầm cần tránh
                  </p>
                  <ul className="space-y-1 text-xs text-rose-900 dark:text-rose-100 list-disc pl-4">
                    {strategy.pitfalls.map((p, i) => (
                      <li key={i} className="leading-relaxed">
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Tài liệu trọng tâm
                </p>
                <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {strategy.materials.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* 9-Topic Ngoại TQ Breakdown */}
          {strategy.ngoaiTopics && strategy.ngoaiTopics.length > 0 && (
            <div className="space-y-2.5 pt-1">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Phân tích chi tiết 9 Chủ đề Ngoại Tổng Quát (bấm tên bài để mở
                ghi chú &amp; tài liệu):
              </p>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                {strategy.ngoaiTopics.map((item) => (
                  <div
                    key={item.topicId}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/40 space-y-2"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={topicHref(item.topicId)}
                          className="font-bold text-surgical-700 hover:underline dark:text-surgical-300"
                        >
                          {item.title}
                        </Link>
                            </div>
                      <p className="text-[11px] font-medium text-slate-500">
                        {item.lecturerOrHospital}
                      </p>
                      <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300 list-disc pl-4">
                        {item.keyFocus.map((kf, i) => (
                          <li key={i}>{kf}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                      {item.pitfall && (
                        <p className="rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                          Bẫy: {item.pitfall}
                        </p>
                      )}
                      <p className="text-[10px] text-slate-400">
                        Nguồn: {item.sources.join(" · ")}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4 Môn Cơ Sở Sub-strategies */}
          {strategy.coSoSubStrategies &&
            strategy.coSoSubStrategies.length > 0 && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 pt-1">
                {strategy.coSoSubStrategies.map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/40 space-y-2"
                  >
                    <h4 className="font-bold text-slate-900 dark:text-white">
                      {sub.name}
                    </h4>

                    {sub.steps && sub.steps.length > 0 && (
                      <ol className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5 text-[11px] text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
                        {sub.steps.map((step, i) => (
                          <li key={i} className="leading-relaxed font-medium">
                            {step}
                          </li>
                        ))}
                      </ol>
                    )}

                    <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300 list-disc pl-4">
                      {sub.tips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>

                    <p className="text-[10px] text-slate-400 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                      Nguồn: {sub.sources.join(" · ")}
                    </p>
                  </div>
                ))}
              </div>
            )}
        </div>
      )}
    </section>
  );
}
