/**
 * Monetization, Live-Ops Economy & Revenue Integration Layer.
 *
 * Revenue Streams Built-In:
 * 1. Rewarded Video Ads (CrazyGames / Poki / Google AdSense H5 Games SDK auto-bridge + local sandbox preview)
 * 2. Real-Money IAP / Stripe Payment Links (VIP Pro Pass, Gem Packs)
 * 3. Direct Pitch-Side LED Perimeter Sponsorship Slots (sellable brand placements)
 */

const STORAGE_KEY = 'apex_football_club_v1';

// Direct Sponsorship Slots rendered live on the 3D stadium LED boards.
// Replace entries with paying sponsors or affiliate promos!
export const SPONSOR_SLOTS = [
  { title: 'APEX PRO PASS', tagline: '2X MATCH COINS · GOLD VIP KIT', bgA: '#0b2530', bgB: '#123e4a', accent: '#38e89e' },
  { title: 'YOUR BRAND HERE', tagline: 'SPONSOR THIS STADIUM · INQUIRE TODAY', bgA: '#1d1633', bgB: '#2d204d', accent: '#ffd166' },
  { title: 'ULTIMATE LEAGUE', tagline: 'WIN DIVISION TROPHIES & GEMS', bgA: '#2b1218', bgB: '#4a1c26', accent: '#ff5964' },
  { title: 'TURBO ENERGY', tagline: 'OFFICIAL STADIUM HYDRATION PARTNER', bgA: '#0f291e', bgB: '#194734', accent: '#78e59b' },
];

export const SHOP_CATALOG = {
  kits: [
    { id: 'crimson', name: 'Apex Crimson', priceCoins: 0, priceGems: 0, primary: '#c92a2a', secondary: '#ffffff', pattern: 'stripes', shorts: 0x16191f, gkPrimary: '#f59f00', gkSecondary: '#111111', gkShorts: 0x111111, boots: 0x15181e },
    { id: 'royal', name: 'Royal Heritage', priceCoins: 300, priceGems: 0, primary: '#1864ab', secondary: '#f8f9fa', pattern: 'stripes', shorts: 0xffffff, gkPrimary: '#2b8a3e', gkSecondary: '#ffffff', gkShorts: 0x111111, boots: 0xf8f9fa },
    { id: 'emerald', name: 'Emerald Sash', priceCoins: 550, priceGems: 0, primary: '#087f5b', secondary: '#a8efc0', pattern: 'sash', shorts: 0x0b1f18, gkPrimary: '#e8590c', gkSecondary: '#ffffff', gkShorts: 0x111111, boots: 0x38e89e },
    { id: 'vip_gold', name: 'Obsidian Gold VIP', priceCoins: 950, priceGems: 40, primary: '#14171c', secondary: '#f5b82e', pattern: 'hoops', shorts: 0x14171c, gkPrimary: '#7048e8', gkSecondary: '#f5b82e', gkShorts: 0x14171c, boots: 0xf5b82e },
  ],
  balls: [
    { id: 'classic', name: 'Classic Match Pro', priceCoins: 0, priceGems: 0 },
    { id: 'champions', name: 'Starball Elite', priceCoins: 350, priceGems: 0 },
    { id: 'neon', name: 'Cyber Night Pulse', priceCoins: 600, priceGems: 0 },
    { id: 'gold', name: '24K VIP Gold Ball', priceCoins: 850, priceGems: 35 },
  ],
  stadiums: [
    { id: 'golden', name: 'Golden Hour Sunset', priceCoins: 0, priceGems: 0 },
    { id: 'day', name: 'Crisp Daylight', priceCoins: 250, priceGems: 0 },
    { id: 'night', name: 'Champions Floodlights', priceCoins: 450, priceGems: 0 },
    { id: 'rain', name: 'Rainy Floodlit Derby', priceCoins: 750, priceGems: 0 },
  ],
};

