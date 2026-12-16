export function matchTerms(glossary,step){
  const message=[step.title,step.text,step.rule,step.formula,step.win,step.goal,step.details].filter(Boolean).join(' ').toLowerCase()
  const priority=[step.title,step.formula].join(' ').toLowerCase()
  const matches=(title,text)=>title.toLowerCase().split(' · ').some(term=>text.includes(term))
  return glossary.filter(([title])=>matches(title,message))
    .sort(([a],[b])=>Number(matches(b,priority))-Number(matches(a,priority)))
}
