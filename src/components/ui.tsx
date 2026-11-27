import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const base =
  "inline-flex min-h-14 items-center justify-center gap-2 rounded-xl px-6 text-lg font-semibold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  secondary: "border-2 border-brand bg-paper text-brand hover:bg-brand-soft",
  danger: "border-2 border-danger bg-paper text-danger hover:bg-danger-soft",
  ghost: "text-brand underline underline-offset-4 hover:bg-brand-soft",
};

export function buttonClass(variant: Variant = "primary", extra = ""): string {
  return `${base} ${variants[variant]} ${extra}`;
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={buttonClass(variant, className)} {...props} />;
}

export function LinkButton({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={buttonClass(variant, className)} {...props} />;
}

export function Card({ children, className = "", ...props }: ComponentProps<"section">) {
  return (
    <section className={`rounded-2xl border border-line/40 bg-paper p-5 shadow-sm sm:p-7 ${className}`} {...props}>
      {children}
    </section>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      {children && <div className="mt-2 text-lg text-muted">{children}</div>}
    </header>
  );
}

type Tone = "info" | "success" | "danger" | "warn" | "neutral";
const tones: Record<Tone, string> = {
  info: "bg-brand-soft text-brand-dark border-brand",
  success: "bg-brand-soft text-brand-dark border-brand",
  danger: "bg-danger-soft text-danger border-danger",
  warn: "bg-warn-soft text-warn border-warn",
  neutral: "bg-canvas text-ink border-line",
};

export function Alert({
  tone = "info",
  children,
  role,
}: {
  tone?: Tone;
  children: ReactNode;
  role?: "alert" | "status";
}) {
  return (
    <div role={role} className={`rounded-xl border-l-8 px-5 py-4 text-lg ${tones[tone]}`}>
      {children}
    </div>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-block rounded-full border px-3 py-0.5 text-base font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

const statusLabels = {
  BOOKED: { label: "Đã đặt", tone: "info" },
  CANCELLED: { label: "Đã huỷ", tone: "neutral" },
  CHECKED_IN: { label: "Đã đến", tone: "success" },
  NO_SHOW: { label: "Không đến", tone: "warn" },
} as const;

export function StatusBadge({ status }: { status: keyof typeof statusLabels }) {
  const s = statusLabels[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function Steps({ current, labels }: { current: number; labels: string[] }) {
  return (
    <ol className="mb-6 flex flex-wrap gap-2" aria-label="Các bước đặt lịch">
      {labels.map((label, i) => {
        const n = i + 1;
        const state = n < current ? "done" : n === current ? "current" : "todo";
        return (
          <li
            key={label}
            aria-current={state === "current" ? "step" : undefined}
            className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-base font-semibold ${
              state === "current"
                ? "bg-brand text-white"
                : state === "done"
                  ? "bg-brand-soft text-brand-dark"
                  : "bg-paper text-muted ring-1 ring-line/50"
            }`}
          >
            <span aria-hidden="true">{state === "done" ? "✓" : n}</span>
            <span>
              <span className="sr-only">Bước {n}: </span>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
