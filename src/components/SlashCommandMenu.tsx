"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import {
  AlertTriangle,
  Bookmark,
  BookOpenCheck,
  CheckSquare,
  ChevronRightSquare,
  Code2,
  Columns2,
  Columns3,
  FileCode2,
  FileVideo,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Highlighter,
  Image as ImageIcon,
  Info,
  Lightbulb,
  List,
  ListOrdered,
  Minus,
  Palette,
  Pilcrow,
  Pill,
  Quote,
  ShieldAlert,
  Sigma,
  SquareFunction,
  Stethoscope,
  Table2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface SlashCommandHelpers {
  openImagePicker: () => void;
  openMathModal: (mode: "inline" | "block") => void;
}

export type SlashCommandCategory =
  | "Cơ bản"
  | "Y khoa & Công thức"
  | "Bố cục & Media"
  | "Màu chữ & Nền"
  | "Mẫu bài giảng";

export interface SlashCommandItem {
  id: string;
  title: string;
  description: string;
  category: SlashCommandCategory;
  keywords: string[];
  icon: React.ComponentType<{ className?: string }>;
  run: (editor: Editor, helpers: SlashCommandHelpers) => void;
}

const CATEGORY_ORDER: SlashCommandCategory[] = [
  "Cơ bản",
  "Y khoa & Công thức",
  "Bố cục & Media",
  "Màu chữ & Nền",
  "Mẫu bài giảng",
];

