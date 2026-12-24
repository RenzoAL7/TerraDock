import { useRef } from "react";

const MIN = 25,
  MAX = 75;
const clampSplit = (value: number) =>
  Math.min(MAX, Math.max(MIN, Math.round(value)));

/**
 * Divides its flex parent between the element before it and the one after.
 * `value` is the percentage of the first one, and `initial` the one that a
 * double click restores.
 */
export function Splitter({
  label,
  value,
  initial,
  onChange,
}: {
  label: string;
  value: number;
  initial: number;
  onChange: (value: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const horizontal = () => {
    const parent = ref.current?.parentElement;
    return !!parent && getComputedStyle(parent).flexDirection === "row";
  };
  return (
    <div
      ref={ref}
      className="splitter"
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      title="Arrastra para repartir el espacio; doble clic para restablecer"
      onDoubleClick={() => onChange(initial)}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
      }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const box = event.currentTarget.parentElement!.getBoundingClientRect();
        onChange(
          clampSplit(
            horizontal()
              ? ((event.clientX - box.left) / box.width) * 100
              : ((event.clientY - box.top) / box.height) * 100,
          ),
        );
      }}
      onKeyDown={(event) => {
        const step =
          event.key === "ArrowUp" || event.key === "ArrowLeft"
            ? -4
            : event.key === "ArrowDown" || event.key === "ArrowRight"
              ? 4
              : 0;
        if (!step) return;
        event.preventDefault();
        onChange(clampSplit(value + step));
      }}
    />
  );
}
