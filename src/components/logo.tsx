import cn from "clsx";

export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/icon.svg?v=3" width={size} height={size} alt="" className={cn("shrink-0", className)} />
  );
}

export function Logo({ className, size = 30 }: { className?: string; size?: number }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      <span className="leading-none">
        <span className="text-chrome block text-[15px] font-semibold tracking-[0.18em]">TRADX</span>
        <span className="block text-[10px] font-medium tracking-[0.42em] text-n-500">VAELOR</span>
      </span>
    </span>
  );
}
