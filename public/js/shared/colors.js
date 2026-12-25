/* Colour names → hex, shared by the local interpreter and the server-side sanitiser. */
export const COLOR_NAMES = {
  black: '#1b1b20', white: '#f4f4fa', grey: '#8c8f9c', gray: '#8c8f9c', silver: '#c4c9d6', red: '#c43c48', crimson: '#a8283a', burgundy: '#6e1f2e', maroon: '#6e1f2e',
  pink: '#f06aa8', 'hot pink': '#ff3d94', 'light pink': '#f7b6c6', rose: '#e8788f', magenta: '#d4379a', orange: '#f08a3c', ginger: '#c8782a', yellow: '#f2d04a',
  gold: '#e0b84a', blonde: '#e8c46a', blond: '#e8c46a', green: '#4caf6a', mint: '#8fe0b8', lime: '#9ad84a', olive: '#6b7a3a', teal: '#2fb5ac', turquoise: '#3ac9c0', cyan: '#4ad0e8',
  blue: '#2a6adf', 'light blue': '#7ab8f0', 'sky blue': '#7ab8f0', navy: '#1f2f6a', 'dark blue': '#1f2f6a', purple: '#7a4ae0', violet: '#8a5cf0', lavender: '#b8a0f0', lilac: '#c8a8e8',
  brown: '#6b4429', 'dark brown': '#3a2a22', 'light brown': '#9a6a42', chestnut: '#7a3a22', beige: '#e8d4b8', cream: '#f2e8d8', tan: '#c8a078', khaki: '#b8a878',
  denim: '#3b5b8f', charcoal: '#3a3d4a', platinum: '#e8e8f0', 'pastel pink': '#f7c8d8', 'pastel blue': '#b8d4f2', 'pastel purple': '#d4c0f0',
};
/** longest names first so "light blue" wins over "blue" */
export const COLOR_KEYS = Object.keys(COLOR_NAMES).sort((a, b) => b.length - a.length);
export const colorFromWord = (w) => COLOR_NAMES[String(w || '').toLowerCase().trim()] || null;
