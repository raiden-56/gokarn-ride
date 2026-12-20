import Image, { type ImageProps } from "next/image";
import { cn } from "@/lib/utils";

/**
 * next/image with a designed fallback when no photo has been uploaded yet:
 * a sand/green coastal pattern with the subject's initials.
 */
export function SmartImage({ src, alt, className, label, ...rest }: Omit<ImageProps, "src"> & { src?: string | null; label?: string }) {
  if (!src) {
    const initials = (label ?? alt ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
    return (
      <div
        role="img"
        aria-label={alt}
        className={cn(
          "relative flex size-full items-center justify-center overflow-hidden bg-[radial-gradient(120%_80%_at_20%_10%,#d5a36b33,transparent_60%),linear-gradient(160deg,#176b59,#0f4b3e)] text-sand",
          className,
        )}
      >
        <svg className="absolute inset-x-0 bottom-0 h-1/3 w-full opacity-25" viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden>
          <path d="M0 60 Q50 40 100 60 T200 60 T300 60 T400 60 V100 H0Z" fill="#f6f3eb" />
          <path d="M0 75 Q50 58 100 75 T200 75 T300 75 T400 75 V100 H0Z" fill="#f6f3eb" opacity=".6" />
        </svg>
        <span className="font-display text-4xl font-medium tracking-tight opacity-90">{initials || "GR"}</span>
      </div>
    );
  }
  return <Image src={src} alt={alt} className={cn("object-cover", className)} {...rest} />;
}