function stripDiacritics(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  // ── Cơ bản ──────────────────────────────────────────────────────────────
  {
    id: "paragraph",
    title: "Văn bản thường",
    description: "Đoạn văn bản chuẩn",
    category: "Cơ bản",
    keywords: ["text", "p", "paragraph", "van ban", "doan"],
    icon: Pilcrow,
    run: (editor) => {
      editor.chain().focus().setParagraph().run();
    },
  },
  {
    id: "h1",
    title: "Tiêu đề cấp 1 (H1)",
    description: "Tiêu đề lớn nhất — hiển thị trong Mục lục",
    category: "Cơ bản",
    keywords: ["h1", "heading 1", "tieu de lon", "muc lon", "cap 1"],
    icon: Heading1,
    run: (editor) => {
      editor.chain().focus().toggleHeading({ level: 1 }).run();
    },
  },
  {
    id: "h2",
    title: "Tiêu đề cấp 2 (H2)",
    description: "Đề mục cấp 2 cho từng phần",
    category: "Cơ bản",
    keywords: ["h2", "heading 2", "tieu de vua", "muc 2", "cap 2"],
    icon: Heading2,
    run: (editor) => {
      editor.chain().focus().toggleHeading({ level: 2 }).run();
    },
  },
  {
    id: "h3",
    title: "Tiêu đề cấp 3 (H3)",
    description: "Đề mục cấp 3 chi tiết",
    category: "Cơ bản",
    keywords: ["h3", "heading 3", "tieu de nho", "muc 3", "cap 3"],
    icon: Heading3,
    run: (editor) => {
      editor.chain().focus().toggleHeading({ level: 3 }).run();
    },
  },
  {
    id: "h4",
    title: "Tiêu đề cấp 4 (H4)",
    description: "Đề mục cấp 4 cho tiểu mục",
    category: "Cơ bản",
    keywords: ["h4", "heading 4", "tieu de nho nhat", "muc 4", "cap 4"],
    icon: Heading4,
    run: (editor) => {
      editor.chain().focus().toggleHeading({ level: 4 }).run();
    },
  },
  {
    id: "bullet_list",
    title: "Danh sách chấm",
    description: "Liệt kê các ý gạch đầu dòng",
    category: "Cơ bản",
    keywords: ["ul", "bullet", "list", "danh sach", "gach dau dong"],
    icon: List,
    run: (editor) => {
      editor.chain().focus().toggleBulletList().run();
    },
  },
  {
    id: "ordered_list",
    title: "Danh sách đánh số",
    description: "Liệt kê theo thứ tự 1, 2, 3...",
    category: "Cơ bản",
    keywords: ["ol", "ordered", "number", "danh sach so", "thu tu"],
    icon: ListOrdered,
    run: (editor) => {
      editor.chain().focus().toggleOrderedList().run();
    },
  },
  {
    id: "task_list",
    title: "Checklist / To-do",
    description: "Danh sách ô tick kiểm tra tiêu chuẩn",
    category: "Cơ bản",
    keywords: ["todo", "checklist", "task", "checkbox", "tick", "kiem tra"],
    icon: CheckSquare,
    run: (editor) => {
      (
        editor.chain().focus() as unknown as {
          toggleTaskList: () => { run: () => boolean };
        }
      )
        .toggleTaskList()
        .run();
    },
  },
  {
    id: "toggle_block",
    title: "Mục thu gọn (Toggle)",
    description: "Khối gập/mở giúp giấu ý phụ gọn gàng",
    category: "Cơ bản",
    keywords: ["toggle", "collapse", "thu gon", "gap mo"],
    icon: ChevronRightSquare,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "toggleBlock",
          attrs: { open: true },
          content: [
            {
              type: "toggleSummary",
              content: [{ type: "text", text: "Tiêu đề mục thu gọn..." }],
            },
            {
              type: "toggleContent",
              content: [{ type: "paragraph" }],
            },
          ],
        })
        .run();
    },
  },
  {
    id: "toggle_h2",
    title: "Tiêu đề H2 thu gọn (Toggle H2)",
    description: "Đề mục lớn H2 có thể gập/mở như Notion",
    category: "Cơ bản",
    keywords: ["toggle h2", "heading toggle", "tieu de thu gon", "h2"],
    icon: Heading2,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "toggleBlock",
          attrs: { open: true, headingLevel: 2 },
          content: [
            {
              type: "toggleSummary",
              content: [{ type: "text", text: "Tiêu đề H2 thu gọn..." }],
            },
            {
              type: "toggleContent",
              content: [{ type: "paragraph" }],
            },
          ],
        })
        .run();
    },
  },
  {
    id: "toggle_h3",
    title: "Tiêu đề H3 thu gọn (Toggle H3)",
    description: "Đề mục vừa H3 có thể gập/mở như Notion",
    category: "Cơ bản",
    keywords: ["toggle h3", "heading toggle", "tieu de thu gon", "h3"],
    icon: Heading3,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "toggleBlock",
          attrs: { open: true, headingLevel: 3 },
          content: [
            {
              type: "toggleSummary",
              content: [{ type: "text", text: "Tiêu đề H3 thu gọn..." }],
            },
            {
              type: "toggleContent",
              content: [{ type: "paragraph" }],
            },
          ],
        })
        .run();
    },
  },
  {
    id: "blockquote",
    title: "Trích dẫn",
    description: "Trích dẫn guideline hoặc câu nói thầy cô",
    category: "Cơ bản",
    keywords: ["quote", "blockquote", "trich dan"],
    icon: Quote,
    run: (editor) => {
      editor.chain().focus().toggleBlockquote().run();
    },
  },
  {
    id: "divider",
    title: "Đường kẻ ngang",
    description: "Ngăn cách các phần nội dung",
    category: "Cơ bản",
    keywords: ["hr", "divider", "line", "duong ke", "ngan cach"],
    icon: Minus,
    run: (editor) => {
      editor.chain().focus().setHorizontalRule().run();
    },
  },

  // ── Y khoa & Công thức ──────────────────────────────────────────────────
  {
    id: "callout_info",
    title: "Hộp Ghi chú (Info)",
    description: "Khung xanh dương cho định nghĩa / điểm chính",
    category: "Y khoa & Công thức",
    keywords: ["callout", "info", "ghi chu", "dinh nghia", "note"],
    icon: Info,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "callout",
          attrs: { type: "info" },
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Ghi chú trọng tâm: " }],
            },
          ],
        })
        .run();
    },
  },
  {
    id: "callout_warning",
    title: "Hộp Lưu ý (Warning)",
    description: "Khung vàng cảnh báo ngoại lệ / chống chỉ định",
    category: "Y khoa & Công thức",
    keywords: ["callout", "warning", "luu y", "canh bao", "chong chi dinh"],
    icon: AlertTriangle,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "callout",
          attrs: { type: "warning" },
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Lưu ý lâm sàng: " }],
            },
          ],
        })
        .run();
    },
  },
  {
    id: "callout_danger",
    title: "Hộp Bẫy đề thi (Danger)",
    description: "Khung đỏ đánh dấu câu bẫy hay ra thi BSNT",
    category: "Y khoa & Công thức",
    keywords: ["callout", "danger", "bay de", "sai lam", "thi"],
    icon: ShieldAlert,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "callout",
          attrs: { type: "danger" },
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Bẫy đề thi hay gặp: " }],
            },
          ],
        })
        .run();
    },
  },
  {
    id: "callout_tip",
    title: "Hộp Mẹo nhớ (Tip)",
    description: "Khung xanh lá cho mnemonic / mẹo học nhanh",
    category: "Y khoa & Công thức",
    keywords: ["callout", "tip", "meo nho", "mnemonic", "bi quyet"],
    icon: Lightbulb,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "callout",
          attrs: { type: "tip" },
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Mẹo nhớ nhanh: " }],
            },
          ],
        })
        .run();
    },
  },
  {
    id: "math_inline",
    title: "Công thức LaTeX trong dòng",
    description: "Chèn công thức toán / XSTK inline ($...$)",
    category: "Y khoa & Công thức",
    keywords: ["math", "latex", "inline", "cong thuc", "toan", "xstk"],
    icon: Sigma,
    run: (_editor, helpers) => {
      helpers.openMathModal("inline");
    },
  },
  {
    id: "math_block",
    title: "Công thức LaTeX khối riêng",
    description: "Chèn công thức căn giữa nổi bật ($$...$$)",
    category: "Y khoa & Công thức",
    keywords: ["math", "latex", "block", "cong thuc khoi", "toan", "phan so"],
    icon: SquareFunction,
    run: (_editor, helpers) => {
      helpers.openMathModal("block");
    },
  },
  {
    id: "code_block",
    title: "Khối mã / Phác đồ",
    description: "Khối chữ monospace cho lưu đồ / công thức tính",
    category: "Y khoa & Công thức",
    keywords: ["code", "pre", "phac do", "luu do", "monospace"],
    icon: Code2,
    run: (editor) => {
      editor.chain().focus().toggleCodeBlock().run();
    },
  },

  // ── Bố cục & Media ──────────────────────────────────────────────────────
  {
    id: "table_3x3",
    title: "Bảng 3×3",
    description: "Bảng so sánh có hàng tiêu đề",
    category: "Bố cục & Media",
    keywords: ["table", "bang", "so sanh", "3x3"],
    icon: Table2,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run();
    },
  },
  {
    id: "columns_2",
    title: "Chia 2 cột",
    description: "Bố cục 2 cột song song (so sánh A vs B)",
    category: "Bố cục & Media",
    keywords: ["columns", "2 col", "chia 2 cot", "song song"],
    icon: Columns2,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "columnGroup",
          attrs: { columns: 2 },
          content: [
            { type: "columnItem", content: [{ type: "paragraph" }] },
            { type: "columnItem", content: [{ type: "paragraph" }] },
          ],
        })
        .run();
    },
  },
  {
    id: "columns_3",
    title: "Chia 3 cột",
    description: "Bố cục 3 cột gọn (Độ I / II / III)",
    category: "Bố cục & Media",
    keywords: ["columns", "3 col", "chia 3 cot", "phan do"],
    icon: Columns3,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "columnGroup",
          attrs: { columns: 3 },
          content: [
            { type: "columnItem", content: [{ type: "paragraph" }] },
            { type: "columnItem", content: [{ type: "paragraph" }] },
            { type: "columnItem", content: [{ type: "paragraph" }] },
          ],
        })
        .run();
    },
  },
  {
    id: "image",
    title: "Chèn hình ảnh",
    description: "Tải ảnh lên hoặc dán link ảnh X-quang / CT / sơ đồ",
    category: "Bố cục & Media",
    keywords: ["image", "img", "anh", "hinh", "xquang", "ct", "so do"],
    icon: ImageIcon,
    run: (_editor, helpers) => {
      helpers.openImagePicker();
    },
  },
  {
    id: "bookmark",
    title: "Web Bookmark",
    description: "Gắn thẻ link bài báo PubMed / Guideline / tài liệu",
    category: "Bố cục & Media",
    keywords: ["bookmark", "link", "web", "pubmed", "url", "the link"],
    icon: Bookmark,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "embedBlock",
          attrs: { kind: "bookmark", url: "", title: "", description: "" },
        })
        .run();
    },
  },
  {
    id: "embed_media",
    title: "Nhúng PDF / Drive / YouTube",
    description: "Xem trực tiếp slide PDF, Google Drive hoặc video bài giảng",
    category: "Bố cục & Media",
    keywords: ["embed", "pdf", "drive", "youtube", "video", "slide", "nhung"],
    icon: FileVideo,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "embedBlock",
          attrs: { kind: "drive", url: "", title: "", description: "" },
        })
        .run();
    },
  },
  {
    id: "html_diagram",
    title: "Sơ đồ HTML (Sửa trực tiếp)",
    description: "Tải lên sơ đồ .html và chỉnh sửa trực quan không cần code",
    category: "Bố cục & Media",
    keywords: ["so do", "diagram", "html", "flowchart", "mindmap", "svg", "luu do"],
    icon: FileCode2,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "htmlDiagram",
          attrs: { title: "Sơ đồ HTML", height: 540, encodedHtml: "" },
        })
        .run();
    },
  },

  // ── Màu chữ & Nền ───────────────────────────────────────────────────────
  {
    id: "color_red",
    title: "Chữ màu Đỏ lâm sàng",
    description: "Đổi màu chữ dòng/đoạn hiện tại sang đỏ",
    category: "Màu chữ & Nền",
    keywords: ["do", "red", "mau do", "color"],
    icon: Palette,
    run: (editor) => {
      editor.chain().focus().setColor("#DC2626").run();
    },
  },
  {
    id: "color_blue",
    title: "Chữ màu Xanh dương",
    description: "Đổi màu chữ dòng/đoạn hiện tại sang xanh dương",
    category: "Màu chữ & Nền",
    keywords: ["xanh", "blue", "mau xanh", "color"],
    icon: Palette,
    run: (editor) => {
      editor.chain().focus().setColor("#2563EB").run();
    },
  },
  {
    id: "color_green",
    title: "Chữ màu Xanh lá",
    description: "Đổi màu chữ dòng/đoạn hiện tại sang xanh lá",
    category: "Màu chữ & Nền",
    keywords: ["xanh la", "green", "color"],
    icon: Palette,
    run: (editor) => {
      editor.chain().focus().setColor("#16A34A").run();
    },
  },
  {
    id: "color_purple",
    title: "Chữ màu Tím",
    description: "Đổi màu chữ dòng/đoạn hiện tại sang tím",
    category: "Màu chữ & Nền",
    keywords: ["tim", "purple", "mau tim", "color"],
    icon: Palette,
    run: (editor) => {
      editor.chain().focus().setColor("#7C3AED").run();
    },
  },
  {
    id: "bg_yellow",
    title: "Tô nền Vàng (Highlight)",
    description: "Tô nền vàng cho chữ hoặc dòng đang chọn",
    category: "Màu chữ & Nền",
    keywords: ["nen vang", "vang", "yellow", "highlight", "to sang"],
    icon: Highlighter,
    run: (editor) => {
      editor.chain().focus().toggleHighlight({ color: "#FEF08A" }).run();
    },
  },
  {
    id: "bg_blue",
    title: "Tô nền Xanh dương (Highlight)",
    description: "Tô nền xanh dương cho chữ hoặc dòng đang chọn",
    category: "Màu chữ & Nền",
    keywords: ["nen xanh", "highlight blue", "to sang"],
    icon: Highlighter,
    run: (editor) => {
      editor.chain().focus().toggleHighlight({ color: "#BFDBFE" }).run();
    },
  },
  {
    id: "bg_pink",
    title: "Tô nền Hồng (Highlight)",
    description: "Tô nền hồng cho chữ hoặc dòng đang chọn",
    category: "Màu chữ & Nền",
    keywords: ["nen hong", "hong", "pink", "highlight"],
    icon: Highlighter,
    run: (editor) => {
      editor.chain().focus().toggleHighlight({ color: "#FBCFE8" }).run();
    },
  },
  {
    id: "color_reset",
    title: "Xóa màu chữ & nền",
    description: "Khôi phục màu chữ mặc định và bỏ tô sáng",
    category: "Màu chữ & Nền",
    keywords: ["bo mau", "xoa mau", "reset color", "mac dinh"],
    icon: Palette,
    run: (editor) => {
      editor.chain().focus().unsetColor().unsetHighlight().run();
    },
  },

  // ── Mẫu bài giảng ───────────────────────────────────────────────────────
  {
    id: "tpl_diagnostic_criteria",
    title: "Tiêu chuẩn chẩn đoán",
    description: "Mẫu H3 + Bảng 3 cột tiêu chuẩn + Hộp bẫy chẩn đoán",
    category: "Mẫu bài giảng",
    keywords: [
      "template",
      "mau",
      "tieu chuan",
      "chan doan",
      "tokyo",
      "alvarado",
    ],
    icon: BookOpenCheck,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent([
          {
            type: "heading",
            attrs: { level: 3 },
            content: [{ type: "text", text: "Tiêu chuẩn chẩn đoán" }],
          },
          {
            type: "table",
            content: [
              {
                type: "tableRow",
                content: [
                  {
                    type: "tableHeader",
                    content: [
                      {
                        type: "paragraph",
                        content: [{ type: "text", text: "Nhóm tiêu chuẩn" }],
                      },
                    ],
                  },
                  {
                    type: "tableHeader",
                    content: [
                      {
                        type: "paragraph",
                        content: [{ type: "text", text: "Biểu hiện / Giá trị" }],
                      },
                    ],
                  },
                  {
                    type: "tableHeader",
                    content: [
                      {
                        type: "paragraph",
                        content: [{ type: "text", text: "Ghi chú" }],
                      },
                    ],
                  },
                ],
              },
              {
                type: "tableRow",
                content: [
                  {
                    type: "tableCell",
                    content: [
                      {
                        type: "paragraph",
                        content: [{ type: "text", text: "Tiêu chuẩn A" }],
                      },
                    ],
                  },
                  {
                    type: "tableCell",
                    content: [{ type: "paragraph" }],
                  },
                  {
                    type: "tableCell",
                    content: [{ type: "paragraph" }],
                  },
                ],
              },
              {
                type: "tableRow",
                content: [
                  {
                    type: "tableCell",
                    content: [
                      {
                        type: "paragraph",
                        content: [{ type: "text", text: "Tiêu chuẩn B" }],
                      },
                    ],
                  },
                  {
                    type: "tableCell",
                    content: [{ type: "paragraph" }],
                  },
                  {
                    type: "tableCell",
                    content: [{ type: "paragraph" }],
                  },
                ],
              },
            ],
          },
          {
            type: "callout",
            attrs: { type: "warning" },
            content: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: "Bẫy chẩn đoán cần tránh: Phân biệt chẩn đoán xác định vs nghi ngờ.",
                  },
                ],
              },
            ],
          },
        ])
        .run();
    },
  },
  {
    id: "tpl_drug_comparison",
    title: "Bảng so sánh thuốc / Phác đồ",
    description: "Bảng 4 cột: Nhóm thuốc, Liều dùng, Chỉ định, CCĐ & TDP",
    category: "Mẫu bài giảng",
    keywords: [
      "template",
      "mau",
      "thuoc",
      "phac do",
      "so sanh",
      "khang sinh",
    ],
    icon: Pill,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                {
                  type: "tableHeader",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Nhóm thuốc" }],
                    },
                  ],
                },
                {
                  type: "tableHeader",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Liều & Cách dùng" }],
                    },
                  ],
                },
                {
                  type: "tableHeader",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Chỉ định ưu tiên" }],
                    },
                  ],
                },
                {
                  type: "tableHeader",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Chống chỉ định & TDP" }],
                    },
                  ],
                },
              ],
            },
            {
              type: "tableRow",
              content: [
                { type: "tableCell", content: [{ type: "paragraph" }] },
                { type: "tableCell", content: [{ type: "paragraph" }] },
                { type: "tableCell", content: [{ type: "paragraph" }] },
                { type: "tableCell", content: [{ type: "paragraph" }] },
              ],
            },
          ],
        })
        .run();
    },
  },
  {
    id: "tpl_case_study",
    title: "Khung Ca lâm sàng (Case Study)",
    description: "Hộp Bệnh sử + Checklist Khám/CLS + Toggle Biện luận & Xử trí",
    category: "Mẫu bài giảng",
    keywords: ["template", "mau", "ca lam sang", "case", "benh an", "tinh huong"],
    icon: Stethoscope,
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent([
          {
            type: "callout",
            attrs: { type: "info" },
            content: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: "Bệnh sử: Bệnh nhân (tuổi, giới) nhập viện vì...",
                  },
                ],
              },
            ],
          },
          {
            type: "taskList",
            content: [
              {
                type: "taskItem",
                attrs: { checked: false },
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "Khám lâm sàng & Sinh hiệu" }],
                  },
                ],
              },
              {
                type: "taskItem",
                attrs: { checked: false },
                content: [
                  {
                    type: "paragraph",
                    content: [
                      { type: "text", text: "Cận lâm sàng cần đề nghị ngay" },
                    ],
                  },
                ],
              },
            ],
          },
          {
            type: "toggleBlock",
            attrs: { open: true },
            content: [
              {
                type: "toggleSummary",
                content: [{ type: "text", text: "Biện luận & Thái độ xử trí" }],
              },
              {
                type: "toggleContent",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "Chẩn đoán sơ bộ & hướng xử trí..." }],
                  },
                ],
              },
            ],
          },
        ])
        .run();
    },
  },
];

