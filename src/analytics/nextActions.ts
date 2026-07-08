export interface NextActionInput {
  dueCount: number
  reviewCapacity: number
  leechCount: number
  weakTopicTitle?: string
  sessionsToday: number
  streakCount: number
}

export interface NextAction {
  title: string
  detail: string
}

/** Rule-based "what should I do next", first matching rule wins. */
export function nextBestAction(input: NextActionInput): NextAction {
  if (input.dueCount > 1.2 * input.reviewCapacity) {
    return {
      title: 'Clear your review backlog',
      detail: `${input.dueCount} cards are waiting. New words pause until the pile shrinks.`,
    }
  }
  if (input.leechCount >= 5) {
    return {
      title: 'Rescue your stubborn words',
      detail: `${input.leechCount} words keep slipping. Check them in the library and give them a slow, careful pass.`,
    }
  }
  if (input.weakTopicTitle) {
    return {
      title: `Drill ${input.weakTopicTitle}`,
      detail: 'Accuracy on this topic is lagging. A focused session will fix it fastest.',
    }
  }
  if (input.sessionsToday === 0) {
    return {
      title: "Do today's session",
      detail:
        input.streakCount > 0
          ? `Day ${input.streakCount + 1} is one session away.`
          : 'A first session today starts the streak.',
    }
  }
  return {
    title: 'Learn a few more words',
    detail: 'Reviews are done. A short extra session banks new vocabulary for tomorrow.',
  }
}
