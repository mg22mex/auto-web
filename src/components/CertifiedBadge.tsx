import Image from "next/image";

/**
 * Official Autosell certificado crest:
 * transparent outside the shield; interior fill matched to brand-surface.
 */
export function CertifiedBadge({ className = "" }: { className?: string }) {
  return (
    <div
      className={`relative mx-auto flex aspect-square w-44 shrink-0 items-center justify-center bg-transparent md:w-52 ${className}`}
    >
      <Image
        src="/certificado-seminuevos.png"
        alt="Certificado Autosell Seminuevos"
        width={287}
        height={286}
        className="h-full w-full bg-transparent object-contain"
        priority
      />
    </div>
  );
}
