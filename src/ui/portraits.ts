import type { PortraitMood, StorySpeaker } from '../story/storyData.js';

export function renderPortraitSvg(speaker: StorySpeaker, mood: PortraitMood): string {
  if (speaker === 'NARRATOR') {
    return `
      <svg viewBox="0 0 96 96" aria-hidden="true" class="portrait-svg narrator">
        <defs>
          <radialGradient id="teiai-bg" cx="50%" cy="50%" r="60%">
            <stop offset="0%" stop-color="#3a161b"/>
            <stop offset="100%" stop-color="#0b0c10"/>
          </radialGradient>
        </defs>
        <rect width="96" height="96" rx="10" fill="url(#teiai-bg)"/>
        <polygon points="48,12 80,48 48,84 16,48" fill="none" stroke="#e5be53" stroke-width="3"/>
        <polygon points="48,26 66,48 48,70 30,48" fill="#231015" stroke="#e03a3e" stroke-width="2"/>
        <text x="48" y="56" text-anchor="middle" fill="#e5be53" font-family="Georgia,serif" font-weight="bold" font-size="24">E</text>
      </svg>
    `;
  }

  if (speaker === 'TONEGAWA') {
    const mouth =
      mood === 'shocked'
        ? '<ellipse cx="48" cy="69" rx="7" ry="6" fill="#2b0c0e" stroke="#111" stroke-width="1.5"/>'
        : mood === 'smug'
          ? '<path d="M39 68 Q49 72 58 65" fill="none" stroke="#1c1512" stroke-width="2.2" stroke-linecap="round"/>'
          : '<line x1="40" y1="68" x2="56" y2="68" stroke="#1c1512" stroke-width="2"/>';
    const glint =
      mood === 'smug' || mood === 'shocked'
        ? '<polygon points="28,44 37,44 33,51 25,51" fill="#ffffff" opacity="0.85"/><polygon points="55,44 64,44 60,51 52,51" fill="#ffffff" opacity="0.85"/>'
        : '<line x1="30" y1="45" x2="35" y2="50" stroke="#ffffff" stroke-width="1.5" opacity="0.65"/>';

    return `
      <svg viewBox="0 0 96 96" aria-hidden="true" class="portrait-svg tonegawa">
        <rect width="96" height="96" rx="10" fill="#171216"/>
        <polygon points="14,96 28,74 68,74 82,96" fill="#121319"/>
        <polygon points="40,74 56,74 51,96 45,96" fill="#9b1d20"/>
        <polygon points="41,66 55,66 53,78 43,78" fill="#cfa98b"/>
        <!-- Angular Kaiji-style executive jaw -->
        <polygon points="27,32 69,32 65,61 48,75 31,61" fill="#dcb89a"/>
        <!-- Slicked dark hair -->
        <polygon points="25,35 28,16 48,13 68,17 71,35 63,27 33,27" fill="#232630"/>
        <!-- Sharp nose line -->
        <polyline points="48,47 45,60 51,61" fill="none" stroke="#8d684f" stroke-width="2"/>
        <!-- Rectangular glasses -->
        <rect x="26" y="42" width="18" height="10" rx="1.5" fill="rgba(220,235,255,0.22)" stroke="#e5be53" stroke-width="1.8"/>
        <rect x="52" y="42" width="18" height="10" rx="1.5" fill="rgba(220,235,255,0.22)" stroke="#e5be53" stroke-width="1.8"/>
        <line x1="44" y1="47" x2="52" y2="47" stroke="#e5be53" stroke-width="1.8"/>
        ${glint}
        ${mouth}
      </svg>
    `;
  }

  // KAIJI
  const sweat =
    mood === 'tense' || mood === 'shocked'
      ? '<path d="M68,36 C71,41 71,46 68,47 C65,46 65,41 68,36 Z" fill="#8be0ff"/>'
      : '';
  const mouth =
    mood === 'victorious' || mood === 'determined'
      ? '<path d="M39 67 L57 65 L54 71 L41 70 Z" fill="#2b0c0e"/>'
      : mood === 'tense'
        ? '<path d="M40 68 Q48 65 56 69" fill="none" stroke="#1e1510" stroke-width="2.2"/>'
        : '<line x1="41" y1="68" x2="55" y2="68" stroke="#1e1510" stroke-width="2"/>';

  return `
    <svg viewBox="0 0 96 96" aria-hidden="true" class="portrait-svg kaiji">
      <rect width="96" height="96" rx="10" fill="#101826"/>
      <!-- Jacket & white collar -->
      <polygon points="12,96 26,74 70,74 84,96" fill="#1b2d4d"/>
      <polygon points="38,74 58,74 48,91" fill="#e5e9f0"/>
      <polygon points="41,65 55,65 53,77 43,77" fill="#cca384"/>
      <!-- Sharp pointed jaw -->
      <polygon points="28,31 68,31 64,60 48,76 32,60" fill="#ddb798"/>
      <!-- Spiky hair -->
      <polygon points="23,41 20,21 33,24 38,9 49,21 62,10 66,24 77,20 73,41 64,28 48,31 31,28" fill="#141821"/>
      <!-- Intense slanted brows & eyes -->
      <line x1="30" y1="42" x2="43" y2="46" stroke="#111" stroke-width="2.5"/>
      <line x1="66" y1="42" x2="53" y2="46" stroke="#111" stroke-width="2.5"/>
      <ellipse cx="37" cy="48" rx="4.5" ry="2.5" fill="#111"/>
      <ellipse cx="59" cy="48" rx="4.5" ry="2.5" fill="#111"/>
      <circle cx="37" cy="48" r="1.2" fill="#fff"/>
      <circle cx="59" cy="48" r="1.2" fill="#fff"/>
      <!-- Signature angular nose -->
      <polyline points="48,46 44,59 51,61" fill="none" stroke="#8c6348" stroke-width="2.2"/>
      ${sweat}
      ${mouth}
    </svg>
  `;
}
