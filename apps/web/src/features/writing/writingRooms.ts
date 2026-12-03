import { hasLicense } from "../../design-system";
import importedRooms from "./importedWritingRooms.json";

export type WritingRoom = {
  id: string;
  title: string;
  taskType: "Task 1" | "Task 2";
  topic: string;
  source: "Do AI tạo đề" | "Do IELTS International tạo đề" | "Đề do nhóm soạn" | "Đề của bạn";
  promptText: string;
  imageSrc?: string;
  imageAlt?: string;
  presetId?: string;
  dataTables?: NonNullable<(typeof importedRooms.task1)[number]["tables"]>;
  questionType?: string;
  attribution?: WritingAttribution;
  /** Chỉ đề tự soạn Task 1: dữ kiện ảnh người học đã xác nhận, gửi kèm khi chấm. */
  confirmedContext?: { contextId: string; revision: number };
};

export type WritingAttribution = {
  creator: string;
  sourceUrl?: string;
  licenseName: string;
  licenseUrl?: string;
  notice?: string;
  disclaimer?: string;
  modified: boolean;
};

export const ieltsInternationalAttribution: WritingAttribution = {
  creator: "IELTS.international",
  sourceUrl: "https://www.ielts.international/teaching-materials/writing-task-2-question-bank",
  licenseName: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  notice:
    "From IELTS.international — https://www.ielts.international/teaching-materials/writing-task-2-question-bank — CC BY 4.0",
  disclaimer:
    "Tài liệu luyện tập do IELTS.international biên soạn; không phải tài liệu IELTS chính thức và không được các IELTS test partners bảo chứng.",
  modified: false,
};
export const writingRooms: WritingRoom[] = [
  {
    id: "urban-transport",
    title: "Giao thông công cộng tại đô thị",
    taskType: "Task 2",
    topic: "Vai trò của giao thông công cộng trong thành phố.",
    source: "Do AI tạo đề",
    promptText:
      "Some people believe that governments should invest more in public transport than in building new roads. To what extent do you agree or disagree?",
  },
  {
    id: "technology-education",
    title: "Công nghệ trong giáo dục",
    taskType: "Task 2",
    topic: "Ảnh hưởng của công nghệ đến việc học tập.",
    source: "Do AI tạo đề",
    promptText:
      "Technology is increasingly used in education, and some people believe that it will eventually replace teachers in the classroom. Do the advantages of this development outweigh the disadvantages?",
  },
  {
    id: "work-life-balance",
    title: "Cân bằng giữa công việc và cuộc sống",
    taskType: "Task 2",
    topic: "Thời gian làm việc và chất lượng cuộc sống.",
    source: "Do AI tạo đề",
    promptText:
      "In many countries, people are working longer hours than in the past. What are the reasons for this, and what effects can this have on individuals and society?",
  },
  ...importedRooms.task1.flatMap((item): WritingRoom[] => {
    if (item.item_id === undefined) {
      return [
        {
          ...item,
          taskType: "Task 1",
          presetId: item.id,
          source: "Đề do nhóm soạn",
          attribution: { creator: "Nhóm 11", licenseName: "project-authored", modified: false },
        },
      ];
    }
    if (item.source !== "llm_generated_verified" || !hasLicense(item.license)) return [];
    return [
      {
        id: item.item_id,
        presetId: item.item_id,
        title: item.title_vi,
        taskType: "Task 1",
        topic: item.topic,
        source: "Do AI tạo đề",
        promptText: item.prompt,
        questionType: item.question_type,
        dataTables: item.tables,
        attribution: {
          creator: item.author,
          licenseName: item.license,
          disclaimer: "Số liệu giả lập dùng để luyện tập.",
          modified: false,
        },
      },
    ];
  }),
  ...importedRooms.task2.map((room) => ({ ...room, attribution: ieltsInternationalAttribution }) as WritingRoom),
];
