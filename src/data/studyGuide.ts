export interface OfficialLink {
  label: string;
  url: string;
  note: string;
}

export interface ExamRequirement {
  title: string;
  detail: string;
}

export interface ExamSubjectSlot {
  slot: string;
  subject: string;
  format: string;
  note: string;
}

export interface ExamOverview {
  title: string;
  author: string;
  scoreBreakdown: string;
  requirements: ExamRequirement[];
  officialLinks: OfficialLink[];
  structureSummary: string;
  subjects: ExamSubjectSlot[];
}

export interface CorePrinciple {
  id: string;
  order: number;
  title: string;
  quote?: string;
  summary: string;
  actionItems: string[];
}

export interface NgoạiTopicBreakdown {
  topicId: string;
  title: string;
  lecturerOrHospital: string;
  priority: "high" | "medium" | "low";
  keyFocus: string[];
  sources: string[];
  pitfall?: string;
}

export interface CoSoSubStrategy {
  id: string;
  name: string;
  steps?: string[];
  tips: string[];
  sources: string[];
}

export interface SubjectStrategy {
  id: string;
  subjectId: string;
  title: string;
  examFormat: string;
  targetScore: string;
  coreStrategy: string[];
  pitfalls: string[];
  materials: string[];
  ngoaiTopics?: NgoạiTopicBreakdown[];
  coSoSubStrategies?: CoSoSubStrategy[];
}

export const EXAM_OVERVIEW: ExamOverview = {
  title: "Review Khối Ngoại Kỳ Thi BSNT ĐHYK Phạm Ngọc Thạch 2024",
  author: "Trần Đình Nam · Y2018D · Thủ khoa Khối Ngoại 2024",
  scoreBreakdown: "Tổng 34.0đ — Ngoại: 9.0 | Sản: 8.5 | Hóa Sinh: 8.5 | Toán XSTK: 8.0",
  requirements: [
    {
      title: "Điểm trung bình tích lũy 6 năm >= 7.00 (loại Khá)",
      detail: "Không thi lại môn nào trong kỳ thi tốt nghiệp.",
    },
    {
      title: "Khóa luận tốt nghiệp (KLTN) / OSCE",
      detail:
        "Từ khóa Y20 trở đi yêu cầu điểm KLTN >= 7/10 (so với thi OSCE ở các khóa trước).",
    },
    {
      title: "Tuyển thẳng >= 9.00",
      detail: "Đạt mức >= 9.00 đủ điều kiện xét tuyển thẳng theo quy chế PNT.",
    },
  ],
  officialLinks: [
    {
      label: "Cổng Tuyển sinh Sau Đại học PNT",
      url: "https://psdh.pnt.edu.vn/vi/tuyen-sinh-sau-dai-hoc",
      note: "Theo dõi thông báo mới nhất về đề cương, lịch thi và hồ sơ.",
    },
    {
      label: "Thông báo Tuyển sinh Sau Đại học năm 2024",
      url: "https://psdh.pnt.edu.vn/vi/tuyen-sinh-sau-dai-hoc/thong-bao-tuyen-sinh-sau-dai-hoc-nam-2024",
      note: "Quy định điều kiện dự thi, miễn thi Ngoại ngữ và chỉ tiêu.",
    },
    {
      label: "Báo cáo thực hiện Tuyển sinh 2023 & 2024",
      url: "https://psdh.pnt.edu.vn/vi/tuyen-sinh-sau-dai-hoc/bao-cao-thuc-hien-tuyen-sinh-nam-2023-va-nam-2024",
      note: "Số liệu thí sinh dự thi, tỷ lệ chọi và điểm chuẩn tham khảo.",
    },
  ],
  structureSummary:
    "Thi chính thức 4 môn trong 3 ngày: Toán XSTK, Môn Tổng Hợp Cơ Sở (4 môn), Ngoại Tổng Quát, Sản Phụ Khoa. (Ngoại ngữ được miễn thi khi nộp chứng chỉ VSTEP / TOEIC / IELTS).",
  subjects: [
    {
      slot: "Môn 1",
      subject: "Toán XSTK",
      format: "Tự luận 120 phút (7đ Thống kê + 3đ Xác suất)",
      note: "Môn duy nhất thi tự luận — dễ kéo điểm cao (mục tiêu 9–10đ).",
    },
    {
      slot: "Môn 2 (Đề tổng hợp)",
      subject: "Môn Tổng Hợp Cơ Sở (4 môn)",
      format: "Trắc nghiệm — 1 đề tổng hợp gồm Hóa Sinh - SHPT, Sinh Lý, Giải Phẫu, Di Truyền",
      note: "Thi kết hợp cả 4 môn trong cùng 1 đề, bắt buộc học đều cả 4 phân môn.",
    },
    {
      slot: "Môn 3 (Chuyên ngành 1)",
      subject: "Ngoại Tổng Quát",
      format: "Trắc nghiệm lâm sàng (~19 trang)",
      note: "Xoáy sâu thái độ xử trí và phác đồ điều trị theo từng bệnh viện.",
    },
    {
      slot: "Môn 4 (Chuyên ngành 2)",
      subject: "Sản Phụ Khoa",
      format: "Trắc nghiệm (100 câu ngắn)",
      note: "Hỏi rộng toàn đề cương, bám sát sách PNT 2024 mới + Phác đồ Hùng Vương.",
    },
  ],
};

