/*!
 * Copyright (c) 2024 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

// Cursor and presence color of a user (6-digit hex, as y-prosemirror requires)
const COLORS = [
  '#e6194b',
  '#3cb44b',
  '#4363d8',
  '#f58231',
  '#911eb4',
  '#42a5a5',
  '#c71585',
  '#808000',
  '#9a6324',
  '#000075',
];

export const getUserColor = (userId) => {
  let sum = 0;

  for (let i = 0; i < userId.length; i += 1) {
    sum = (sum * 31 + userId.charCodeAt(i)) % 1000003;
  }

  return COLORS[sum % COLORS.length];
};

export default getUserColor;
