import { Dices, Star, ThumbsUp, Trophy, Tv } from "lucide-react"

/** The season phases as users see them: landing page and empty club home. */
export const SEASON_STEPS = [
  { icon: Dices, title: "Propose", body: "Everyone secretly picks an anime." },
  { icon: Trophy, title: "Challenge", body: "A challenge decides the winner." },
  { icon: ThumbsUp, title: "Interest vote", body: "Say how hyped you are." },
  { icon: Tv, title: "Watch", body: "Track episodes with the club." },
  { icon: Star, title: "Review", body: "Rate it and reveal together." },
] as const
