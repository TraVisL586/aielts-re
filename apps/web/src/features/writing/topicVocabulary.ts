export interface TopicVocabItem {
  word: string;
  phonetic: string;
  definitionVi: string;
  exampleEn: string;
  contextUsage: string;
}

const URBAN_TRANSPORT_VOCAB: TopicVocabItem[] = [
  {
    word: "mass transit",
    phonetic: "/mæs ˈtrænzɪt/",
    definitionVi: "Hệ thống giao thông công cộng phục vụ số lượng lớn hành khách.",
    exampleEn: "Investing in mass transit is essential for sustainable urban development.",
    contextUsage:
      'Cụm này thay thế cho cụm từ đơn giản "public transportation" để tăng độ trang trọng trong tiêu chí Lexical Resource.',
  },
  {
    word: "urban gridlock",
    phonetic: "/ˈɜːbən ˈɡrɪdlɒk/",
    definitionVi: "Tình trạng kẹt xe nghiêm trọng làm tê liệt giao thông đô thị.",
    exampleEn: "Urban gridlock wastes countless hours and reduces economic productivity.",
    contextUsage:
      'Cụm này thay thế cho "traffic congestion" ở đoạn mở đầu để diễn đạt tự nhiên và chính xác hơn ở band cao.',
  },
  {
    word: "allocate funds",
    phonetic: "/ˈæləkeɪt fʌndz/",
    definitionVi: "Phân bổ nguồn vốn cho một mục đích công cụ thể.",
    exampleEn: "Governments should allocate funds to infrastructure projects that benefit the majority.",
    contextUsage: 'Cụm này thay thế cho "spend more money" để nâng cao mức độ phong phú của từ vựng tài chính.',
  },
  {
    word: "private motoring",
    phonetic: "/ˈpraɪvət ˈməʊtərɪŋ/",
    definitionVi: "Việc sử dụng phương tiện giao thông cá nhân.",
    exampleEn: "High taxes on private motoring can encourage commuters to switch to buses.",
    contextUsage: 'Cụm này dùng để bàn về việc người dân lái xe riêng, không lặp lại "using private vehicles".',
  },
  {
    word: "infrastructure investment",
    phonetic: "/ˈɪnfrəstrʌktʃə ɪnˈvɛstmənt/",
    definitionVi: "Khoản đầu tư dài hạn vào cơ sở hạ tầng giao thông.",
    exampleEn: "Infrastructure investment creates long-term benefits for the urban economy.",
    contextUsage: "Cụm này mô tả hành động chi tiền xây đường sá, cầu cống thay vì cụm từ chung chung.",
  },
  {
    word: "urban sprawl",
    phonetic: "/ˈɜːbən sprɔːl/",
    definitionVi: "Sự phát triển đô thị lan rộng không theo kế hoạch.",
    exampleEn: "Poor public transport planning often accelerates uncontrolled urban sprawl.",
    contextUsage: "Cụm này bổ sung góc nhìn chuyên sâu khi bàn về việc mở rộng đường sá cho các khu vực xa trung tâm.",
  },
  {
    word: "viable alternative",
    phonetic: "/ˈvaɪəbl ɔːlˈtɜːnətɪv/",
    definitionVi: "Một giải pháp thay thế khả thi và thực tế.",
    exampleEn: "Buses must be reliable to serve as a viable alternative to driving.",
    contextUsage: "Cụm này diễn tả ý nghĩa giao thông công cộng đủ tốt để người dân tự nguyện từ bỏ xe cá nhân.",
  },
  {
    word: "fossil fuel",
    phonetic: "/ˈfɒsl ˈfjuːəl/",
    definitionVi: "Nhiên liệu hóa thạch như than đá, xăng dầu.",
    exampleEn: "Transitioning away from fossil fuel vehicles is vital for air quality.",
    contextUsage: "Cụm này làm rõ nguồn gốc gây ô nhiễm không khí từ các phương tiện cá nhân.",
  },
  {
    word: "economic viability",
    phonetic: "/ˌiːkəˈnɒmɪk ˌvaɪəˈbɪləti/",
    definitionVi: "Tính khả thi về mặt kinh tế của một dự án công cộng.",
    exampleEn: "Rural road projects require careful assessment of their economic viability.",
    contextUsage: 'Cụm này thay thế cho "support economic development" ở đoạn phản biện hoặc nhượng bộ.',
  },
  {
    word: "quality of life",
    phonetic: "/ˈkwɒləti əv laɪf/",
    definitionVi: "Chất lượng cuộc sống tổng thể của người dân.",
    exampleEn: "Cleaner air and less time spent in traffic significantly enhance the quality of life.",
    contextUsage: "Cụm này xuất hiện ở phần kết luận để nhấn mạnh lợi ích lâu dài cho cộng đồng.",
  },
  {
    word: "long-term strategy",
    phonetic: "/ˈlɒŋ tɜːm ˈstrætədʒi/",
    definitionVi: "Chiến lược mang lại hiệu quả bền vững trong tương lai.",
    exampleEn: "Funding mass transit is a long-term strategy for liveable cities.",
    contextUsage: "Cụm này diễn tả cách tiếp cận bài bản của chính phủ, không chỉ xây thêm đường ngắn hạn.",
  },
];

