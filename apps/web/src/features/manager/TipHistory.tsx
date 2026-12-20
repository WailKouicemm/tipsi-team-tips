import { useEffect, useState } from 'react';
import { apiFetch } from '../../shared/api';
import { errorLabel, timelineSteps } from '../../shared/labels';
import type { TipEvent } from '../../shared/types';

type Props = { tipId: string; timeZone: string; token: string };

export function TipHistory({ tipId, timeZone, token }: Props) {
  const [steps, setSteps] = useState<{ label: string; time: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ events: TipEvent[] }>(`/manager/tips/${encodeURIComponent(tipId)}/events`, { token })
      .then((timeline) => setSteps(timelineSteps(timeline.events, timeZone)))
      .catch((err) => setError(errorLabel(err)));
  }, [tipId, timeZone, token]);

  if (error) return <p className="error">{error}</p>;
  if (!steps) return <p className="muted">Chargement…</p>;

  return (
    <div className="history">
      <ol>
        {steps.map((step, index) => (
          <li key={index}>
            <span className="muted">{step.time}</span> {step.label}
          </li>
        ))}
      </ol>
    </div>
  );
}
