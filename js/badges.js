// Original line-art rank badges: each tier adds a part.
const C="M60 92 L28 38 L48 44 L60 62 L72 44 L92 38 Z", G="M60 24 L68 38 L60 54 L52 38 Z",
  W1=["M30 40 L8 20 L20 52 L46 72 Z","M90 40 L112 20 L100 52 L74 72 Z"],
  W2=["M20 52 L2 40 L12 68 L40 80 Z","M100 52 L118 40 L108 68 L80 80 Z"],
  K="M46 22 L50 6 L56 17 L60 2 L64 17 L70 6 L74 22 Z",
  H=["M40 34 L28 4 L48 30 Z","M80 34 L92 4 L72 30 Z"];
const b=1, w=0; // filled with ink / with paper
const PARTS=[
  [[C,w]],
  [[C,w],[G,w]],
  [[W1[0],w],[W1[1],w],[C,w],[G,w]],
  [[W1[0],w],[W1[1],w],[C,b],[G,w]],
  [[W2[0],w],[W2[1],w],[W1[0],w],[W1[1],w],[C,b],[G,w]],
  [[W2[0],w],[W2[1],w],[W1[0],w],[W1[1],w],[C,b],[G,b]],
  [[W2[0],w],[W2[1],w],[W1[0],w],[W1[1],w],[K,w],[C,b],[G,b]],
  [[W2[0],w],[W2[1],w],[W1[0],b],[W1[1],b],[K,w],[C,b],[G,w]],
  [[H[0],b],[H[1],b],[W2[0],b],[W2[1],b],[W1[0],w],[W1[1],w],[K,w],[C,b],[G,w]],
  [[H[0],b],[H[1],b],[W2[0],b],[W2[1],b],[W1[0],b],[W1[1],b],[K,b],[C,b],[G,w]],
];
export function badge(t, size=200, inverted=false, label=''){
  const ink=inverted?'var(--paper)':'var(--ink)', paper=inverted?'var(--ink)':'var(--paper-2)';
  const g=PARTS[t].map(([d,f])=>`<path d="${d}" fill="${f?ink:paper}"></path>`).join('');
  return `<svg class="badge" width="${size}" height="${Math.round(size*.84)}" viewBox="0 0 120 100" role="img" aria-label="${label||'Rank badge'}"><g stroke="${ink}" stroke-width="2.6" stroke-linejoin="round">${g}</g></svg>`;
}
export const STAR='<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z"></path></svg>';
