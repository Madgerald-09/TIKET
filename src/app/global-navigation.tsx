"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, Compass, HeartHandshake, Home, Menu } from "lucide-react";
import LanguageSelector from "./language-selector";
import { translate, type Locale } from "@/lib/i18n";
const items=[{href:"/dashboard",key:"home",Icon:Home},{href:"/events",key:"events",Icon:CalendarDays},{href:"/trips",key:"trips",Icon:Compass},{href:"/charity",key:"charity",Icon:HeartHandshake},{href:"/menu",key:"menu",Icon:Menu}] as const;
export default function GlobalNavigation({unreadCount:initialUnreadCount,locale}:{unreadCount:number;locale:Locale}){
  const pathname=usePathname();
  const [unreadCount,setUnreadCount]=useState(initialUnreadCount);
  const requestedUnreadCount=useRef(false);
  useEffect(()=>{
    if(pathname.startsWith("/admin")||requestedUnreadCount.current)return;
    requestedUnreadCount.current=true;
    const controller=new AbortController();
    fetch("/api/notifications/unread-count",{signal:controller.signal,cache:"no-store"}).then(response=>response.ok?response.json():null).then(data=>{if(typeof data?.count==="number")setUnreadCount(data.count)}).catch(()=>{});
    return ()=>controller.abort();
  },[pathname]);
  if(pathname.startsWith("/admin"))return null;
  const active=(href:string)=>href==="/dashboard"?pathname==="/dashboard":pathname===href||pathname.startsWith(`${href}/`);
  return <><div aria-hidden="true" className="h-24 md:hidden"/><nav aria-label="Main navigation" className={`sticky top-0 z-40 hidden border-b border-[var(--line)] bg-white/95 backdrop-blur md:block ${pathname==="/"?"!hidden":""}`}><div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-6"><Link href="/dashboard" className="text-lg font-extrabold tracking-[.12em] text-[var(--deep)]">TIKÉT</Link><div className="flex items-center gap-1">{items.map(({href,key,Icon})=><Link key={href} href={href} aria-current={active(href)?"page":undefined} className={`relative flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${active(href)?"bg-[#edf5ef] text-[var(--forest)]":"text-[var(--muted)] hover:bg-[#f5f7f3] hover:text-[var(--deep)]"}`}><Icon size={17}/>{translate(locale,key)}{key==="menu"&&unreadCount>0&&<span aria-label={`${unreadCount} unread notifications`} className="size-2 rounded-full bg-[var(--gold)]"/>}</Link>)}<LanguageSelector locale={locale} compact/></div></div></nav><nav aria-label="Main navigation" className="fixed inset-x-3 bottom-[max(10px,env(safe-area-inset-bottom))] z-40 mx-auto grid max-w-xl grid-cols-5 rounded-2xl border border-[var(--gold)] bg-[var(--deep)] p-1.5 text-white shadow-[0_12px_35px_rgba(7,61,54,.3)] md:hidden">{items.map(({href,key,Icon})=><Link key={href} href={href} aria-current={active(href)?"page":undefined} className={`relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition ${active(href)?"bg-[var(--gold)] text-[var(--deep)]":"text-white/80"}`}><Icon size={19}/>{translate(locale,key)}{key==="menu"&&unreadCount>0&&<span aria-label={`${unreadCount} unread notifications`} className="absolute right-3 top-2 size-2 rounded-full bg-[var(--gold)] ring-2 ring-[var(--deep)]"/>}</Link>)}</nav></>}
