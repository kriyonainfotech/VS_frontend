const paths = {
  add: 'M12 5v14M5 12h14',
  arrow: 'M5 12h14m-5-5 5 5-5 5',
  branch: 'M3 21h18M5 21V5h10v16m0-11h4v11M8 8h4m-4 4h4m-4 4h4',
  close: 'm6 6 12 12M18 6 6 18',
  delete: 'M4 7h16m-11 0V4h6v3M6 7l1 13h10l1-13m-8 4v5m4-5v5',
  edit: 'm15 5 4 4M5 19l1-4L17 4l3 3L9 18z',
  eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6zm13 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0z',
  eyeOff: 'm4 4 16 16M9 6.5a11 11 0 0 1 3-.5c6.5 0 10 6 10 6a14 14 0 0 1-3 3.5M6.3 7.8A17 17 0 0 0 2 12s3.5 6 10 6a11 11 0 0 0 4.2-.8',
  import: 'M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4',
  menu: 'M4 6h16M4 12h16M4 18h16',
  photo: 'M4 3h16v18H4zM15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM7 18a5 4 0 0 1 10 0',
  identity: 'M2 5h20v14H2zM10 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM5 16a3 2.5 0 0 1 6 0M14 10h5m-5 4h4',
  invite: 'M3 6h18v12H3zM3 7l9 6 9-6',
  key: 'M16 3a5 5 0 0 0-4.6 7L4 17.4V21h3.6l1.7-1.7v-2h2v-2l2.7-2.7A5 5 0 1 0 16 3zm1.5 5a.5.5 0 1 1-1 0 .5.5 0 0 1 1 0z',
  search: 'M15.5 15.5 20 20m-2.5-9a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z',
  seat: 'M7 13V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v7M5 13h14v4H5zm2 4v3m10-3v3',
  print: 'M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7zM17 11h.01',
  spreadsheet: 'M5 3h10l4 4v14H5zM15 3v4h4M8 11h8v7H8zM12 11v7M8 14.5h8',
};

export function ActionIcon({ name }) {
  return <svg aria-hidden="true" className="portal-action-icon" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
