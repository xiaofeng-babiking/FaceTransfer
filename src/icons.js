const icons={
  help:'M9.2 9a3 3 0 1 1 4.5 2.6C12.4 12.3 12 13 12 14m0 3h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  info:'M12 16v-5m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  download:'M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  down:'m6 9 6 6 6-6',
  photo:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm-2 14 5-5 5 5 3-3 5 5M16 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  undo:'M9 5 3 11l6 6M4 11h10q6 0 6 6v2',redo:'M15 5l6 6-6 6m5-6H10q-6 0-6 6v2',
  reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',single:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  expand:'M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4',
  shrink:'M4 8h4V4m8 0v4h4M4 16h4v4m8 0v-4h4',
  move:'M12 2v20M8 6l4-4 4 4M8 18l4 4 4-4M2 12h20M6 8l-4 4 4 4m12-8 4 4-4 4',
  arrow:'M4 12h16m-6-6 6 6-6 6',x:'M6 6l12 12M6 18 18 6',
  upload:'M12 15V3M6 9l6-6 6 6M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  lock:'M8 10V7a4 4 0 0 1 8 0v3M7 10h10q2 0 2 2v7q0 2-2 2H7q-2 0-2-2v-7q0-2 2-2ZM12 14v3',
  code:'M7 6l-5 6 5 6m10-12 5 6-5 6m-3-15-4 18',
  layers:'M2 7 12 2l10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5'
}
export const icon=name=>`<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8" aria-hidden="true"><path d="${icons[name]}"/></svg>`
const moods={
  放松:'M10 13v1m10-1v1M11 20h8',
  喜:'M8 14q2-3 4 0m6 0q2-3 4 0M10 18q5 6 10 0',
  怒:'M8 10l4 2m6 0 4-2M11 14v1m8-1v1M11 21q4-4 8 0',
  哀:'M8 11q3 0 4-2m6 0q1 2 4 2m-12 3v1m10-1v1M10 22q5-6 10 0',
  乐:'M8 13q2-4 4 0m6 0q2-4 4 0M8 17h14q-1 6-7 6t-7-6Z'
}
export const mood=name=>`<svg viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.85" aria-hidden="true"><circle cx="15" cy="15" r="12.5"/><path d="${moods[name]}"/></svg>`
