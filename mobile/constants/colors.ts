/**
 * Semantic design tokens for the mobile app.
 *
 * These tokens mirror the naming conventions used in web artifacts (index.css)
 * so that multi-artifact projects share a cohesive visual identity.
 *
 * Replace the placeholder values below with values that match the project's
 * brand. If a sibling web artifact exists, read its index.css and convert the
 * HSL values to hex so both artifacts use the same palette.
 *
 * To add dark mode, add a `dark` key with the same token names.
 * The useColors() hook will automatically pick it up.
 */

const colors = {
  light: {
    // Legacy aliases (kept for backward compatibility)
    text: '#11202a',
    tint: '#f05a47',

    // Core surfaces
    background: '#f8f6f2',
    foreground: '#11202a',

    // Cards / elevated surfaces
    card: '#ffffff',
    cardForeground: '#11202a',

    // Primary action color (buttons, links, active states)
    primary: '#f05a47',
    primaryForeground: '#ffffff',

    // Secondary / less-emphasis interactive surfaces
    secondary: '#ede8df',
    secondaryForeground: '#11202a',

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: '#f1eee8',
    mutedForeground: '#7b817f',

    // Accent highlights (badges, selected items, focus rings)
    accent: '#d7e4df',
    accentForeground: '#11202a',

    // Destructive actions (delete, error states)
    destructive: '#ef4444',
    destructiveForeground: '#ffffff',

    // Subtle hairline dividers and input lines
    border: '#e5ded4',
    input: '#e5ded4',

    // Canvas background behind curved surfaces & bottom tab/footer
    canvas: '#E6E1D7',
    canvasBackground: '#E6E1D7',
  },

  dark: {
    text: '#f7f3ec',
    tint: '#ff806c',
    background: '#15232a',
    foreground: '#f7f3ec',
    card: '#1d3038',
    cardForeground: '#f7f3ec',
    primary: '#ff806c',
    primaryForeground: '#15232a',
    secondary: '#263a40',
    secondaryForeground: '#f7f3ec',
    muted: '#21343a',
    mutedForeground: '#a9b6b2',
    accent: '#36504b',
    accentForeground: '#f7f3ec',
    destructive: '#ff746d',
    destructiveForeground: '#15232a',
    border: '#30444a',
    input: '#30444a',

    // Canvas background behind curved surfaces & bottom tab/footer
    canvas: '#0D161C',
    canvasBackground: '#0D161C',
  },

  // Border radius (in px). Sync from the sibling web artifact's --radius
  // CSS variable. This value applies to cards, buttons, inputs, and modals.
  radius: 18,
};

export default colors;
