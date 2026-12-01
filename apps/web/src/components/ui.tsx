// Web counterparts of @nell/ui/native, styled only with @nell/ui/tokens.css variables.
import type { Tone } from "@nell/ui";
import type { ReactNode } from "react";
import s from "./ui.module.css";

export function Button({
  label,
  variant = "primary",
  ...rest
}: { label: string; variant?: "primary" | "secondary" | "alert" | "quiet" } & Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
>) {
  return (
    <button type="button" className={`${s.button} ${s[variant]}`} {...rest}>
      {label}
    </button>
  );
}

export function Card({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return (
    <div className={s.card} data-tone={tone}>
      {children}
    </div>
  );
}

export function Pill({ label, tone = "neutral" }: { label: string; tone?: Tone }) {
  return (
    <span className={s.pill} data-tone={tone}>
      {label}
    </span>
  );
}

export function TaskRow(props: {
  title: string;
  time?: string;
  sourceLabel: string;
  sourceTone?: Tone;
  done?: boolean;
  canTick?: boolean;
  doneLabel: string;
  doneStatusLabel: string;
}) {
  const { title, time, sourceLabel, sourceTone, done, canTick, doneLabel, doneStatusLabel } = props;
  return (
    <Card>
      <div className={`${s.taskRow} ${done ? s.done : ""}`}>
        <div className={s.taskText}>
          {time ? <span className={s.time}>{time}</span> : null}
          <span className={s.title}>{title}</span>
          <Pill label={sourceLabel} tone={sourceTone} />
        </div>
        {done ? (
          <Pill label={`✓ ${doneStatusLabel}`} tone="primary" />
        ) : canTick ? (
          <Button label={doneLabel} aria-description={title} />
        ) : null}
      </div>
    </Card>
  );
}
