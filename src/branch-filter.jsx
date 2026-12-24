import './branch-filter.css';

export function BranchFilter({ value, onChange, options }) {
  return <label className="branch-filter">
    <span className="branch-filter-icon" aria-hidden="true" />
    <select aria-label="Branch Admin" value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  </label>;
}
