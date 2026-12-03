import { useEffect, useMemo, useState } from "react";
import { WritingRoom } from "../room/WritingRoom";
import type { WritingRoom as Room } from "../writingRooms";
import { CustomWritingSetup, type CustomPrompt } from "./CustomWritingSetup";

/**
 * Route /writing/custom (focus, chỉ học viên đã đăng nhập).
 * Bước 1: soạn đề (Task 1 kèm ảnh đã đối chiếu dữ kiện). Bước 2: phòng viết dùng chung với đề có sẵn.
 * Đề và ảnh chỉ nằm trong bộ nhớ trang; rời trang là mất.
 */
export function CustomWritingRoute() {
  const [prompt, setPrompt] = useState<CustomPrompt | null>(null);
  const imageUrl = useMemo(() => (prompt?.image ? URL.createObjectURL(prompt.image) : undefined), [prompt?.image]);
  useEffect(
    () => () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    },
    [imageUrl],
  );

  if (!prompt) return <CustomWritingSetup onStart={setPrompt} />;

  const room: Room = {
    id: "custom",
    title: "Đề tự soạn",
    taskType: prompt.taskType,
    topic: "Đề của bạn",
    source: "Đề của bạn",
    promptText: prompt.promptText,
    imageSrc: imageUrl,
    imageAlt: imageUrl ? "Ảnh đề Task 1 bạn đã tải lên" : undefined,
    confirmedContext: prompt.context,
  };
  return <WritingRoom key="custom" room={room} />;
}
