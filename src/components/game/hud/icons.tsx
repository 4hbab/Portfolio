/** Small line icons for the HUD; all decorative, so hidden from assistive tech. */

type IconProps = { className?: string };

const base = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
};

export function BoltIcon({ className }: IconProps) {
    return (
        <svg {...base} className={className} strokeWidth={1.6}>
            <path d="M8 3h8l3 4-3 4H8L5 7z" fill="currentColor" fillOpacity={0.25} />
            <path d="M10 11v9M14 11v9M10 14h4M10 17h4" />
        </svg>
    );
}

export function SoundIcon({ on, className }: IconProps & { on: boolean }) {
    return (
        <svg {...base} className={className}>
            <path d="M4 9h4l5-4v14l-5-4H4z" />
            {on ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}
        </svg>
    );
}

export function HelpIcon({ className }: IconProps) {
    return (
        <svg {...base} className={className}>
            <circle cx="12" cy="12" r="9" />
            <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01" />
        </svg>
    );
}

export function PageIcon({ className }: IconProps) {
    return (
        <svg {...base} className={className}>
            <path d="M6 3h9l4 4v14H6z" />
            <path d="M14 3v5h5M9 12h7M9 15.5h7M9 19h4" />
        </svg>
    );
}

export function CheckIcon({ className }: IconProps) {
    return (
        <svg {...base} className={className} strokeWidth={2.4}>
            <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
    );
}

export function StarIcon({ className }: IconProps) {
    return (
        <svg {...base} className={className} strokeWidth={1.4}>
            <path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" fill="currentColor" />
        </svg>
    );
}

export function CloseIcon({ className }: IconProps) {
    return (
        <svg {...base} className={className} strokeWidth={2.2}>
            <path d="M6 6l12 12M18 6L6 18" />
        </svg>
    );
}

export function ExternalIcon({ className }: IconProps) {
    return (
        <svg {...base} className={className}>
            <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />
        </svg>
    );
}

export function PlayIcon({ className }: IconProps) {
    return (
        <svg {...base} className={className}>
            <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
        </svg>
    );
}
