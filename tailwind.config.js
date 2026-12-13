/** @type {import('tailwindcss').Config} */
// Hệ thống Design Tokens cho phong cách Clean Fintech Emerald & Slate
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: "#059669",
          hover: "#047857",
          soft: "#ECFDF5",
        },
        finance: {
          income: "#059669",
          expense: "#E11D48",
          transfer: "#0284C7",
        },
        canvas: "#F8FAFC",
        surface: "#FFFFFF",
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          '"Inter"',
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};
