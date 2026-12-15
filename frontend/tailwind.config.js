export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        cream: {
          DEFAULT: "#FFF4E1",
          soft: "#FFFAF1",
          dim: "#F5E9D3"
        },
        mint: {
          DEFAULT: "#89D7B7",
          light: "#B7E8D3",
          dark: "#5FBE96"
        },
        teal: {
          DEFAULT: "#428475",
          light: "#5A9C8C",
          dark: "#356A5E"
        },
        forest: {
          DEFAULT: "#1A312C",
          light: "#264840",
          soft: "#22403A"
        }
      },
      fontFamily: {
        display: ["Space Grotesk", "sans-serif"],
        body: ["Inter", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"]
      },
      boxShadow: {
        card: "0 2px 10px rgba(26, 49, 44, 0.06)",
        soft: "0 8px 24px rgba(26, 49, 44, 0.08)",
        glow: "0 0 0 4px rgba(137, 215, 183, 0.25)"
      },
      borderRadius: {
        xl2: "1.25rem"
      },
      keyframes: {
        pulseSoft: {
          "0%, 100%": { opacity: 1, transform: "scale(1)" },
          "50%": { opacity: 0.6, transform: "scale(1.15)" }
        },
        ring: {
          "0%": { transform: "scale(0.9)", opacity: 0.9 },
          "100%": { transform: "scale(1.6)", opacity: 0 }
        },
        floatSlow: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-6px)" }
        }
      },
      animation: {
        pulseSoft: "pulseSoft 2.4s ease-in-out infinite",
        ring: "ring 1.8s ease-out infinite",
        floatSlow: "floatSlow 5s ease-in-out infinite"
      }
    }
  },
  plugins: []
};
