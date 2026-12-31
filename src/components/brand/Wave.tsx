/** Синяя волна с шапки газеты, река Аягоз. Низ волны сливается с полосой меню. */
export function Wave({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 1440 150" preserveAspectRatio="none" aria-hidden className={className}>
      <defs>
        <linearGradient id="wave-body" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1f3f96" />
          <stop offset="0.55" stopColor="#1a2f78" />
          <stop offset="1" stopColor="#194599" />
        </linearGradient>
        <linearGradient id="wave-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.35" stopColor="#194599" stopOpacity="0" />
          <stop offset="1" stopColor="#194599" />
        </linearGradient>
      </defs>
      <g className="wave-flow">
        <path
          fill="#194599"
          d="M-90 34C120 78 330 104 560 84C800 63 930 6 1160 4C1290 3 1400 22 1530 44V150H-90Z"
        />
        <path
          fill="#c3dfee"
          d="M-90 66C130 116 350 138 580 114C810 90 950 34 1170 30C1300 28 1410 46 1530 66V72C1410 54 1300 38 1172 42C950 48 820 106 585 128C350 150 120 130 -90 80Z"
        />
        <path
          fill="url(#wave-body)"
          d="M-90 80C120 130 350 150 585 128C820 106 950 48 1172 42C1300 38 1410 54 1530 72V152H-90Z"
        />
        <path
          fill="url(#wave-fade)"
          d="M-90 80C120 130 350 150 585 128C820 106 950 48 1172 42C1300 38 1410 54 1530 72V152H-90Z"
        />
      </g>
    </svg>
  );
}
