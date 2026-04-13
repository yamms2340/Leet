export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {},
  },
  corePlugins: {
    preflight: false, // CRITICAL: Stop Tailwind from destroying LeetCode's native styles
  },
  plugins: [],
}
