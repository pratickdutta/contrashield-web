export const parts = [
  { id: 'kabuto', ja: '兜', name: 'Kabuto', en: 'helmet', title: 'What must always be true?', text: 'This is the rule. Nothing else matters if it is wrong.' },
  { id: 'menpo', ja: '面頬', name: 'Menpō', en: 'face guard', title: 'Who can call?', text: 'Many accounts take part, not only the friendly ones.' },
  { id: 'do', ja: '胴', name: 'Dō', en: 'body armour', title: 'What does the contract store?', text: 'Balances, supply and permissions. The rule is checked against them.' },
  { id: 'sode', ja: '袖', name: 'Sode', en: 'shoulder guards', title: 'Which values sit at the edge?', text: 'Small amounts, spending past a limit, the same account twice.' },
  { id: 'yari', ja: '槍', name: 'Yari', en: 'spear', title: 'How is the rule attacked?', text: 'With random calls in random order, until the rule breaks or the run ends.' },
] as const
export type PartId = (typeof parts)[number]['id']
