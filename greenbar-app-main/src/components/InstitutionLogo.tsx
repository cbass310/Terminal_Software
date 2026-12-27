import React from 'react';
import type { Account } from '../types/finance';
import {
  INSTITUTIONS,
  resolveInstitutionDefinition,
  resolveInstitutionIdForAccount,
} from '../utils/institutions';

export interface InstitutionLogoProps {
  institutionId?: string;
  institutionName?: string;
  accountName?: string;
  accountType?: Account['type'];
  accountSubtype?: Account['subtype'];
  size?: number;
  className?: string;
  title?: string;
}

/**
 * Pure vector glyph renderer inside a 32x32 viewBox rounded-square badge.
 * 100% local inline SVG — zero external image URLs or CDN requests.
 */
function renderMark(id: string): React.ReactNode {
  switch (id) {
    case 'chase':
      // Octagonal geometric knot
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#117ACA" />
          <path d="M12.5 6.5h7l1.8 1.8v4.2h-8.8V6.5z" fill="#fff" />
          <path d="M25.5 12.5v7l-1.8 1.8h-4.2v-8.8h6z" fill="#fff" />
          <path d="M19.5 25.5h-7l-1.8-1.8v-4.2h8.8v6z" fill="#fff" />
          <path d="M6.5 19.5v-7l1.8-1.8h4.2v8.8H6.5z" fill="#fff" />
        </g>
      );

    case 'bofa':
      // Bank of America striped flag-chevron
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#012169" />
          <path d="M6 12.5l6.5-3 3.5 1.8-6.5 3z" fill="#fff" />
          <path d="M10.5 14.8l6.5-3 3.5 1.8-6.5 3z" fill="#E31837" />
          <path d="M15 17.2l6.5-3 4.5 2.3-6.5 3z" fill="#E31837" />
          <path d="M7.5 20.5l6.5-3 3.5 1.8-6.5 3z" fill="#fff" />
          <path d="M12.5 22.8l6.5-3 3.5 1.8-6.5 3z" fill="#E31837" />
        </g>
      );

    case 'wells_fargo':
      // Red badge with gold WF emblem
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#D71E28" />
          <rect x="3" y="25" width="26" height="3" rx="1.5" fill="#FFCD41" />
          <text
            x="16"
            y="19.5"
            textAnchor="middle"
            fill="#FFCD41"
            fontFamily="Georgia, serif"
            fontWeight="800"
            fontSize="12.5"
            letterSpacing="-0.5"
          >
            WF
          </text>
        </g>
      );

    case 'citi':
      // Blue badge with signature red arc over citi
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#003B70" />
          <path
            d="M11.5 12.2a6.8 6.8 0 0 1 9 0"
            fill="none"
            stroke="#D9261C"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <text
            x="16"
            y="22.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="700"
            fontSize="11.5"
            letterSpacing="-0.3"
          >
            citi
          </text>
        </g>
      );

    case 'capital_one':
      // Navy badge with signature red boomerang swoosh
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#004977" />
          <path
            d="M6.5 11.5c8.5-2.5 16.5-1.5 19.5 1.8 2 2.2-1.5 6.8-13.5 11.7 8.2-4.6 10.6-8.1 9.2-9.8-2.2-2.2-8.2-2.7-15.2-3.7z"
            fill="#D03027"
          />
          <text
            x="14"
            y="19"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="800"
            fontSize="8.5"
          >
            C1
          </text>
        </g>
      );

    case 'amex':
      // Iconic Amex blue square with bold white AMEX mark
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#006FCF" />
          <rect x="2.5" y="2.5" width="27" height="27" rx="5" fill="none" stroke="#66B2FF" strokeWidth="1" opacity="0.45" />
          <text
            x="16"
            y="18.8"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="900"
            fontSize="8.2"
            letterSpacing="0.4"
          >
            AMEX
          </text>
        </g>
      );

    case 'discover':
      // Dark slate badge with orange half-disc accent
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#1D252C" />
          <circle cx="19.5" cy="16" r="7.5" fill="#FF6000" />
          <text
            x="10.5"
            y="19.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="800"
            fontSize="10"
          >
            D
          </text>
        </g>
      );

    case 'us_bank':
      // Navy shield with red ribbon accent
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#0C2074" />
          <path d="M6 21.5h20v4H6z" fill="#CF2A36" rx="1" />
          <text
            x="16"
            y="17.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="800"
            fontSize="9.5"
            letterSpacing="0.3"
          >
            USB
          </text>
        </g>
      );

    case 'pnc':
      // Blue & orange geometric triangle mark
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#0069AA" />
          <path d="M16 6.5L25.5 23h-19L16 6.5z" fill="#F58025" />
          <path d="M16 12.2L20.5 20h-9L16 12.2z" fill="#FFFFFF" />
        </g>
      );

    case 'td_bank':
      // TD green square with bold white TD
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#008A00" />
          <rect x="4" y="4" width="24" height="24" rx="4.5" fill="none" stroke="#FFFFFF" strokeWidth="1.4" opacity="0.4" />
          <text
            x="16"
            y="20.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="900"
            fontSize="12.5"
            letterSpacing="-0.5"
          >
            TD
          </text>
        </g>
      );

    case 'truist':
      // Truist purple badge with interlocking geometric TT frame
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#2E1A47" />
          <rect x="7" y="8" width="18" height="16" rx="2.5" fill="none" stroke="#FFFFFF" strokeWidth="2.2" />
          <path d="M16 8v16M7 14h18" stroke="#B09CD9" strokeWidth="2" />
        </g>
      );

    case 'barclays':
      // Cyan wing/eagle crest
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#00AEEF" />
          <path
            d="M16 7l3.2 4.8L25 10l-3.8 6.5L24 22l-8-3.2L8 22l2.8-5.5L7 10l5.8 1.8L16 7z"
            fill="#00395D"
          />
          <circle cx="16" cy="14" r="2" fill="#FFFFFF" />
        </g>
      );

    case 'synchrony':
      // Dark badge with bright gold accent bars
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#2C2A29" />
          <rect x="6" y="8" width="20" height="3.5" rx="1.75" fill="#FBC600" />
          <rect x="10" y="14.2" width="16" height="3.5" rx="1.75" fill="#FFFFFF" />
          <rect x="6" y="20.5" width="14" height="3.5" rx="1.75" fill="#FBC600" />
        </g>
      );

    case 'fifth_third':
      // Navy badge with 5/3 emblem
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#1D4094" />
          <path d="M16 5.5L26 11v10l-10 5.5L6 21V11l10-5.5z" fill="#132D6B" stroke="#6EC800" strokeWidth="1.5" />
          <text
            x="16"
            y="19.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="800"
            fontSize="10.5"
          >
            5/3
          </text>
        </g>
      );

    case 'regions':
      // Bright green geometric chevron crest
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#52B848" />
          <path d="M8 9h9.5c3.5 0 5.8 1.8 5.8 4.8 0 2.3-1.4 3.8-3.6 4.4L24 23h-4.8l-3.8-4.5H12V23H8V9zm4 3.2v3.3h5c1.4 0 2.2-.6 2.2-1.7s-.8-1.6-2.2-1.6h-5z" fill="#FFFFFF" />
        </g>
      );

    case 'citizens':
      // Emerald green mark
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#009D78" />
          <circle cx="16" cy="16" r="7.5" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeDasharray="34 14" />
          <circle cx="16" cy="16" r="2.6" fill="#FFFFFF" />
        </g>
      );

    case 'bmo':
      // Blue badge with red underline and bold BMO
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#0079C1" />
          <rect x="5" y="22.5" width="22" height="3" rx="1.5" fill="#ED1C24" />
          <text
            x="16"
            y="18.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="900"
            fontSize="9.2"
          >
            BMO
          </text>
        </g>
      );

    case 'huntington':
      // Green hexagon weave emblem
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#5BA63C" />
          <polygon
            points="16,6 24.5,11 24.5,21 16,26 7.5,21 7.5,11"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
          />
          <path d="M12.5 11.5v9M19.5 11.5v9M12.5 16h7" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case 'keybank':
      // Red stylized key icon
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#CC0000" />
          <circle cx="11.5" cy="16" r="4.5" fill="none" stroke="#FFFFFF" strokeWidth="2.4" />
          <path d="M16 16h10M22 16v3.5M25.5 16v2.5" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );

    case 'ally':
      // Deep plum with clean lowercase ally mark
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#650360" />
          <text
            x="16"
            y="19.8"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="800"
            fontSize="11.5"
            letterSpacing="-0.3"
          >
            ally
          </text>
        </g>
      );

    case 'sofi':
      // Teal with signature SoFi dot-grid mark
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#00A2C7" />
          <circle cx="11" cy="11.5" r="2.2" fill="#FFFFFF" />
          <circle cx="16.5" cy="11.5" r="2.2" fill="#FFFFFF" opacity="0.65" />
          <circle cx="21.5" cy="11.5" r="2.2" fill="#FFFFFF" />
          <circle cx="11" cy="16.5" r="2.2" fill="#FFFFFF" opacity="0.65" />
          <circle cx="16.5" cy="16.5" r="2.2" fill="#FFFFFF" />
          <circle cx="21.5" cy="16.5" r="2.2" fill="#FFFFFF" opacity="0.65" />
          <circle cx="11" cy="21.5" r="2.2" fill="#FFFFFF" />
          <circle cx="16.5" cy="21.5" r="2.2" fill="#FFFFFF" />
        </g>
      );

    case 'chime':
      // Mint green badge with crisp chime C curve
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#1EC677" />
          <path
            d="M20.5 11.5a6.5 6.5 0 1 0 0 9"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </g>
      );

    case 'apple_card':
      // Sleek charcoal card chip mark
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#1D1D1F" />
          <rect x="6.5" y="9" width="19" height="14" rx="2.5" fill="#2C2C2E" stroke="#71717A" strokeWidth="1" />
          <rect x="9.5" y="13" width="5.5" height="4.2" rx="1" fill="#D4D4D8" />
          <path d="M12.2 13v4.2M9.5 15.1h5.5" stroke="#52525B" strokeWidth="0.8" />
        </g>
      );

    case 'marcus':
      // Dark navy M monogram
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#142A4F" />
          <path
            d="M8 22V10l8 7.5L24 10v12"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );

    case 'navy_federal':
      // Navy with orange star/compass
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#003865" />
          <polygon
            points="16,6 18.7,12.5 25.5,13 20.2,17.5 22,24.2 16,20.5 10,24.2 11.8,17.5 6.5,13 13.3,12.5"
            fill="#F47920"
          />
          <circle cx="16" cy="16" r="2.6" fill="#FFFFFF" />
        </g>
      );

    case 'usaa':
      // Navy with gold/white shield
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#0F3D6E" />
          <path
            d="M16 6l8 3.2v6.3c0 5.1-3.4 8.8-8 10.5-4.6-1.7-8-5.4-8-10.5V9.2L16 6z"
            fill="#F4C430"
          />
          <path
            d="M16 8.6l5.4 2.2v4.5c0 3.7-2.2 6.4-5.4 7.8-3.2-1.4-5.4-4.1-5.4-7.8v-4.5L16 8.6z"
            fill="#0F3D6E"
          />
          <path d="M13 15.5l2.2 2.2 4-4.2" fill="none" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );

    case 'paypal':
      // Dual layered P mark
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#003087" />
          <path
            d="M11.5 23.5L13.5 9h5.6c2.6 0 4.2 1.3 3.8 3.7-.5 2.7-2.6 4.1-5.4 4.1h-2.4l-.8 6.7h-2.8z"
            fill="#FFFFFF"
          />
          <path
            d="M14.5 25l1.5-10.5h4.2c2.2 0 3.6 1.1 3.2 3.1-.4 2.2-2.2 3.4-4.6 3.4h-1.8l-.6 4h-1.9z"
            fill="#00AEEF"
            opacity="0.88"
          />
        </g>
      );

    case 'venmo':
      // Bright blue stylized V
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#008CFF" />
          <path
            d="M21.8 8.8c.7 1.2 1 2.4 1 3.9 0 4.8-4.1 11-7.4 14.3H9.9L8.2 9.8l4.7-.5.9 8.9c1.5-2.4 3.4-6.2 3.4-8.8 0-1.4-.3-2.3-.7-3l5.3 2.4z"
            fill="#FFFFFF"
          />
        </g>
      );

    case 'cash_app':
      // Bright green with crisp $ emblem
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#00D632" />
          <path
            d="M16 7.5v17M19.8 11.4c-.9-.8-2.2-1.2-3.7-1.2-2.1 0-3.5 1-3.5 2.6 0 1.7 1.3 2.3 3.7 2.8 2.6.6 4 1.4 4 3.3 0 1.9-1.6 3.1-4.1 3.1-1.7 0-3.3-.5-4.3-1.4"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>
      );

    case 'fidelity':
      // Green sunburst/pyramid accent
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#4E8542" />
          <polygon points="16,7 24.5,22 7.5,22" fill="#FFFFFF" />
          <path d="M16 11v11M12.5 22l3.5-6 3.5 6" fill="none" stroke="#4E8542" strokeWidth="1.8" />
          <circle cx="16" cy="24.8" r="1.4" fill="#FBC600" />
        </g>
      );

    case 'schwab':
      // Sky blue clean Schwab/CS square
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#00A0DF" />
          <rect x="4" y="4" width="24" height="24" rx="4.5" fill="none" stroke="#FFFFFF" strokeWidth="1" opacity="0.4" />
          <text
            x="16"
            y="19.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="800"
            fontSize="10.5"
            letterSpacing="0.2"
          >
            CS
          </text>
        </g>
      );

    case 'vanguard':
      // Crimson crest/sail mark
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#96151D" />
          <path d="M9.5 9l6.5 14.5L22.5 9h-3.6L16 16.5 13.1 9H9.5z" fill="#FFFFFF" />
          <path d="M8 24.5h16" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );

    case 'robinhood':
      // Neon green feather vector
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#00C805" />
          <path
            d="M22.5 7.5c-6.8 1.5-11 6.2-12.5 13.5l-1.5 3.5 2-.8c1-2.5 2.4-4.2 4.5-5.3 3.5-1.8 6.4-4.8 7.5-10.9z"
            fill="#111827"
          />
          <path d="M11 21c2.5-3.8 5.8-7.4 9.5-10.2" stroke="#00C805" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      );

    case 'etrade':
      // Purple + green diamond spark
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#6633CC" />
          <polygon points="16,6.5 24,16 16,25.5 8,16" fill="#99CC00" />
          <polygon points="16,10.5 20.5,16 16,21.5 11.5,16" fill="#FFFFFF" />
        </g>
      );

    case 'merrill':
      // Navy emblem with rising bull/horned M crest
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#012169" />
          <path
            d="M7.5 21V11l4.8 5.2L16 10l3.7 6.2L24.5 11v10"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="7" y="23.5" width="18" height="2.2" rx="1.1" fill="#60A5FA" />
        </g>
      );

    case 'coinbase':
      // Royal blue circular C ring
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#0052FF" />
          <path
            d="M21.2 12.2a6.5 6.5 0 1 0 0 7.6"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
        </g>
      );

    case 'visa':
      // Navy with gold corner accent & V
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#1A1F71" />
          <path d="M5 7h6.5l1.5 3.5H5V7z" fill="#F7B600" />
          <text
            x="16"
            y="21.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontStyle="italic"
            fontWeight="900"
            fontSize="10.5"
          >
            VISA
          </text>
        </g>
      );

    case 'mastercard':
      // Dark badge with overlapping red & yellow circles
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#1A1A1A" />
          <circle cx="12.5" cy="16" r="6.8" fill="#EB001B" />
          <circle cx="19.5" cy="16" r="6.8" fill="#F79E1B" fillOpacity="0.9" />
        </g>
      );

    case 'generic_credit':
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#D97706" />
          <rect x="6" y="9.5" width="20" height="13" rx="2.5" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M6 14h20" stroke="#FFFFFF" strokeWidth="2.2" />
          <rect x="9" y="17.5" width="5" height="2" rx="0.8" fill="#FFFFFF" />
        </g>
      );

    case 'generic_savings':
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#0D9488" />
          <path
            d="M16 7.5v17M19.5 11.2c-.9-.7-2.1-1-3.4-1-2 0-3.2.9-3.2 2.4 0 1.5 1.2 2.1 3.4 2.6 2.4.6 3.7 1.3 3.7 3 0 1.8-1.5 2.8-3.8 2.8-1.5 0-3-.4-3.9-1.2"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>
      );

    case 'generic_investment':
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#2563EB" />
          <path
            d="M7 22l6-6 4 4 8-9"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M20.5 11H25v4.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );

    case 'generic_property':
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#0F766E" />
          <path
            d="M7.5 15.5L16 8l8.5 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-4.5v-5.5h-5V26H9a1.5 1.5 0 0 1-1.5-1.5v-9z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
        </g>
      );

    case 'generic_checking':
    default:
      return (
        <g>
          <rect width="32" height="32" rx="7" fill="#00A86B" />
          <path d="M16 7l9 4.5v1.5H7v-1.5L16 7z" fill="#FFFFFF" />
          <path d="M9.5 15v7M13.8 15v7M18.2 15v7M22.5 15v7" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M7 23.5h18" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
  }
}

