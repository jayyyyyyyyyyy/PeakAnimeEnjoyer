export interface PushMessage {
  title: string
  body: string
  url: string
}

export function isPushEndpoint(value: unknown): value is string
export function parsePushSubscription(
  input: unknown
): { endpoint: string; p256dh: string; auth: string } | null
export function getPushMessage(input: {
  event: string
  clubName: string
  clubSlug: string
  animeTitle: string | null
}): PushMessage | null