const GENERAL_ACADEMIC_VOCAB: TopicVocabItem[] = [
  {
    word: "technological integration",
    phonetic: "/ˌtɛknəˈlɒdʒɪkəl ˌɪntɪˈɡreɪʃən/",
    definitionVi: "Sự kết hợp và ứng dụng công nghệ một cách đồng bộ.",
    exampleEn: "The technological integration of digital tools enhances classroom productivity.",
    contextUsage: 'Thay thế cho cụm từ đơn giản "using technology" để tăng tính học thuật.',
  },
  {
    word: "pedagogical efficacy",
    phonetic: "/ˌpɛdəˈɡɒdʒɪkəl ˈɛfɪkəsi/",
    definitionVi: "Hiệu quả thực chất của phương pháp giảng dạy.",
    exampleEn: "Educators must evaluate the pedagogical efficacy of modern learning apps.",
    contextUsage: 'Dùng để đánh giá chất lượng dạy và học thay vì cụm từ phổ thông "good teaching method".',
  },
  {
    word: "digital literacy",
    phonetic: "/ˈdɪdʒɪtl ˈlɪtərəsi/",
    definitionVi: "Năng lực làm chủ và sử dụng hiệu quả công nghệ số.",
    exampleEn: "Fostering digital literacy is essential for modern employment.",
    contextUsage: "Dùng khi nói về kỹ năng máy tính và mạng xã hội của thế hệ trẻ.",
  },
  {
    word: "empirical evidence",
    phonetic: "/ɪmˈpɪrɪkəl ˈɛvɪdəns/",
    definitionVi: "Chứng cứ thực nghiệm được kiểm chứng qua số liệu.",
    exampleEn: "Policymakers should rely on empirical evidence rather than assumptions.",
    contextUsage: 'Thay thế cho cụm từ "real facts" hoặc "real examples" trong bài luận.',
  },
  {
    word: "foster autonomy",
    phonetic: "/ˈfɒstər ɔːˈtɒnəmi/",
    definitionVi: "Khuyến khích và nuôi dưỡng tinh thần tự chủ, độc lập.",
    exampleEn: "Self-directed learning tasks foster learner autonomy and critical thinking.",
    contextUsage: "Dùng khi nói về việc rèn luyện tính độc lập cho học sinh hoặc người đi làm.",
  },
  {
    word: "cognitive development",
    phonetic: "/ˈkɒɡnətɪv dɪˈvɛləpmənt/",
    definitionVi: "Sự phát triển các kỹ năng nhận thức và tư duy.",
    exampleEn: "Reading diverse genres stimulates cognitive development in early adulthood.",
    contextUsage: 'Thay thế cho cụm từ thông thường "brain development" hoặc "learning ability".',
  },
  {
    word: "comprehensive approach",
    phonetic: "/ˌkɒmprɪˈhɛnsɪv əˈprəʊtʃ/",
    definitionVi: "Cách tiếp cận toàn diện, giải quyết vấn đề từ nhiều góc độ.",
    exampleEn: "Addressing societal challenges demands a comprehensive approach.",
    contextUsage: "Dùng ở phần thân bài hoặc kết luận khi đề xuất giải pháp đa chiều.",
  },
  {
    word: "sustainable development",
    phonetic: "/səˈsteɪnəbl dɪˈvɛləpmənt/",
    definitionVi: "Sự phát triển bền vững, cân bằng giữa kinh tế và xã hội.",
    exampleEn: "Striking a balance between economic growth and sustainable development is paramount.",
    contextUsage: "Cụm collocation chuẩn mực cho các bài luận về môi trường, kinh tế và quy hoạch.",
  },
];

export function getTopicVocabulary(essay: string, prompt?: string): TopicVocabItem[] {
  const text = prompt || essay;
  const transport =
    /\b(traffic|transport(?:ation)?|roads?|congestion|vehicles?|cars?|bus(?:es)?|commut(?:e|ing)|transit)\b/i;
  return transport.test(text) ? URBAN_TRANSPORT_VOCAB : GENERAL_ACADEMIC_VOCAB;
}
