/** Aplicador láser estético (pieza de mano con forma de pistola y haz). Mismo trazo que Lucide: 24×24, 1.5 px. */
export default function LaserGun({ size = 24, strokeWidth = 1.5, className }: { size?: number; strokeWidth?: number; className?: string }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
            strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
            <rect x="2" y="6" width="12.5" height="6" rx="2" />            {/* cuerpo */}
            <path d="M14.5 7.5h3a1 1 0 0 1 1 1v1a1 1 0 0 1-1 1h-3" />     {/* cabezal */}
            <path d="M6.5 12l-.8 6.2a1 1 0 0 0 1 .8h1.6a1 1 0 0 0 1-.8L10.5 12" /> {/* empuñadura */}
            <path d="M12.5 12v2" />                                       {/* gatillo */}
            <path d="M20.5 7.3L22.5 6M20.8 9h2.2M20.5 10.7l2 1.3" />       {/* haz láser */}
        </svg>
    );
}