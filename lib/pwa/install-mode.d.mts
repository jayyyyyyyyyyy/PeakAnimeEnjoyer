export type InstallMode = "installed" | "prompt" | "ios" | "manual"

export function getInstallMode(browser: {
  isStandalone: boolean
  canPrompt: boolean
  userAgent: string
  maxTouchPoints: number
}): InstallMode
