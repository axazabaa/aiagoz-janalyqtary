import { EYE_CENTER, LINE, type LogoShape, MARK, STACKED } from "./shapes";

const COLORS = {
  colour: { red: "#E3151D", iris: "#194599", eye: "#fff", green: "#00734A" },
  white: { red: "#fff", iris: "#fff", eye: "#194599", green: "#fff" },
};

type Props = {
  shape?: "stacked" | "line" | "mark";
  tone?: keyof typeof COLORS;
  /** Белый контур: нужен там, где логотип лежит на волне, как в шапке газеты. */
  outlined?: boolean;
  className?: string;
  title?: string;
};

const SHAPES: Record<NonNullable<Props["shape"]>, LogoShape> = {
  stacked: STACKED,
  line: LINE,
  mark: MARK,
};

export function Logo({ shape = "stacked", tone = "colour", outlined, className = "", title }: Props) {
  const s = SHAPES[shape];
  const c = COLORS[tone];
  return (
    <svg
      viewBox={s.viewBox}
      className={`logo ${className}`}
      overflow="visible"
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}
    >
      {outlined && (
        <path
          d={s.red + s.green}
          fill="none"
          stroke="#fff"
          strokeWidth="64"
          strokeLinejoin="round"
        />
      )}
      <path fill={c.red} d={s.red} />
      <g className="logo-eye" style={{ transformOrigin: shape === "mark" ? "313px -253px" : EYE_CENTER }}>
        <path fill={c.eye} d={s.eye} />
        <path fill={c.iris} d={s.iris} />
      </g>
      <path fill={c.green} d={s.green} />
    </svg>
  );
}
