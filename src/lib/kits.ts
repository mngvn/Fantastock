/** Team colours: shirt, trim, and the text colour that reads on the shirt. */
export const KITS = [
  { name: 'Cobalt', shirt: '#1f3fd6', trim: '#ffd60a', text: '#ffffff' },
  { name: 'Scarlet', shirt: '#cf162b', trim: '#ffffff', text: '#ffffff' },
  { name: 'Forest', shirt: '#0b6b3a', trim: '#ffe14a', text: '#ffffff' },
  { name: 'Amber', shirt: '#ffb300', trim: '#16181d', text: '#16181d' },
  { name: 'Violet', shirt: '#5b2bbf', trim: '#ff9de2', text: '#ffffff' },
  { name: 'Sky', shirt: '#56c4ee', trim: '#0a2a66', text: '#16181d' },
  { name: 'Black', shirt: '#1b1d23', trim: '#ff5a1f', text: '#ffffff' },
  { name: 'Orange', shirt: '#ff7a2e', trim: '#15224f', text: '#16181d' },
  { name: 'Teal', shirt: '#00716a', trim: '#c9ff5c', text: '#ffffff' },
  { name: 'Pink', shirt: '#ff8db8', trim: '#5a0b35', text: '#16181d' },
  { name: 'Maroon', shirt: '#7a1230', trim: '#8fd3ff', text: '#ffffff' },
  { name: 'Lime', shirt: '#bfe02f', trim: '#20301a', text: '#16181d' },
] as const;

export const kitOf = (index: number) => KITS[index % KITS.length]!;