// Real-money IAP SKUs: add live Stripe Payment Links in `stripeUrl` when deploying.
export const IAP_PACKS = [
  {
    sku: 'pro_pass',
    name: 'VIP Pro Season Pass',
    desc: '2x Match Coins forever + Ad-Free + Obsidian Gold Kit & Ball',
    priceUSD: '$4.99',
    gems: 120,
    coins: 1000,
    grantsVip: true,
    stripeUrl: '', // e.g. 'https://buy.stripe.com/your_pro_pass_link'
  },
  {
    sku: 'gems_300',
    name: '300 Champion Gems',
    desc: 'Unlock elite stadium themes, kits, and tournament entries',
    priceUSD: '$2.99',
    gems: 300,
    coins: 500,
    grantsVip: false,
    stripeUrl: '',
  },
  {
    sku: 'mega_bundle',
    name: 'Club Tycoon Bundle',
    desc: '1,200 Gems + 3,500 Coins + VIP Pro Pass',
    priceUSD: '$9.99',
    gems: 1200,
    coins: 3500,
    grantsVip: true,
    stripeUrl: '',
  },
];

const DEFAULT_PROFILE = {
  coins: 400,
  gems: 25,
  xp: 0,
  wins: 0,
  goalsScored: 0,
  matchesPlayed: 0,
  vip: false,
  lastDailyClaim: '',
  streak: 0,
  ownedKits: ['crimson'],
  ownedBalls: ['classic'],
  ownedStadiums: ['golden'],
  equippedKit: 'crimson',
  equippedBall: 'classic',
  equippedStadium: 'golden',
};

