export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: { extend: {
    fontFamily: { sans: ["Inter", "system-ui", "sans-serif"] },
    colors: { bg: "#101116", bg2: "#14151C", surface: "#191A22", elevated: "#22232D",
      accent: "#8B7CFF", accent2: "#B7AFFF", ink: "#F5F5FA", muted: "#A4A5B5", line: "#2A2B36" }
  } }
};
