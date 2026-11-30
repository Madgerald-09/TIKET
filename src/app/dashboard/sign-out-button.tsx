"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export default function SignOutButton() {
  const router = useRouter();
  return <button onClick={async()=>{await authClient.signOut();router.replace("/");router.refresh()}} className="rounded-lg border border-[#d8ded8] px-4 py-2 text-sm">Sign out</button>;
}
