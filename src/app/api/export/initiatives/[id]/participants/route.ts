// GET /api/export/initiatives/[id]/participants?format=xlsx|csv — who came to an action (P5-S16) [F5.4].
import { exportRoute, readWords, writeTable } from '@/features/export/handler'
import { ExportRefused, readFormat, readId } from '@/features/export/http'
import { participantsTable } from '@/features/export/model'
import { getExportedAction, getParticipants } from '@/features/export/queries'

export const maxDuration = 60

export const GET = exportRoute(
  'participants',
  (viewer) => viewer.isStaff || viewer.isAdmin,
  async (request, viewer, { params }: { params: Promise<{ id: string }> }) => {
    const id = readId((await params).id)
    const format = readFormat(request, ['xlsx', 'csv'])
    const action = await getExportedAction(id)
    if (!action) throw new ExportRefused(404, 'initiative_not_found')
    // As `private.can_curate_initiative` has it. RLS is wider: it shows the list to everybody who may scan at the door.
    const ofSchool = viewer.isStaff && viewer.schoolId === action.schoolId
    const curates = viewer.isAdmin || (ofSchool && (viewer.isSchoolAdmin || action.curators.includes(viewer.id)))
    if (!curates) throw new ExportRefused(403, 'forbidden')

    const [words, people] = await Promise.all([readWords(), getParticipants(id, action)])
    const label = words.t('export.filename.participants')
    return { format, label, bytes: await writeTable(participantsTable(people, words), label, format) }
  },
)
