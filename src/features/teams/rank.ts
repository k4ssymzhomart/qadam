// «Кого ищут» for one student (P4-S8): the calls that need what this student can do come first.
import { rolePreset, type RolePreset } from './roles'

/** What students write under «Навыки», in the three languages */
const SKILLS_OF: Record<RolePreset, RegExp> = {
  designer: /дизайн|design|figma|photoshop|canva|иллюстрац|рисова|сурет|графическ|(?:^|[^a-z])u[ix](?:[^a-z]|$)/i,
  developer:
    /разработ|программ|бағдарлама|develop|programm|coding|кодинг|python|java|c\+\+|c#|html|css|react|flutter|arduino|веб|web/i,
  analyst: /анали|талдау|analy|excel|sql|статисти|statisti|данны|data/i,
  researcher: /исследов|зертте|research|научн|ғылыми/i,
  speaker: /спикер|выступ|презентац|дебат|оратор|шешен|speak|present|debat|питч|pitch/i,
  editor: /монтаж|видео|бейне|editing|video|capcut|premiere|davinci/i,
}

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}+#]+/gu) ?? []
/** «электроника» and «электронщик», but not «консультант» and «конструктор» */
function alike(a: string, b: string): boolean {
  if (a === b) return a.length > 1
  const length = Math.min(a.length, b.length)
  let same = 0
  while (same < length && a[same] === b[same]) same++
  return same >= 4 && same >= length * 0.6
}

function suits(title: string, skills: readonly string[]): boolean {
  const preset = rolePreset(title)
  if (preset) return skills.some((skill) => SKILLS_OF[preset].test(skill))
  const wanted = words(title)
  return skills.some((skill) => words(skill).some((word) => wanted.some((other) => alike(word, other))))
}

/** Without my own teams; calls that fit equally well keep the order they came in. */
export function rankTeamCalls<T extends { id: string; roles: readonly { title: string }[] }>(
  calls: readonly T[],
  skills: readonly string[],
  myTeamIds: readonly string[] = [],
): T[] {
  return calls
    .filter((call) => !myTeamIds.includes(call.id))
    .map((call) => ({ call, fitting: call.roles.filter((role) => suits(role.title, skills)).length }))
    .sort((a, b) => b.fitting - a.fitting)
    .map(({ call }) => call)
}
