import { useEffect, useState } from 'react';

const historyLabels = {
  assigned: 'Seat assigned',
  reserved: 'Seat reserved',
  moved: 'Seat or shift changed',
  renewed: 'Membership renewed',
  updated: 'Assignment updated',
  released: 'Seat released',
  recorded: 'Membership period from a payment receipt',
};

function AssignmentDetails({ assignment, formatDate, amountLabel }) {
  const { branch, floor, seat, shift, validFrom, validUntil, feePaise } = assignment ?? {};
  const location = [branch, floor, seat && `Seat ${seat}`, shift].filter(Boolean).join(' · ');
  const term = validFrom && validUntil ? `${formatDate(validFrom)} – ${formatDate(validUntil)}` : '';
  return <span className="student-history-details">
    {location && <span>{location}</span>}
    {(term || feePaise != null) && <small>{[term, feePaise == null ? '' : amountLabel(feePaise)].filter(Boolean).join(' · ')}</small>}
  </span>;
}

export function StudentHistory({ studentId, request, formatDate, amountLabel }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    request(`owner/students/${studentId}/history`)
      .then((result) => { if (active) setData(result); })
      .catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [request, retry, studentId]);
  const details = { formatDate, amountLabel };

  return <section className="student-history" aria-labelledby="student-history-title">
    <h3 id="student-history-title">Seat & membership history</h3>
    {error ? <>
      <p className="portal-alert" role="alert">{error}</p>
      <button type="button" className="portal-secondary" onClick={() => { setError(''); setRetry((value) => value + 1); }}>Retry</button>
    </> : !data ? <p className="portal-muted" role="status">Loading history…</p> : <>
      {data.assignment && <div className="student-history-current">
        <strong>{data.assignment.state === 'vacated' ? 'Last assigned seat' : data.assignment.state === 'reserved' ? 'Current reservation' : 'Current assignment'}</strong>
        <AssignmentDetails assignment={data.assignment} {...details} />
      </div>}
      {data.timeline.length ? <ol>
        {data.timeline.map(({ _id, kind, date, previous, assignment }) => <li key={_id}>
          <div className="student-history-event"><strong>{historyLabels[kind]}</strong>
            {date && kind !== 'recorded' && <time dateTime={date}>{formatDate(date)}</time>}
          </div>
          <AssignmentDetails assignment={assignment ?? previous} {...details} />
          {assignment && previous && kind !== 'assigned' && <div className="student-history-previous">
            <span>Previous assignment</span><AssignmentDetails assignment={previous} {...details} />
          </div>}
        </li>)}
      </ol> : <p className="portal-muted">No earlier seat changes or membership periods on record.</p>}
    </>}
  </section>;
}
