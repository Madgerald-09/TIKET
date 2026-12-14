"use client";
import { useState } from "react";
import { Copy, Check } from "lucide-react";
export default function CopyButton({value}:{value:string}){const [copied,setCopied]=useState(false);return <button type="button" onClick={async()=>{await navigator.clipboard.writeText(value);setCopied(true);window.setTimeout(()=>setCopied(false),1600)}} className="inline-flex items-center gap-2 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs font-semibold text-[var(--deep)]">{copied?<Check size={14}/>:<Copy size={14} />}{copied?"Copied":"Copy"}</button>}
