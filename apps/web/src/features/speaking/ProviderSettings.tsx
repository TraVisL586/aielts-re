import styles from "./Media.module.css";
import { Button } from "../../design-system";
import { ChevronDown, Server } from "lucide-react";
import { useState } from "react";
import { speakingApi } from "../../services/speakingService";
import type { ProviderConfiguration } from "../../services/speakingService";

/**
 * Hướng dẫn cấu hình provider (sửa .env, khởi động lại backend) chỉ dành cho người phát triển.
 * Bản build cho người học không hiển thị khung này.
 */
export function ProviderSettings({ compact = false }: { compact?: boolean }) {
  if (!import.meta.env.DEV) return null;
  return <ProviderSettingsPanel compact={compact} />;
}

function ProviderSettingsPanel({ compact }: { compact: boolean }) {
  const [config, setConfig] = useState<ProviderConfiguration | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load(check = false) {
    setBusy(true);
    setError("");
    try {
      setConfig(await (check ? speakingApi.checkConnection() : speakingApi.configuration()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không kiểm tra được kết nối.");
    } finally {
      setBusy(false);
    }
  }
  const content = (
    <>
      <p>
        Mở file <code>.env</code> ở thư mục gốc dự án, tìm các biến <code>UC03_*</code> và điền theo provider đang dùng:
      </p>
      {config?.provider === "direct" ? (
        <pre className={styles.providerCode}>
          UC03_PROVIDER=direct{"\n"}UC03_GEMINI_API_KEY=khóa_Gemini_của_bạn{"\n"}GROQ_API_KEY=khóa_Groq_của_bạn
        </pre>
      ) : (
        <pre className={styles.providerCode}>
          UC03_PROVIDER=9router{"\n"}NINEROUTER_API_KEY=khóa_của_bạn{"\n"}NINEROUTER_BASE_URL=http://localhost:20128/v1
          {"\n"}UC03_9ROUTER_MODEL=ID_model_nghe_được_audio
        </pre>
      )}
      <p>
        Lưu file rồi khởi động lại backend. Khóa được giữ ở backend; không nhập khóa vào transcript hoặc gửi qua chat.
      </p>
      {config && (
        <>
          <p role="status">
            {config.provider} · {config.key_configured ? "Đã có khóa trên backend" : "Chưa có khóa trên backend"}
            {config.reachable && ` · Đã kết nối ${config.provider === "9router" ? "9Router" : "Gemini"}`}
          </p>
          {!!config.missing.length && (
            <p>
              Còn thiếu: <code>{config.missing.join(", ")}</code>
            </p>
          )}
          <dl>
            {Object.entries(config.models).map(([kind, model]) => (
              <div key={kind}>
                <dt>{kind}</dt>
                <dd>{model || "Chưa chọn model"}</dd>
              </div>
            ))}
          </dl>
          {config.available_models && (
            <details>
              <summary>Xem ID model do 9Router cung cấp</summary>
              {Object.entries(config.available_models).map(([kind, models]) => (
                <p key={kind}>
                  <strong>{kind}: </strong>
                  {models.join(", ") || "Danh sách trống"}
                </p>
              ))}
            </details>
          )}
          {config.note && <p>{config.note}</p>}
          {config.assessment_verified && (
            <p>Model đã phản hồi kiểm tra text. Audio sẽ được kiểm tra khi chấm bản thu.</p>
          )}
          {config.provider_error && (
            <p role="alert" className={styles.error}>
              {config.provider_error.detail}
            </p>
          )}
        </>
      )}
      <Button variant="secondary" disabled={busy} onClick={() => void load(true)}>
        {busy ? "Đang kiểm tra…" : "Kiểm tra kết nối AI"}
      </Button>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </>
  );
  return (
    <details
      className={
        compact
          ? `${styles.dataNote} ${styles.provider} ${styles.providerCompact}`
          : `${styles.dataNote} ${styles.provider}`
      }
      onToggle={(event) => {
        if (event.currentTarget.open && !config && !busy) void load();
      }}
    >
      <summary className={compact ? styles.providerCompactSummary : undefined}>
        {compact && <Server size={15} aria-hidden="true" />}
        <span>Kết nối AI · Cấu hình backend</span>
        {compact && (
          <>
            {config?.reachable && <span className={styles.providerStatusDot} aria-hidden="true" />}
            <ChevronDown size={15} aria-hidden="true" className={styles.providerChevron} />
          </>
        )}
      </summary>
      {compact ? <div className={styles.providerCompactPanel}>{content}</div> : content}
    </details>
  );
}
