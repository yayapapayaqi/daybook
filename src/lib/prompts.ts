import { fromKey } from './dates.ts'

/** One question a night. The same date always gets the same question, on every device. */
export const PROMPTS = [
  'What stayed with you today?',
  'What made you laugh today?',
  'Who did you think about today?',
  'What would you tell this morning’s version of you?',
  'What was the best ten minutes of today?',
  'What did you notice that nobody else did?',
  'What are you glad you did today?',
  'What took more out of you than it should have?',
  'What was small but good today?',
  'What did you learn, even something tiny?',
  'Where were you when you felt most like yourself?',
  'What are you looking forward to?',
  'What did you eat that was worth remembering?',
  'What conversation is still on your mind?',
  'What would you do again?',
  'What do you want to let go of tonight?',
  'What surprised you today?',
  'What did today sound like?',
  'Who made today easier?',
  'What would make tomorrow a little better?',
  'What did you finally get done?',
  'What would you put in a photo of today?',
  'What did you put off, and why?',
  'What felt like a win, however small?',
  'What did you want to say but didn’t?',
  'What was the weather like inside your head?',
  'What are you proud of today?',
  'What did you do just for you?',
  'What will you remember from today in a year?',
  'What moment would you replay?',
]

export function promptFor(date: string) {
  const d = fromKey(date)
  const n = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5)
  // Stepping by a number that shares no factor with the list's length visits every question before repeating.
  return PROMPTS[(n * 7) % PROMPTS.length]
}
