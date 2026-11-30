import Image from "next/image";

export function BrandMark({ className = "" }: { className?: string }) {
  return <Image src="/icon.svg" width={32} height={32} alt="" unoptimized className={`shrink-0 ${className}`}/>;
}
