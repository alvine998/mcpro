import Image from "next/image";
import logo from "@/public/mcpro-logo.png";

export function Brand() {
  return <span className="brand">
    <Image src={logo} alt="MCPRO, Midland Construction Progress" sizes="230px" />
  </span>;
}
