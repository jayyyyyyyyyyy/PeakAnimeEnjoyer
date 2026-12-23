import { redirect } from "next/navigation"

// The old debug dashboard showed raw account data; My Clubs is the home page.
export default function DashboardPage() {
  redirect("/my-clubs")
}