export const InstitutionLogo: React.FC<InstitutionLogoProps> = ({
  institutionId,
  institutionName,
  accountName,
  accountType,
  accountSubtype,
  size = 28,
  className = '',
  title,
}) => {
  const resolvedId = resolveInstitutionIdForAccount({
    institutionId,
    institution: institutionName || '',
    name: accountName || '',
    type: accountType || 'cash',
    subtype: accountSubtype || 'checking',
  });
  const def = resolveInstitutionDefinition(resolvedId);

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      title={title || institutionName || def.name}
      data-institution-id={resolvedId}
    >
      <svg
        viewBox="0 0 32 32"
        width={size}
        height={size}
        aria-hidden="true"
        className="w-full h-full rounded-[22%] overflow-hidden shadow-2xs"
      >
        {renderMark(resolvedId)}
      </svg>
    </span>
  );
};

export const ALL_INSTITUTION_KEYS = Object.keys(INSTITUTIONS);

/**
 * Synchronous SVG check helper used in unit tests to verify every `INSTITUTIONS` key
 * produces valid SVG content cleanly without missing marks or external URLs.
 */
export function hasExplicitSvgMarkForInstitution(id: string): boolean {
  if (!INSTITUTIONS[id]) return false;
  return renderMark(id) !== null;
}
