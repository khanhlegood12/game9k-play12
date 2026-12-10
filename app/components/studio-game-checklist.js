'use client';
import copy from '../../data/studio-game-checklist.json';
export default function StudioGameChecklist({lang}) {
 const t=copy[lang] || copy.en;
 return <details className="studio-game-checklist"><summary>{t.title}</summary><p>{t.note}</p><ul>{t.items.map(item=><li key={item}>{item}</li>)}</ul></details>;
}