export const CORE_PRINCIPLES: CorePrinciple[] = [
  {
    id: "prin_energy",
    order: 1,
    title: "Tâm lý & Năng lượng",
    quote: "Phải năng lượng lên mới học tập hiệu quả được — vừa chạy vừa hít thở.",
    summary:
      "Giữ tinh thần chủ động, tích cực suốt giai đoạn ôn thi dài hơi; tránh tự tạo áp lực tiêu cực khiến kiệt sức trước ngày thi.",
    actionItems: [
      "Duy trì nhịp sinh hoạt điều độ, vận động nhẹ để giữ năng lượng học mỗi ngày.",
      "Chia mục tiêu theo tuần/chặng thay vì ôm đồm cùng lúc quá nhiều đầu sách.",
    ],
  },
  {
    id: "prin_group",
    order: 2,
    title: "Học nhóm thực chiến",
    summary:
      "Đi cùng một nhóm chung thuyền — chia sẻ minh bạch, tuyệt đối không giấu tài liệu hay chia bè kết phái.",
    actionItems: [
      "Mỗi thành viên tự học lý thuyết và tự đánh đề trước ở nhà.",
      "Buổi họp cuối tuần chỉ tập trung đọc nhanh đáp án và tranh luận sâu các câu khó/bẫy lâm sàng.",
    ],
  },
  {
    id: "prin_y6_ego",
    order: 3,
    title: "Gạt bỏ cái tôi năm 6",
    summary:
      "Chấp nhận học các môn trong năm (không nằm trong khối thi) ở mức vừa đủ qua môn để dồn tối đa thời gian cho Nội trú.",
    actionItems: [
      "Các đợt thi Nội / Nhi trong năm chỉ dành khoảng 5–7 ngày ôn trọng tâm để qua môn.",
      "Ưu tiên tuyệt đối thời gian trống cho Ngoại, Sản, Toán XSTK và 4 môn Cơ sở.",
    ],
  },
  {
    id: "prin_rhythm",
    order: 4,
    title: "Đánh đề liên tục & Nhịp 4 môn / 3 ngày",
    summary:
      "Kết hợp học lý thuyết với làm đề ngay lập tức và làm quen cường độ thi thật 4 môn trong 3 ngày.",
    actionItems: [
      "Học đến đâu đánh đề ngay đến đó để phát hiện lỗ hổng kiến thức.",
      "Đánh đề trước khi đi lâm sàng để có câu hỏi cụ thể mang lên giảng đường/bệnh phòng hỏi trực tiếp thầy cô.",
      "Vài tháng cuối chia ca học 2–3 môn/ngày để não quen chuyển trạng thái nhanh như lịch thi 4 môn/3 ngày.",
    ],
  },
];

