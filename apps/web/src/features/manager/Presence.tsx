import type { DashboardMember } from '../../shared/types';

type Props = { members: DashboardMember[]; isSaving: boolean; onChange: (presentIds: string[]) => void };

export function Presence({ members, isSaving, onChange }: Props) {
  const presentIds = members.filter((member) => member.present).map((member) => member.id);
  const selectable = members.filter((member) => member.active || member.present);

  function toggle(member: DashboardMember) {
    onChange(member.present ? presentIds.filter((id) => id !== member.id) : [...presentIds, member.id]);
  }

  return (
    <section className="card">
      <h2>Qui travaille ce jour-là ?</h2>
      <p className="muted">{presentIds.length} présent(s) · touchez un prénom pour le cocher</p>
      <div className="chips">
        {selectable.map((member) => (
          <button
            key={member.id}
            className={member.present ? 'chip selected' : 'chip'}
            disabled={isSaving}
            aria-pressed={member.present}
            onClick={() => toggle(member)}
          >
            {member.present ? '✓ ' : ''}
            {member.displayName}
          </button>
        ))}
      </div>
    </section>
  );
}
