import type { ReactNode } from "react";
import { Chip } from "../../design-system";
import styles from "./MeaningPreview.module.css";

export function Highlight({ text, target }: { text: string; target: string }) {
  const at = target ? text.toLowerCase().indexOf(target.toLowerCase()) : -1;
  return at < 0 ? (
    <>{text}</>
  ) : (
    <>
      {text.slice(0, at)}
      <mark className={styles.highlight}>{text.slice(at, at + target.length)}</mark>
      {text.slice(at + target.length)}
    </>
  );
}

export interface MeaningPreviewProps {
  word: string;
  pos: string;
  definition_vi: string;
  definition_en: string;
  example: string;
  target?: string;
  collocations?: string[];
  tools?: ReactNode;
}

/** Bố cục đọc nghĩa dùng chung giữa chi tiết thẻ và xem trước nháp từ điển. */
export function MeaningPreview({
  word,
  pos,
  definition_vi,
  definition_en,
  example,
  target = word,
  collocations = [],
  tools,
}: MeaningPreviewProps) {
  return (
    <>
      <div className={styles.wordHeading}>
        <h2 lang="en">{word}</h2>
        <span className={styles.pos}>{pos}</span>
        {tools ? <div className={styles.tools}>{tools}</div> : null}
      </div>
      <p className={styles.definitionVi}>{definition_vi}</p>
      <p className={styles.definitionEn} lang="en">
        {definition_en}
      </p>
      {example ? (
        <div className={styles.example}>
          <small>CÁCH DÙNG TRONG CÂU</small>
          <p lang="en">
            <Highlight text={example} target={target} />
          </p>
        </div>
      ) : null}
      {collocations.length > 0 ? (
        <>
          <h3 className={styles.collocationHeading}>Cụm từ cùng học</h3>
          <div className={styles.chips}>
            {collocations.map((c) => (
              <Chip key={c} tone="info" lang="en">
                {c}
              </Chip>
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}
