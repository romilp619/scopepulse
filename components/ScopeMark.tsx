import { forwardRef } from "react";

export const ScopeMark = forwardRef<SVGGElement, { live?: boolean }>(
  function ScopeMark({ live = false }, sweepRef) {
    return (
      <svg
        className={`brand-mark${live ? " live" : ""}`}
        viewBox="0 0 32 32"
        aria-hidden="true"
      >
        <rect x="1" y="1" width="30" height="30" rx="3" fill="#101216" stroke="#22262e" />
        <circle cx="16" cy="16" r="9" fill="none" stroke="#c8f542" strokeWidth="1.4" />
        <g ref={sweepRef} className="sweep">
          <path d="M16 16 L24.5 10.5" stroke="#c8f542" strokeWidth="1.4" />
        </g>
        <path
          d="M6 20h4l2-6 3 10 2-4h9"
          fill="none"
          stroke="#f3f1eb"
          strokeWidth="1.3"
        />
      </svg>
    );
  },
);