export const SUBJECT_STRATEGIES: SubjectStrategy[] = [
  {
    id: "strat_ngoai",
    subjectId: "sub_ngoai",
    title: "Ngoại Tổng Quát",
    examFormat: "Trắc nghiệm tình huống lâm sàng dài (~19 trang)",
    targetScore: "9.0+ điểm",
    coreStrategy: [
      "Đề dài ~19 trang, xoáy rất sâu vào thái độ xử trí và điều trị theo quan điểm từng bệnh viện.",
      "Nghe lại clip bài giảng các khóa Y2017–Y2018AB/CD nhiều lần, vừa nghe vừa note trực tiếp lên slide hoặc iPad.",
      "Chủ động đi giảng đường/lâm sàng hỏi riêng các thầy ra đề: Thầy Cương (BV Bình Dân), Thầy Khoa (BV 115), Thầy Nhân.",
      "Tháng cuối chuyển sang học theo Keyword và bảng thái độ xử trí cho từng bệnh cảnh.",
    ],
    pitfalls: [
      "Bỏ đề cũ của thầy Lê Hùng (không còn phù hợp cấu trúc đề mới).",
      "Học thuộc lòng slide một cách máy móc mà không nắm được chỉ định mổ/dẫn lưu/bảo tồn theo từng độ nặng.",
    ],
    materials: [
      "Clip giảng Ngoại Y2017–Y2018AB/CD",
      "Sách Bệnh học Ngoại Tiêu hóa 2021 YDS & Sách Ngoại Gan Mật Tụy 2023 YDS",
      "Sách Điều trị Ngoại PNT 2023 & Bệnh học Ngoại Tiêu hóa PNT 2025",
      "File Word Thầy Minh (CT Ngực), Thầy Hưng + Lange Q&A (CT Bụng), Thầy Ngọc + Phác đồ Bình Dân (K ĐTT)",
    ],
    ngoaiTopics: [
      {
        topicId: "top_ntdm",
        title: "1. Nhiễm trùng đường mật cấp (NTĐM)",
        lecturerOrHospital: "Thầy Cương · BV Bình Dân",
        priority: "high",
        keyFocus: [
          "Slide giữ sơ đồ Tokyo 2013 nhưng đề 2024 hỏi sâu điều trị lâm sàng theo TG18.",
          "Phân biệt rạch ròi Độ I, II, III và thời điểm giải áp đường mật (ERCP / PTBD).",
        ],
        sources: ["Sách Ngoại Gan Mật Tụy 2023 YDS", "Sách Ngoại Tiêu hóa 2021 YDS"],
        pitfall: "Không chọn mổ mở thám sát OMC ngay khi BN đang sốc nhiễm trùng (Độ III).",
      },
      {
        topicId: "top_vtm",
        title: "2. Viêm túi mật cấp (VTM)",
        lecturerOrHospital: "Thầy Cương · BV Bình Dân",
        priority: "high",
        keyFocus: [
          "Thuộc tiêu chuẩn chẩn đoán A + B + C và phân độ I–II–III theo Tokyo Guidelines 2018.",
          "Nắm thời điểm cắt túi mật nội soi sớm vs dẫn lưu túi mật qua da (PTGBD).",
        ],
        sources: ["Sách Ngoại Gan Mật Tụy 2023 YDS", "Sách Ngoại Tiêu hóa 2021 YDS"],
      },
      {
        topicId: "top_ctnguc",
        title: "3. Chấn thương ngực",
        lecturerOrHospital: "Thầy Minh · Bộ môn Ngoại PNT",
        priority: "high",
        keyFocus: [
          "Học kỹ file Word thầy Minh (cả Bệnh học + Điều trị) kết hợp Sách PNT mới.",
          "6 tổn thương đe dọa tính mạng tức thì & chỉ định mở ngực cấp cứu.",
        ],
        sources: ["File Word Thầy Minh (TN cuối file)", "NGOẠI LỒNG NGỰC YDS.pdf"],
        pitfall: "Series câu trắc nghiệm cuối file thầy Minh nhiều năm không đổi (đề 2024 vẫn dính 2 câu) — phải làm thuộc.",
      },
      {
        topicId: "top_ctbung",
        title: "4. Chấn thương bụng",
        lecturerOrHospital: "Thầy Hưng · File Word",
        priority: "high",
        keyFocus: [
          "Đánh giá huyết động (ổn định vs không ổn định) để chọn FAST/CT vs mở bụng thám sát.",
          "Xử trí bảo tồn chấn thương tạng đặc (gan, lách, thận) theo phân độ AAST.",
        ],
        sources: ["File Word Thầy Hưng", "Lange Q&A (chương Trauma)", "Cấp Cứu Ngoại Tiêu Hóa 2018"],
      },
      {
        topicId: "top_ccbnk",
        title: "5. Cấp cứu bụng ngoại khoa / VPM",
        lecturerOrHospital: "Thầy Hòa · Thầy Nhân",
        priority: "high",
        keyFocus: [
          "Tiếp cận đau bụng cấp, thủng tạng rỗng, tắc ruột cơ học vs liệt ruột, viêm phúc mạc.",
          "Đi giảng đường hỏi trực tiếp Thầy Nhân để chốt các điểm xử trí gây tranh cãi.",
        ],
        sources: ["3. Cấp Cứu Ngoại Tiêu Hoá - 2018.pdf", "Cấp cứu Ngoại khoa Tiêu hóa YHN"],
      },
      {
        topicId: "top_vrt",
        title: "6. Viêm ruột thừa cấp & Khối hố chậu phải",
        lecturerOrHospital: "Thầy Khoa · BV 115",
        priority: "high",
        keyFocus: [
          "Phân biệt CĐSB, CĐPB và xử trí giữa Áp-xe ruột thừa, Đám quánh ruột thừa và U manh tràng ở người lớn tuổi.",
          "Kiểm tra kỹ tuổi BN + thời gian khởi phát + dấu hiệu nhiễm độc toàn thân.",
        ],
        sources: ["BỆNH HỌC NGOẠI TIÊU HOÁ 2021 YDS.pdf", "PNT - ĐIỀU TRỊ 2023"],
        pitfall: "Slide thầy Khoa khó áp dụng trực tiếp vào đề và bài giảng các năm khác nhau — phải kết hợp sách YDS & hỏi thầy.",
      },
      {
        topicId: "top_axgan",
        title: "7. Áp-xe gan (Amip & Vi trùng)",
        lecturerOrHospital: "Slide + Sách PNT mới",
        priority: "medium",
        keyFocus: [
          "Phân biệt áp-xe gan amip vs vi trùng qua lâm sàng, dịch mủ, huyết thanh học.",
          "Chỉ định điều trị nội khoa đơn thuần vs chọc hút/dẫn lưu ổ áp-xe dưới siêu âm.",
        ],
        sources: ["Sach ngoai gan mat tuy 2023.pdf", "BỆNH HỌC NGOẠI KHOA TIÊU HOÁ 2025"],
      },
      {
        topicId: "top_kdtt",
        title: "8. K Đại trực tràng, K Hậu môn & Polyp",
        lecturerOrHospital: "Thầy Ngọc · Phác đồ BV Bình Dân",
        priority: "high",
        keyFocus: [
          "Phân giai đoạn TNM, chỉ định tân hỗ trợ (hóa xạ trị trước mổ với K trực tràng trung/thấp).",
          "Xử trí biến chứng tắc ruột / thủng ruột do u đại tràng phải vs trái.",
        ],
        sources: ["File Word Thầy Ngọc", "Phác đồ BV Bình Dân", "Giáo trình Ung thư YDS.pdf"],
      },
      {
        topicId: "top_tri",
        title: "9. Bệnh Trĩ (Trĩ triệu chứng vs Bệnh trĩ)",
        lecturerOrHospital: "Thầy Khôi / Thầy Lê Hùng",
        priority: "low",
        keyFocus: [
          "Phân biệt rõ Trĩ triệu chứng (tăng áp cửa, K trực tràng, thai kỳ...) với Bệnh trĩ nguyên phát.",
          "Phân độ trĩ nội I–IV và chỉ định phẫu thuật.",
        ],
        sources: ["SlideShare Bệnh Trĩ (Thầy Lê Hùng)", "BỆNH HỌC NGOẠI KHOA TIÊU HOÁ 2025"],
        pitfall: "Không học đề cũ thầy Lê Hùng; chỉ đọc phần phân biệt Trĩ triệu chứng vs Bệnh trĩ.",
      },
    ],
  },
  {
    id: "strat_san",
    subjectId: "sub_san",
    title: "Sản Phụ Khoa",
    examFormat: "100 câu trắc nghiệm ngắn, hỏi rất rộng toàn đề cương",
    targetScore: "8.5+ điểm",
    coreStrategy: [
      "Trọng tâm tuyệt đối là Sách Bệnh học & Điều trị Sản Phụ Khoa PNT 2024 bản mới + Phác đồ BV Hùng Vương 2024 + Hướng dẫn BYT.",
      "Đề hỏi ngắn nhưng phủ rộng cả đề cương, không bỏ bài nhỏ.",
      "Lưu ý sự khác biệt người ra đề: trong năm do cô Bích Hà (Y4) và chị Thơ / anh Hưng (Y6) ra đề, còn đề Nội trú do thầy Nguyễn Xuân Vũ phụ trách.",
    ],
    pitfalls: [
      "KHÔNG dựa vào sách trắc nghiệm 3000 câu vì không còn sát đề thi Nội trú PNT.",
      "Không lấy đáp án các đợt thi trong năm áp cứng sang đề Nội trú nếu chưa đối chiếu Phác đồ Hùng Vương 2024.",
    ],
    materials: [
      "Sách Sản Phụ Khoa PNT 2024 mới",
      "Phác đồ BV Hùng Vương 2024",
      "Hướng dẫn Quốc gia / BYT về Chăm sóc sức khỏe sinh sản",
      "SẢN YDS.pdf & Sản.pdf (tham khảo bổ sung)",
    ],
  },
  {
    id: "strat_toan",
    subjectId: "sub_toan",
    title: "Toán XSTK",
    examFormat: "Tự luận 120 phút (7đ Thống kê + 3đ Xác suất)",
    targetScore: "9.0 – 10.0 điểm",
    coreStrategy: [
      "Nghe bộ clip giảng Toán XSTK 2021 ở tốc độ x2 trước khi thi khoảng 3–4 tháng.",
      "Làm toàn bộ bài tập trong Drive anh Toàn và làm hết bài tập + ví dụ trong cuốn Xác suất.",
      "Học kỹ từng chữ trên slide và sách Xác suất, kể cả phần giải thích ý nghĩa kỳ vọng và mẫu câu kết luận Khoảng tin cậy (KTC) của OR / RR.",
      "1 tháng cuối: mỗi ngày giải đúng 1 đề hoàn chỉnh có bấm giờ 120 phút, sau đó chấm chéo trong nhóm để bắt lỗi trình bày.",
      "Buổi ôn cuối trước thi auto theo hướng dẫn của cô Vân Phương nếu có điểm khác với thầy Hiền.",
    ],
    pitfalls: [
      "KHÔNG tự đọc sách Thống kê từ đầu mà bỏ qua clip vì sách có sai sót một số công thức.",
      "Mất điểm oan phần tự luận do ghi thiếu giả thuyết H0/H1 hoặc kết luận sai văn phong KTC OR (không chứa 1 vs chứa 1).",
    ],
    materials: [
      "Bộ clip giảng Toán XSTK 2021 (x2 speed)",
      "Drive bài tập anh Toàn",
      "Cuốn Xác suất & Slide cô Vân Phương",
      "Bộ đề thi tự luận các năm gần nhất",
    ],
  },
  {
    id: "strat_coso",
    subjectId: "sub_tonghop",
    title: "Môn Tổng Hợp Cơ Sở (4 môn)",
    examFormat:
      "Trắc nghiệm — 1 đề tổng hợp kết hợp cả 4 môn (Hóa Sinh - SHPT, Sinh Lý, Giải Phẫu, Di Truyền)",
    targetScore: "8.5+ điểm",
    coreStrategy: [
      "4 môn Cơ sở thi kết hợp thành 1 đề tổng hợp duy nhất — bắt buộc học đều cả Hóa Sinh - HSLS - SHPT, Sinh Lý, Giải Phẫu và Di Truyền.",
      "Ưu tiên phân bổ thời gian: Hóa Sinh/HSLS/SHPT & Sinh Lý trước -> Giải Phẫu -> Di Truyền.",
    ],
    pitfalls: [
      "Học lệch hoặc bỏ 1 trong 4 phân môn — sẽ mất điểm trực tiếp vì cả 4 môn đều nằm trong cùng 1 đề tổng hợp.",
    ],
    materials: [
      "Thư mục NTRU PNT / SÁCH / CƠ SỞ",
      "SÁCH GIÁO TRÌNH Y2 & Y3",
      "Ngân hàng đề trong năm & đề HK phụ các khóa",
    ],
    coSoSubStrategies: [
      {
        id: "coso_hoasinh",
        name: "Hóa Sinh - HSLS - SHPT",
        tips: [
          "Hóa Sinh Lâm Sàng (HSLS): Nghe clip giảng 3–4 năm, đọc kỹ cả chữ nhỏ/chú thích trong sách; đề hay đảo đáp án và lặp nhiều từ đề HK phụ -> phải săn bằng được đề HK phụ.",
          "Sinh Học Phân Tử (SHPT): Đọc cả những chương ngoài đề cương (đặc biệt chương 1, 2, 11) + học thuộc bộ TN thầy Tuấn & cô Hà + xem slide các năm.",
          "Hóa Sinh cơ bản: Nghe clip giảng kết hợp sách Hóa Sinh Y2 và đánh đề ngay sau mỗi chương.",
        ],
        sources: [
          "BÀI GIẢNG HSLS 2024.pdf",
          "BAI GIANG SHPT 2024.pdf",
          "[Y2-HOA SINH-PNT-2016] & [Y3-HSLS-PNT-2021]",
        ],
      },
      {
        id: "coso_sinhly",
        name: "Sinh Lý (Phương pháp 9.5đ chị Bích Hồng — 6 bước)",
        steps: [
          "Bước 1: Đọc Sách Sinh Lý PNT để lấy khung chuẩn của trường.",
          "Bước 2: Đọc Sách Sinh Lý YDS để hiểu sâu cơ chế.",
          "Bước 3: Đánh trắc nghiệm từng chương, dò ngược lại từng câu vào PNT / YDS / Slide / Passion.",
          "Bước 4: Đọc thuộc các ý đã từng ra thi trong sách.",
          "Bước 5: Đánh tổng hợp đề thi các năm.",
          "Bước 6: Xem lại file note tổng hợp ngay trước ngày thi; chủ động xin thêm đề thi từ các khóa dưới.",
        ],
        tips: [
          "Sinh lý dễ quên chi tiết nhưng đề Nội trú lặp rất nhiều từ ngân hàng câu hỏi trong năm.",
        ],
        sources: [
          "Sinh lý học y khoa 2024.pdf",
          "TRẮC NGHIỆM SINH LÝ 2025.pdf",
          "Tài liệu Passion & File note chị Bích Hồng",
        ],
      },
      {
        id: "coso_giaiphau",
        name: "Giải Phẫu",
        tips: [
          "Nghe clip lớp ôn Giải phẫu kết hợp đọc cuốn Giản yếu Giải phẫu của Thầy Diệu.",
          "Ưu tiên vùng Ổ bụng, Hậu cung mạc nối, Đường mật và các mốc giải phẫu lâm sàng.",
        ],
        sources: ["Giản yếu Giải phẫu (Thầy Diệu)", "Filescan-GPTK-Nhuan.pdf", "Thư mục GP PNT"],
      },
      {
        id: "coso_ditruyen",
        name: "Di Truyền",
        tips: [
          "Học dự phòng sau khi đã vững 3 môn Hóa Sinh, Sinh Lý, Giải Phẫu.",
          "Bám sát bộ sách mới theo đề cương trong thư mục NTRU PNT / SÁCH / CƠ SỞ.",
        ],
        sources: ["DI TRUYỀN - SÁCH MỚI THEO ĐỀ CƯƠNG (Drive)"],
      },
    ],
  },
];
