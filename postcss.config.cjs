module.exports = {
  plugins: {
    tailwindcss: {
      content: ['./index.html', './*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.ts'],
    },
  },
};
