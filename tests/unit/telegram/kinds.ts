// One notification of every kind as the database and the jobs write it, and what the Russian message has to say.
export const START = '2026-12-19T05:00:00+00:00' // Saturday 10:00 in Almaty, as PostgreSQL writes it into jsonb
const action = { initiative_id: 'i1', title: 'Субботник', starts_at: START }
const work = { work_id: 'w1', title: 'Качество воды' }

export type Example = { payload: Record<string, unknown>; link: string | null; text: string | RegExp }
export const EXAMPLES: Record<string, Example> = {
  'initiative.new': {
    payload: action,
    link: '/volunteer/i1',
    text: 'Новая акция: «Субботник», сб, 19 дек., 10:00.',
  },
  'team.recruiting': {
    payload: { team_id: 't1', team: 'Eco Coders', role: 'Дизайнер' },
    link: '/teams/t1',
    text: 'В команду «Eco Coders» нужен дизайнер.',
  },
  'hackathon.registration_open': {
    payload: { hackathon_id: 'h1', title: 'BINOM Hack' },
    link: '/hackathons/h1',
    text: 'Открыта регистрация на хакатон «BINOM Hack».',
  },
  'signup.registered': {
    payload: { ...action, location: 'Парк', position: null },
    link: '/volunteer/i1',
    text: 'Ты в списке: «Субботник», сб, 19 дек., 10:00.',
  },
  'signup.waitlisted': {
    payload: { ...action, location: null, position: 2 },
    link: '/volunteer/i1',
    text: 'Ты в листе ожидания «Субботник». Место в очереди: 2.',
  },
  'signup.promoted': {
    payload: action,
    link: '/volunteer/i1',
    text: 'Место освободилось — ты в списке «Субботник».',
  },
  'initiative.changed': {
    payload: { ...action, ends_at: '2026-12-19T08:00:00+00:00', location: 'Парк', changed: ['location'] },
    link: '/volunteer/i1',
    text: '«Субботник» перенесли: новое место — Парк.',
  },
  'initiative.cancelled': {
    payload: { ...action, reason: 'Сильный мороз.' },
    link: '/volunteer/i1',
    text: '«Субботник» отменили: Сильный мороз.',
  },
  'initiative.approved': {
    payload: { ...action, name: 'Гульнара Сериковна' },
    link: '/volunteer/i1',
    text: 'Твою акцию «Субботник» одобрили. Куратор: Гульнара Сериковна.',
  },
  'initiative.returned': {
    payload: { ...action, reason: 'Мало деталей' },
    link: '/volunteer/i1',
    text: 'Учитель вернул «Субботник»: Мало деталей.',
  },
  'initiative.reminder': {
    payload: { ...action, location: 'Парк', window: 'day_before' },
    link: '/me/qr',
    text: 'Напоминание: «Субботник», 19 декабря, 10:00, Парк.',
  },
  'work.reviewed': {
    payload: { ...work, grade: 4 },
    link: '/projects/w1',
    text: 'Работа «Качество воды» проверена.',
  },
  'work.needs_revision': {
    payload: { ...work, grade: null },
    link: '/projects/w1',
    text: 'Работа «Качество воды»: нужна доработка.',
  },
  'work.hidden': {
    payload: { ...work, reason: 'Чужие фотографии' },
    link: '/projects/w1',
    text: 'Работу «Качество воды» скрыли: Чужие фотографии.',
  },
  'team.application_new': {
    payload: { team_id: 't1', team: 'Eco Coders', application_id: 'p1', role: 'Дизайнер' },
    link: '/teams/t1',
    text: 'Новая заявка в «Eco Coders»: Дизайнер.',
  },
  'team.application_decided': {
    payload: { team_id: 't1', team: 'Eco Coders', status: 'accepted' },
    link: '/teams/t1',
    text: 'Тебя приняли в команду «Eco Coders».',
  },
  'hackathon.registered': {
    payload: { hackathon_id: 'h1', title: 'BINOM Hack', team: 'Eco Coders' },
    link: '/hackathons/h1',
    text: 'Команда «Eco Coders» зарегистрирована на «BINOM Hack».',
  },
  'certificate.issued': {
    payload: { code: 'QDM-G2VA-XETJ', title: 'Субботник', kind: 'volunteer_hours', hours: 2.5 },
    link: '/me/certificates',
    text: 'Учитель подтвердил участие: +2,5 ч за «Субботник».',
  },
  'certificate.revoked': {
    payload: { code: 'QDM-G2VA-XETJ', title: 'Субботник' },
    link: '/me/certificates',
    text: 'Грамота «Субботник» отозвана.',
  },
  'coupon.issued': {
    payload: { campaign_id: 'c1', title: 'Запуск' },
    link: '/me/coupon',
    text: 'Купон в буфет готов. Покажи QR волонтёру.',
  },
  'coordinator.granted': {
    payload: { scope: 'initiative', scope_id: 'i1', title: 'Субботник', expires_at: '2026-12-20T18:59:00Z' },
    link: '/scan',
    text: 'Ты координатор «Субботник» до 20 декабря, 23:59.',
  },
  // `school` is added by the fan-out
  'membership.verified': {
    payload: { school: 'BINOM School' },
    link: '/home',
    text: 'Школа подтвердила, что ты в ней учишься: BINOM School.',
  },
  'consent.recorded': {
    payload: {},
    link: '/me/settings?section=privacy',
    text: 'Согласие родителей отмечено. Включить показ для комиссий?',
  },
  'telegram.linked': { payload: {}, link: '/me/settings', text: 'Telegram связан. Уведомления будут приходить сюда.' },
  'teacher.verification_requested': {
    payload: { user_id: 'u1', name: 'Гульнара Сериковна' },
    link: '/teacher/school?view=teachers',
    text: 'Новый учитель ждёт подтверждения: Гульнара Сериковна.',
  },
  'teacher.verified': {
    payload: { status: 'verified', reason: null },
    link: '/teacher',
    text: 'Аккаунт подтверждён. Можно создавать акции и проверять работы.',
  },
  'teacher.status_changed': {
    payload: { status: 'rejected', reason: 'Нет в списке школы' },
    link: '/teacher',
    text: 'Школа не подтвердила аккаунт: Нет в списке школы',
  },
  'role.changed': { payload: { role: 'school_admin' }, link: '/teacher', text: 'Вам открыты права завуча.' },
  'work.submitted': {
    payload: { ...work, type: 'research' },
    link: '/teacher/reviews/w1',
    text: 'Новая работа на проверку: «Качество воды».',
  },
  'review.overdue': { payload: { count: 4, days: 3 }, link: '/teacher/reviews', text: /дольше 3 дней: 4\.$/ },
  'confirm.pending': {
    payload: { initiative_id: 'i1', title: 'Субботник', days: 2 },
    link: '/teacher/initiatives/i1',
    text: '«Субботник» прошла — подтвердите участников.',
  },
  'proposal.pending': {
    payload: { count: 2 },
    link: '/teacher/initiatives?seg=pending',
    text: 'Предложения учеников ждут решения: 2.',
  },
  'initiative.proposed': {
    payload: action,
    link: '/teacher/initiatives?seg=pending',
    text: 'Ученик предложил «Субботник». Проверьте и решите.',
  },
  'membership.requested': {
    payload: { count: 4 },
    link: '/teacher/school?view=students',
    text: 'Ученики ждут подтверждения школы: 4.',
  },
  'consent.requested': {
    payload: { count: 1 },
    link: '/teacher/school?view=students',
    text: 'Просят отметить согласие родителей: 1.',
  },
  'report.new': {
    payload: { report_id: 'r1', target_type: 'work', target_id: 'w1', reason: 'personal_data' },
    link: '/teacher/school?view=reports',
    text: /^Новая жалоба: \S.+\.$/,
  },
}
