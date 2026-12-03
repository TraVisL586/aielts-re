export async function checkSpeakingMicrophone(): Promise<{ label: string }> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Không thể mở micro. Hãy dùng trình duyệt hỗ trợ ghi âm trên HTTPS hoặc localhost.");
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const tracks = stream.getAudioTracks();
    const liveTrack = tracks.find((track) => track.readyState !== "ended");
    const label = liveTrack?.label?.trim() ?? "";
    const muted = Boolean(liveTrack && liveTrack.muted);
    tracks.forEach((track) => track.stop());
    if (tracks.length > 0 && !liveTrack) {
      throw new Error("Micro đã ngắt kết nối. Hãy kiểm tra thiết bị rồi thử lại.");
    }
    if (muted) {
      throw new Error("Micro đang bị tắt tiếng ở hệ thống hoặc trên tai nghe. Hãy bật micro rồi thử lại.");
    }
    return { label };
  } catch (cause) {
    const name = cause instanceof DOMException ? cause.name : "";
    if (name === "NotAllowedError")
      throw new Error("Hãy cho phép trang này dùng micro trong cài đặt trình duyệt, rồi thử lại.");
    if (name === "NotFoundError") throw new Error("Chưa tìm thấy micro. Hãy kết nối micro rồi thử lại.");
    if (cause instanceof Error && cause.message) throw cause;
    throw new Error("Không mở được micro. Hãy kiểm tra thiết bị hoặc đóng ứng dụng đang dùng micro, rồi thử lại.");
  }
}
