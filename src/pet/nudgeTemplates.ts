export const GENTLE_NUDGE_TEMPLATES = [
  "Take a deep breath! Ready to get back to what you planned today?",
  "Hey friend, quick water break? Whenever you're ready, your goal is right here.",
  "Notice you wandered off a bit — no worries at all! Let's take one small step forward.",
  "Pause, stretch your shoulders, and let's conquer that task together!",
  "Gentle reminder: your focus goal is waiting. You've got this!",
  "How about a 15-minute sprint on your main goal? I'll cheer you on!"
];

export function getRandomNudgeTemplate(): string {
  const index = Math.floor(Math.random() * GENTLE_NUDGE_TEMPLATES.length);
  return GENTLE_NUDGE_TEMPLATES[index];
}
