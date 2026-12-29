"use client"

import { useState } from "react"
import type { ComponentProps, ReactNode } from "react"
import { CircleAlert, CircleCheck, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const inputClass =
  "h-14 rounded-2xl border-white/10 bg-zinc-900/70 pl-12 text-base text-white placeholder:text-zinc-500 shadow-inner transition-all duration-300 focus-visible:border-pink-500 focus-visible:bg-zinc-900 focus-visible:ring-pink-500/20"

const iconClass =
  "pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"

type FieldProps = Omit<ComponentProps<typeof Input>, "type" | "className">

export function EmailField(props: FieldProps) {
  return (
    <div className="relative">
      <Mail className={iconClass} />
      <Input
        type="email"
        name="email"
        placeholder="Email"
        aria-label="Email"
        autoComplete="email"
        className={`${inputClass} pr-5`}
        {...props}
      />
    </div>
  )
}

export function PasswordField({ placeholder = "Password", ...props }: FieldProps) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative">
      <Lock className={iconClass} />
      <Input
        type={visible ? "text" : "password"}
        name="password"
        placeholder={placeholder}
        aria-label={placeholder}
        className={`${inputClass} pr-14`}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-zinc-500 transition-colors hover:text-zinc-300"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <Button
      type="submit"
      disabled={pending}
      className="h-14 w-full rounded-2xl bg-gradient-to-r from-pink-500 to-fuchsia-500 text-base font-semibold text-white transition-all duration-300 hover:scale-[1.01] hover:shadow-[0_0_50px_rgba(236,72,153,.45)] active:scale-[0.99]"
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </Button>
  )
}

export interface AuthNotice {
  tone: "error" | "success"
  text: string
}

export function NoticeBox({ notice }: { notice: AuthNotice | null }) {
  if (!notice) return null
  const isError = notice.tone === "error"
  const Icon = isError ? CircleAlert : CircleCheck

  return (
    <p
      role={isError ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm leading-6 ${
        isError
          ? "border-red-400/30 bg-red-500/10 text-red-200"
          : "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
      }`}
    >
      <Icon className="mt-1 h-4 w-4 shrink-0" />
      {notice.text}
    </p>
  )
}
