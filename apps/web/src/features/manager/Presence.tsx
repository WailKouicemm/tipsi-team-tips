import type { DashboardMember } from '../../shared/types';

type Props = { members: DashboardMember[]; isSaving: boolean; onChange: (presentIds: string[]) => void };

export function Presence({ members, isSaving, onChange }: Props) {
  const presentIds = members.filter((member) => member.present).map((member) => member.id);

  function toggle(memberId: string, present: boolean) {
    onChange(present ? [...presentIds, memberId] : presentIds.filter((id) => id !== memberId));
  }

  return (
    <section className="card">
      <h2>Équipe présente</h2>
      {members
        .filter((member) => member.active || member.present)
        .map((member) => (
          <label key={member.id} className="checkbox">
            <input
              type="checkbox"
              checked={member.present}
              disabled={isSaving}
              onChange={(e) => toggle(member.id, e.target.checked)}
            />
            {member.displayName}
          </label>
        ))}
    </section>
  );
}