export function filterSlashCommands(query: string): SlashCommandItem[] {
  const q = stripDiacritics(query.trim());
  if (!q) return SLASH_COMMANDS;
  return SLASH_COMMANDS.filter((item) => {
    const haystack = stripDiacritics(
      `${item.title} ${item.description} ${item.category} ${item.keywords.join(" ")}`
    );
    return haystack.includes(q);
  });
}

export interface SlashCommandMenuProps {
  open: boolean;
  items: SlashCommandItem[];
  position: { top: number; left: number; caretTop?: number };
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  onSelect: (item: SlashCommandItem) => void;
  onClose: () => void;
}

export function SlashCommandMenu({
  open,
  items,
  position,
  selectedIndex,
  onSelectIndex,
  onSelect,
  onClose,
}: SlashCommandMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Group items by category preserving CATEGORY_ORDER
  const grouped = useMemo(() => {
    const groups: Array<{
      category: SlashCommandCategory;
      entries: Array<{ item: SlashCommandItem; flatIndex: number }>;
    }> = [];

    let runningIdx = 0;
    for (const cat of CATEGORY_ORDER) {
      const catItems = items.filter((i) => i.category === cat);
      if (catItems.length === 0) continue;
      groups.push({
        category: cat,
        entries: catItems.map((item) => ({
          item,
          flatIndex: runningIdx++,
        })),
      });
    }
    return groups;
  }, [items]);

  // Auto-scroll selected item into view
  useEffect(() => {
    if (!open || items.length === 0) return;
    const clampedIdx = Math.max(0, Math.min(selectedIndex, items.length - 1));
    const flatItem = grouped
      .flatMap((g) => g.entries)
      .find((e) => e.flatIndex === clampedIdx)?.item;
    if (flatItem) {
      itemRefs.current[flatItem.id]?.scrollIntoView({ block: "nearest" });
    }
  }, [open, selectedIndex, items.length, grouped]);

  // Close on click outside
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    return () => window.removeEventListener("mousedown", handlePointerDown);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  // Clamp position inside window bounds with smart upward flip when near bottom
  const menuWidth = 310;
  const menuMaxHeight = 360;
  const winW = typeof window !== "undefined" ? window.innerWidth : 1200;
  const winH = typeof window !== "undefined" ? window.innerHeight : 800;
  const clampedLeft = Math.max(12, Math.min(position.left, winW - menuWidth - 12));
  const shouldFlipUp =
    position.top + menuMaxHeight > winH - 16 &&
    position.caretTop !== undefined &&
    position.caretTop - menuMaxHeight - 8 >= 12;
  const clampedTop = shouldFlipUp
    ? (position.caretTop as number) - menuMaxHeight - 8
    : Math.max(12, Math.min(position.top, winH - menuMaxHeight - 16));

  return createPortal(
    <div
      ref={menuRef}
      style={{
        top: `${clampedTop}px`,
        left: `${clampedLeft}px`,
        width: `${menuWidth}px`,
      }}
      className="fixed z-[120] flex max-h-[360px] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/95"
    >
      <div className="flex-1 overflow-y-auto p-1.5 space-y-2">
        {grouped.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-slate-400">
            Không tìm thấy lệnh phù hợp.
          </div>
        ) : (
          grouped.map((group) => (
            <div key={group.category} className="space-y-0.5">
              <p className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {group.category}
              </p>
              {group.entries.map(({ item, flatIndex }) => {
                const Icon = item.icon;
                const isSelected = flatIndex === selectedIndex;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      itemRefs.current[item.id] = el;
                    }}
                    type="button"
                    onMouseEnter={() => onSelectIndex(flatIndex)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelect(item);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition",
                      isSelected
                        ? "bg-surgical-50 text-surgical-900 dark:bg-surgical-950/70 dark:text-surgical-100"
                        : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
                        isSelected
                          ? "border-surgical-200 bg-white text-surgical-700 dark:border-surgical-700 dark:bg-slate-900 dark:text-surgical-300"
                          : "border-slate-200/80 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold leading-tight">
                        {item.title}
                      </p>
                      <p className="truncate text-[10px] text-slate-400">
                        {item.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Footer hint */}
      <div className="border-t border-slate-100 bg-slate-50/80 px-3 py-1.5 text-[10px] font-medium text-slate-400 dark:border-slate-800 dark:bg-slate-950/50 flex items-center justify-between">
        <span>↑↓ chọn · Enter chèn · Esc đóng</span>
        <span>{items.length} lệnh</span>
      </div>
    </div>,
    document.body
  );
}
