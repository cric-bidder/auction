/**
 * Calculate the maximum allowable bid a team can place for their next player.
 * 
 * Formula:
 * 1. Remaining Slots = max_players - current_squad_count
 * 2. Future Slots needed after this purchase = Remaining Slots - 1
 * 3. Reserve Budget Needed = Future Slots * base_price
 * 4. Max Allowed Bid = Remaining Budget - Reserve Budget Needed
 * 
 * Example:
 * Max Budget = 10,000,000
 * Max Squad = 11 players
 * Base Price = 200,000
 * Current Squad = 0
 * Remaining Slots = 11, Future Slots = 10
 * Reserve Needed = 10 * 200,000 = 2,000,000
 * Max Bid = 10,000,000 - 2,000,000 = 8,000,000
 */
export const calculateTeamMaxBid = (team, auction, teamSquad = [], enforceReserve = true) => {
    if (!auction || !team) return { maxBid: 0, remainingSlots: 0, reserveNeeded: 0, remainingPurse: 0, canBid: false };

    const maxBudget = auction.max_budget || 0;
    const maxPlayers = auction.max_players || 11;
    const basePrice = auction.base_price || 0;

    // Current players in squad
    const squadCount = teamSquad.length;
    const remainingSlots = Math.max(0, maxPlayers - squadCount);

    if (remainingSlots <= 0) {
        return {
            maxBid: 0,
            remainingSlots: 0,
            reserveNeeded: 0,
            remainingPurse: 0,
            canBid: false,
            reason: 'Squad is full'
        };
    }

    // Money spent so far
    const spent = teamSquad.reduce((acc, p) => acc + (Number(p.sold_price) || 0), 0);
    const remainingPurse = maxBudget > 0 ? (maxBudget - spent) : Infinity;

    if (maxBudget <= 0) {
        return {
            maxBid: Infinity,
            remainingSlots,
            reserveNeeded: 0,
            remainingPurse: Infinity,
            canBid: true
        };
    }

    // Future slots that must be filled after this player
    const futureSlots = Math.max(0, remainingSlots - 1);
    const reserveNeeded = enforceReserve ? (futureSlots * basePrice) : 0;
    const maxBid = Math.max(0, remainingPurse - reserveNeeded);

    return {
        maxBid,
        remainingSlots,
        futureSlots,
        reserveNeeded,
        remainingPurse,
        spent,
        canBid: maxBid >= basePrice,
        reason: maxBid < basePrice ? `Needs ₹${reserveNeeded.toLocaleString('en-IN')} reserve for ${futureSlots} future slots` : ''
    };
};

// [TEMP-AUCTION-CHANGE] #9 Shared age calculation helper from player DOB
export const calculateAge = (dob) => {
    if (!dob) return null;
    const birthDate = new Date(dob);
    if (Number.isNaN(birthDate.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
        age--;
    }
    return age >= 0 ? age : null;
};

const getFirstGrapheme = (str) => {
    if (!str) return '';
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
        const iter = segmenter.segment(str)[Symbol.iterator]();
        const first = iter.next();
        return first.done ? '' : first.value.segment;
    }
    return Array.from(str)[0] || '';
};

const getFirstGraphemes = (str, count = 2) => {
    if (!str) return '';
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
        const segments = [];
        for (const { segment } of segmenter.segment(str)) {
            segments.push(segment);
            if (segments.length >= count) break;
        }
        return segments.join('');
    }
    return Array.from(str).slice(0, count).join('');
};

/**
 * Derive short initials for a sponsor name (e.g. "Ronak Patel" -> "RP").
 * Handles prefixed labels like "Category: Sponsor Name (City)" and Unicode scripts.
 */
export const getSponsorShortName = (name) => {
    if (!name || typeof name !== 'string') return 'SP';
    let cleaned = name.trim();
    if (!cleaned) return 'SP';

    // Prefer the name after ":" when formatted as "Title/Role: Name"
    const colonIdx = cleaned.indexOf(':');
    if (colonIdx !== -1) {
        const afterColon = cleaned.slice(colonIdx + 1).trim();
        if (afterColon) cleaned = afterColon;
    }

    // Remove trailing parenthetical location/notes if main text remains
    const withoutParens = cleaned.replace(/\([^)]*\)/g, ' ').trim();
    if (withoutParens) cleaned = withoutParens;

    const words = cleaned
        .split(/\s+/)
        .map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
        .filter(Boolean);

    if (words.length === 0) return 'SP';
    if (words.length === 1) {
        return getFirstGraphemes(words[0], 2).toUpperCase();
    }
    return (getFirstGrapheme(words[0]) + getFirstGrapheme(words[1])).toUpperCase();
};
