// Every clue sent to a player has this shape. The frontend renders:
//   heading (bold line) · display (big text, code block or option list) · helper (small text).
// format: 'text' | 'code' | 'options' | 'prompt'
export const clue = ({ heading, display, helper = '', format = 'text', options }) => ({
  heading,
  display,
  helper,
  format,
  ...(options ? { options } : {}),
});
