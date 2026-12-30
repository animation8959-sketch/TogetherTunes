import type { Config } from 'tailwindcss';

/**
 * STRICTLY pixel-sampled from Renvy Romantic Music App Showcase-1.png
 * Palette: Deep Teal, Ivory, Coral, Dusty Purple, Sage Green, Ochre (+ Warm Plum ink).
 * Do NOT introduce off-palette blues, slates, indigos, or neons.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        teal: {
          DEFAULT: '#115155', // Deep Teal swatch
          deep: '#04464C',    // Now Playing background
          card: '#04525A',    // Elevated dark teal card
          cta: '#033A43',     // Deep button CTA
          header: '#20454C',  // Showcase header teal
          mist: '#7F9390',    // Muted teal tint
        },
        ivory: {
          DEFAULT: '#F7ECDF', // Ivory swatch (main canvas)
          card: '#FCF6EE',    // Elevated ivory paper card
          line: '#E6D7C4',    // Warm paper hairline
          dim: '#E3D8D8',     // Soft warm wash
        },
        coral: {
          DEFAULT: '#E57164', // Coral swatch
          deep: '#DC655A',    // Envelope coral
          soft: '#F5DDD8',    // Soft coral pill wash
        },
        purple: {
          DEFAULT: '#8D77A0', // Dusty Purple swatch
          soft: '#CEC2D3',    // Memories page background wash
          wash: '#E3D8D8',    // Memories lower blush tint
          deep: '#6C5687',    // Darker dusty purple accent
        },
        sage: {
          DEFAULT: '#95AB8A', // Sage Green swatch
          soft: '#C5D0B0',    // Live Together badge background
          deep: '#4F6546',    // Accessible text on sage-soft
        },
        ochre: {
          DEFAULT: '#DEA160', // Ochre swatch
          bright: '#FAD28F',  // Now Playing progress highlight
          soft: '#F5E4CA',    // Soft ochre wash
          deep: '#8E5F29',    // Accessible dark ochre text
        },
        ink: {
          DEFAULT: '#31292C', // Warm plum-charcoal body ink
          seal: '#4B2B28',    // Deep wax-seal brown ink
          muted: '#6D6264',   // Muted warm plum-gray caption
        },
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 10px 30px -12px rgba(49, 41, 44, 0.14)',
        polaroid: '0 18px 40px -14px rgba(49, 41, 44, 0.24)',
        glow: '0 12px 32px -8px rgba(222, 161, 96, 0.35)',
      },
      borderRadius: {
        '4xl': '28px',
      },
    },
  },
  plugins: [],
} satisfies Config;
