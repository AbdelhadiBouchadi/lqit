// Tailwind v4 through PostCSS (docs/09-versions.md pins @tailwindcss/postcss).
// create-next-app 16.4 scaffolds the Turbopack-only loader instead; PostCSS works for every bundler and tool.
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