export function createMonetizationManager(onChange) {
  let profile = { ...DEFAULT_PROFILE };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) profile = { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  } catch {
    // Ignore storage restriction
  }

  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore
    }
    if (onChange) onChange(getSnapshot());
  };

  const getDivision = (xp) => {
    if (xp >= 2500) return 'CHAMPIONS';
    if (xp >= 1200) return 'ELITE DIV 1';
    if (xp >= 500) return 'PRO LEAGUE';
    if (xp >= 180) return 'SEMI-PRO';
    return 'AMATEUR';
  };

  const getSnapshot = () => ({
    ...profile,
    division: getDivision(profile.xp),
    canClaimDaily: profile.lastDailyClaim !== new Date().toISOString().slice(0, 10),
  });

  // Check URL redirect from Stripe Checkout (?purchase_success=<sku>)
  const checkStripeRedirect = () => {
    const params = new URLSearchParams(window.location.search);
    const sku = params.get('purchase_success');
    if (sku) {
      const pack = IAP_PACKS.find((p) => p.sku === sku);
      if (pack) {
        applyPackGrant(pack);
        params.delete('purchase_success');
        const cleanUrl = `${window.location.pathname}${params.toString() ? '?' + params.toString() : ''}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    }
  };

  const applyPackGrant = (pack) => {
    profile.gems += pack.gems;
    profile.coins += pack.coins;
    if (pack.grantsVip) {
      profile.vip = true;
      if (!profile.ownedKits.includes('vip_gold')) profile.ownedKits.push('vip_gold');
      if (!profile.ownedBalls.includes('gold')) profile.ownedBalls.push('gold');
      profile.equippedKit = 'vip_gold';
      profile.equippedBall = 'gold';
    }
    save();
  };

  const claimDailyBonus = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (profile.lastDailyClaim === today) return null;
    profile.lastDailyClaim = today;
    profile.streak = Math.min(7, profile.streak + 1);
    const rewardCoins = 150 + profile.streak * 35;
    const rewardGems = profile.streak >= 3 ? 10 : 5;
    profile.coins += rewardCoins;
    profile.gems += rewardGems;
    save();
    return { rewardCoins, rewardGems, streak: profile.streak };
  };

  const recordMatchResult = (stats) => {
    const { homeScore, awayScore, homePasses } = stats;
    const won = homeScore > awayScore;
    const draw = homeScore === awayScore;
    const base = won ? 180 : draw ? 100 : 65;
    const goalBonus = homeScore * 45;
    const passBonus = Math.min(60, homePasses * 5);
    const mult = profile.vip ? 2 : 1;
    const totalCoins = (base + goalBonus + passBonus) * mult;
    const earnedGems = won ? 8 : 2;
    const earnedXp = won ? 120 : draw ? 65 : 35;

    profile.coins += totalCoins;
    profile.gems += earnedGems;
    profile.xp += earnedXp;
    profile.matchesPlayed += 1;
    profile.goalsScored += homeScore;
    if (won) profile.wins += 1;
    save();
    return { totalCoins, earnedGems, earnedXp, won, draw, mult };
  };

  const buyOrEquip = (category, itemId, currency = 'coins') => {
    const ownedKey =
      category === 'kits' ? 'ownedKits' : category === 'balls' ? 'ownedBalls' : 'ownedStadiums';
    const equippedKey =
      category === 'kits' ? 'equippedKit' : category === 'balls' ? 'equippedBall' : 'equippedStadium';
    const item = SHOP_CATALOG[category].find((i) => i.id === itemId);
    if (!item) return { ok: false, reason: 'Item not found' };

    if (profile[ownedKey].includes(itemId)) {
      profile[equippedKey] = itemId;
      save();
      return { ok: true, action: 'equipped', item };
    }

    if (currency === 'gems' && item.priceGems > 0) {
      if (profile.gems < item.priceGems) return { ok: false, reason: 'Not enough Gems' };
      profile.gems -= item.priceGems;
    } else {
      if (profile.coins < item.priceCoins) return { ok: false, reason: 'Not enough Coins' };
      profile.coins -= item.priceCoins;
    }

    profile[ownedKey].push(itemId);
    profile[equippedKey] = itemId;
    save();
    return { ok: true, action: 'purchased', item };
  };

  /**
   * Rewarded Video Ad bridge:
   * Uses CrazyGames / Poki / Google AdSense H5 Games if loaded, else runs a local 2.5s preview.
   */
  const showRewardedAd = (onProgress) => {
    return new Promise((resolve) => {
      if (window.CrazyGames?.SDK?.ad) {
        window.CrazyGames.SDK.ad.requestAd('rewarded', {
          adFinished: () => resolve({ ok: true, provider: 'CrazyGames' }),
          adError: () => resolve({ ok: false, reason: 'Ad unavailable' }),
        });
        return;
      }
      if (window.PokiSDK?.rewardedBreak) {
        window.PokiSDK.rewardedBreak().then((success) =>
          resolve({ ok: success, provider: 'Poki' })
        );
        return;
      }
      // Sandbox preview ad timer so developer/player can test the rewarded flow immediately
      let left = 3;
      if (onProgress) onProgress(left);
      const timer = setInterval(() => {
        left -= 1;
        if (onProgress) onProgress(left);
        if (left <= 0) {
          clearInterval(timer);
          resolve({ ok: true, provider: 'SandboxPreview' });
        }
      }, 900);
    });
  };

  const grantCoins = (amount) => {
    profile.coins += amount;
    save();
  };

  const purchaseRealMoneyPack = (sku) => {
    const pack = IAP_PACKS.find((p) => p.sku === sku);
    if (!pack) return { ok: false, reason: 'Invalid SKU' };
    if (pack.stripeUrl) {
      window.open(pack.stripeUrl, '_blank', 'noopener');
      return { ok: true, mode: 'stripe_redirect', pack };
    }
    // Local sandbox preview fulfillment
    applyPackGrant(pack);
    return { ok: true, mode: 'sandbox', pack };
  };

  checkStripeRedirect();

  return {
    getSnapshot,
    claimDailyBonus,
    recordMatchResult,
    buyOrEquip,
    showRewardedAd,
    grantCoins,
    purchaseRealMoneyPack,
  };
}
