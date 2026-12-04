// PostCSS rather than the Turbopack-only loader create-next-app 16.4 scaffolds: it works with every bundler and tool
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
