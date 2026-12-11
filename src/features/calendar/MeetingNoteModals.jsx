import { useState } from 'react'
import { FormModal, fromLocalInput, toLocalInput } from '../crm/ui'
import { calendarApi } from './calendarApi'

/** Add notes / Add follow-up for a linked meeting. which: 'notes' | 'followUp' | null. */
export function MeetingNoteModals({ which, meeting, onClose, onDone }) {
  const notesOpen = which === 'notes'
  const followOpen = which === 'followUp'
  // Tomorrow 9:00, fixed when the modals mount.
  const [dueIso] = useState(() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d.toISOString() })
  return (
    <>
      <FormModal
        open={notesOpen}
        title="Meeting notes"
        subtitle={meeting ? `${meeting.title} · saved to the record's timeline (not sent to Google)` : null}
        size="md"
        sections={[{ fields: [{ name: 'text', label: 'Notes *', type: 'textarea', required: true, span: 2 }] }]}
        initial={{ text: '' }}
        submitLabel="Save notes"
        onClose={onClose}
        onSubmit={async (v) => { await calendarApi.meetingNotes(meeting.id, v.text); onDone('Notes added to the timeline') }}
      />
      <FormModal
        open={followOpen}
        title="Follow-up task"
        subtitle={meeting ? `From ${meeting.title} · assigned to you` : null}
        size="md"
        sections={[{ fields: [
          { name: 'title', label: 'What needs doing *', required: true, span: 2 },
          { name: 'dueAt', label: 'Due *', type: 'datetime', required: true },
        ] }]}
        initial={{ title: '', dueAt: toLocalInput(dueIso) }}
        submitLabel="Add task"
        onClose={onClose}
        onSubmit={async (v) => { await calendarApi.meetingFollowUp(meeting.id, v.title, fromLocalInput(v.dueAt)); onDone('Follow-up task added') }}
      />
    </>
  )
}
