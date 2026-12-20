import { useState, type FormEvent } from 'react';
import type { DashboardMember } from '../../shared/types';

type Props = {
  members: DashboardMember[];
  onAdd: (displayName: string) => Promise<void>;
  onSetActive: (memberId: string, active: boolean) => Promise<void>;
};

export function Team({ members, onAdd, onSetActive }: Props) {
  const [newName, setNewName] = useState('');

  async function add(event: FormEvent) {
    event.preventDefault();
    await onAdd(newName.trim());
    setNewName('');
  }

  return (
    <details className="card">
      <summary>Gérer l’équipe ({members.filter((member) => member.active).length} membres)</summary>
      <table>
        <tbody>
          {members.map((member) => (
            <tr key={member.id}>
              <td className={member.active ? '' : 'muted'}>{member.displayName}</td>
              <td className="amount">
                <button onClick={() => onSetActive(member.id, !member.active)}>
                  {member.active ? 'Retirer de l’équipe' : 'Réintégrer'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form className="row" onSubmit={add}>
        <input
          aria-label="Prénom du nouveau membre"
          placeholder="Prénom"
          maxLength={50}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit" disabled={!newName.trim()}>
          Ajouter
        </button>
      </form>
    </details>
  );
}
