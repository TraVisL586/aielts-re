import { useId } from "react";
import { acePalette } from "../design-system/tokens/acePalette";
import styles from "./Mascot.module.css";

/**
 * ACE 2D dựng inline từ public/assets/branding/aielts-mascot.svg, giữ nguyên hình, tỉ lệ và màu của bộ nhận diện.
 * Khác bản ảnh: các bộ phận (thân, đầu, ăng-ten, tai, visor, mắt) tách nhóm để Mascot.module.css cử động riêng
 * từng phần theo state. Mã màu lấy từ design-system/tokens/acePalette.ts.
 */
export function AceFigure() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (name: string) => `ace-${uid}-${name}`;
  const url = (name: string) => `url(#${id(name)})`;

  return (
    <svg viewBox="0 0 440 460" fill="none" className={styles.svg} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={id("body")} cx="50%" cy="28%" r="72%" fx="50%" fy="24%">
          <stop offset="0%" stopColor={acePalette.white} />
          <stop offset="32%" stopColor={acePalette.bodyPearl} />
          <stop offset="60%" stopColor={acePalette.bodySky} />
          <stop offset="85%" stopColor={acePalette.bodyAzure} />
          <stop offset="100%" stopColor={acePalette.bodyCobalt} />
        </radialGradient>
        <linearGradient id={id("rim")} x1="0%" y1="35%" x2="45%" y2="80%">
          <stop offset="0%" stopColor={acePalette.rimCyan} stopOpacity="0.85" />
          <stop offset="60%" stopColor={acePalette.rimBlue} stopOpacity="0.35" />
          <stop offset="100%" stopColor={acePalette.bodyCobalt} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id("stroke")} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor={acePalette.strokeTop} />
          <stop offset="50%" stopColor={acePalette.strokeMid} />
          <stop offset="100%" stopColor={acePalette.strokeBottom} />
        </linearGradient>
        <radialGradient id={id("helmet")} cx="48%" cy="32%" r="68%">
          <stop offset="0%" stopColor={acePalette.white} />
          <stop offset="65%" stopColor={acePalette.helmetSoft} />
          <stop offset="90%" stopColor={acePalette.helmetShade} />
          <stop offset="100%" stopColor={acePalette.helmetRim} />
        </radialGradient>
        <radialGradient id={id("visor")} cx="50%" cy="42%" r="65%">
          <stop offset="0%" stopColor={acePalette.visorTop} />
          <stop offset="65%" stopColor={acePalette.visorMid} />
          <stop offset="100%" stopColor={acePalette.visorDeep} />
        </radialGradient>
        <linearGradient id={id("ear")} x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor={acePalette.earTop} />
          <stop offset="28%" stopColor={acePalette.earMid} />
          <stop offset="78%" stopColor={acePalette.earDeep} />
          <stop offset="100%" stopColor={acePalette.earBottom} />
        </linearGradient>
        <radialGradient id={id("orb")} cx="38%" cy="32%" r="62%">
          <stop offset="0%" stopColor={acePalette.orbCore} />
          <stop offset="48%" stopColor={acePalette.orbMid} />
          <stop offset="100%" stopColor={acePalette.orbOuter} />
        </radialGradient>
        <filter id={id("glow")} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <ellipse className={styles.shadow} cx="220" cy="436" rx="145" ry="14" fill={acePalette.shadow} opacity="0.12" />

      <g className={styles.figure}>
        <g className={styles.body}>
          <path
            d="M138 265 Q220 249 302 265 Q336 273 356 309 L399 384 Q417 416 392 431 Q378 439 348 439 H308 Q284 439 272 417 L256 388 Q242 364 220 364 Q198 364 184 388 L168 417 Q156 439 132 439 H92 Q62 439 48 431 Q23 416 41 384 L84 309 Q104 273 138 265 Z"
            fill={url("body")}
            stroke={url("stroke")}
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <path
            d="M138 265 Q104 273 84 309 L41 384 Q23 416 48 431 Q62 439 92 439 H132 Q156 439 168 417 L184 388 Q198 364 220 364 Q242 364 256 388 L272 417 Q284 439 308 439 H348 Q378 439 392 431 Q417 416 399 384 L356 309 Q336 273 302 265 Z"
            fill={url("rim")}
          />
          <path
            d="M167 415 L184 385 Q199 359 220 359 Q241 359 256 385 L273 415"
            stroke={acePalette.collar}
            strokeWidth="6"
            strokeLinecap="round"
            opacity="0.7"
          />
          <path
            className={styles.chevron}
            d="M196 318 L220 288 L244 318"
            stroke={acePalette.chevron}
            strokeWidth="11"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>

        <g className={styles.head}>
          <g className={styles.antenna}>
            <path d="M220 112 V82" stroke={acePalette.antennaStem} strokeWidth="11" strokeLinecap="round" />
            <g className={styles.orb}>
              <circle cx="220" cy="56" r="31" fill={url("orb")} stroke={acePalette.orbStroke} strokeWidth="8" />
              <ellipse
                cx="209"
                cy="43"
                rx="8"
                ry="4.5"
                transform="rotate(-28 209 43)"
                fill={acePalette.white}
                opacity="0.82"
              />
            </g>
          </g>

          <g className={styles.earLeft}>
            <path
              d="M101 160 C72 162 56 184 56 208 C56 232 72 252 101 254 C107 254 111 249 111 242 V172 C111 165 107 160 101 160 Z"
              fill={url("ear")}
              stroke={acePalette.earStroke}
              strokeWidth="3"
            />
            <path
              d="M72 181 C78 172 88 168 97 169"
              stroke={acePalette.earHighlight}
              strokeWidth="5"
              strokeLinecap="round"
              opacity="0.88"
            />
          </g>
          <g className={styles.earRight}>
            <path
              d="M339 160 C368 162 384 184 384 208 C384 232 368 252 339 254 C333 254 329 249 329 242 V172 C329 165 333 160 339 160 Z"
              fill={url("ear")}
              stroke={acePalette.earStroke}
              strokeWidth="3"
            />
            <path
              d="M368 181 C362 172 352 168 343 169"
              stroke={acePalette.earHighlight}
              strokeWidth="5"
              strokeLinecap="round"
              opacity="0.88"
            />
          </g>

          <rect
            x="94"
            y="108"
            width="252"
            height="168"
            rx="84"
            fill={url("helmet")}
            stroke={acePalette.helmetStroke}
            strokeWidth="4"
          />
          <ellipse cx="220" cy="126" rx="74" ry="12" fill={acePalette.white} opacity="0.85" />

          <rect
            x="120"
            y="133"
            width="200"
            height="112"
            rx="56"
            fill={url("visor")}
            stroke={acePalette.visorStroke}
            strokeWidth="3.5"
          />
          {/* Lớp sáng của visor: chỉ hiện khi ACE đang nói. */}
          <rect
            className={styles.visorGlow}
            x="120"
            y="133"
            width="200"
            height="112"
            rx="56"
            fill={acePalette.visorGlow}
          />
          <path
            d="M152 146 H288"
            stroke={acePalette.visorTopHighlight}
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.35"
          />

          <g className={styles.eyes}>
            <g filter={url("glow")} stroke={acePalette.visorGlow} strokeWidth="12" strokeLinecap="round">
              <path className={styles.eye} d="M155 192 Q176 164 197 192" />
              <path className={styles.eye} d="M243 192 Q264 164 285 192" />
            </g>
          </g>

          <g className={styles.hands}>
            <rect
              x="140"
              y="160"
              width="68"
              height="60"
              rx="28"
              transform="rotate(-8 174 190)"
              fill={url("body")}
              stroke={url("stroke")}
              strokeWidth="4"
            />
            <rect
              x="232"
              y="160"
              width="68"
              height="60"
              rx="28"
              transform="rotate(8 266 190)"
              fill={url("body")}
              stroke={url("stroke")}
              strokeWidth="4"
            />
          </g>
        </g>
      </g>
    </svg>
  );
}
