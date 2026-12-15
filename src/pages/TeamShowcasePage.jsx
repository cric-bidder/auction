import React, { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../services/supabase';
import { Loader } from '../components/Loader';
import { getOptimizedImageUrl } from '../services/cloudinary';
import { formatIndianCurrencyWords } from '../utils/currencyUtils';
import { calculateAge, calculateTeamMaxBid } from '../utils/auctionUtils';
import defaultAuctionLogo from '../assets/hero.png';
import { Play, Pause, ChevronLeft, ChevronRight, RefreshCw, X, MonitorPlay } from 'lucide-react';

const getInitials = (name, fallback = 'TM') => {
  if (!name) return fallback;
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase();
};

const getPlayerInitials = (p) => {
  if (!p) return 'PL';
  const initials = ((p.first_name?.charAt(0) || '') + (p.last_name?.charAt(0) || '')).toUpperCase();
  return initials || 'PL';
};

const isLegacyTeamOwner = (p, teamId) => {
  if (!p.is_owner) return false;
  if (p.owner_team_id) return p.owner_team_id === teamId;
  if (p.previous_bid_team_id) return p.previous_bid_team_id === teamId;
  return p.team_id === teamId && !p.sold_price && p.auction_status !== 'sold';
};

const formatRupeesCompact = (amount) => {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
};

const PortraitCard = ({
  photoUrl,
  name,
  subtitle,
  initials,
  badgeIcon,
  accentColor = '#ffd700',
  borderColor = 'rgba(255, 215, 0, 0.5)',
  glowColor = 'rgba(255, 215, 0, 0.22)',
}) => (
  <div
    style={{
      position: 'relative',
      height: '100%',
      aspectRatio: '1 / 1',
      maxWidth: '100%',
      minHeight: 0,
      borderRadius: '12px',
      overflow: 'hidden',
      border: `1.5px solid ${borderColor}`,
      background: 'linear-gradient(160deg, #0f1c3a 0%, #060b18 100%)',
      boxShadow: `0 8px 24px rgba(0,0,0,0.55), inset 0 0 18px ${glowColor}`,
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
    }}
  >
    {/* Square Image Area (contain ensures faces are never cropped out) */}
    <div
      style={{
        position: 'relative',
        flex: 1,
        minHeight: 0,
        width: '100%',
        backgroundColor: '#070c1a',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {photoUrl ? (
        <img
          src={getOptimizedImageUrl(photoUrl, 500)}
          alt={name}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            objectPosition: 'center center',
            display: 'block',
          }}
        />
      ) : (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: `radial-gradient(circle at 50% 45%, ${accentColor}28 0%, #060b18 80%)`,
            color: accentColor,
            fontSize: 'clamp(1.6rem, 3vw, 2.8rem)',
            fontWeight: 900,
          }}
        >
          {initials}
        </div>
      )}

      {badgeIcon && (
        <div
          style={{
            position: 'absolute',
            top: '6px',
            right: '6px',
            background: accentColor,
            color: '#000',
            borderRadius: '7px',
            padding: '2px 6px',
            fontSize: '0.68rem',
            fontWeight: 900,
            boxShadow: '0 4px 12px rgba(0,0,0,0.65)',
            zIndex: 2,
          }}
        >
          {badgeIcon}
        </div>
      )}
    </div>

    {/* Clean Caption Footer */}
    <div
      style={{
        flexShrink: 0,
        padding: '5px 8px',
        background: 'rgba(2, 6, 18, 0.94)',
        borderTop: `1px solid ${borderColor}`,
        textAlign: 'center',
      }}
    >
      <div
        style={{
          fontSize: 'clamp(0.76rem, 0.95vw, 0.94rem)',
          fontWeight: 900,
          color: '#ffffff',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {name}
      </div>
      {subtitle && (
        <div
          style={{
            fontSize: 'clamp(0.62rem, 0.76vw, 0.74rem)',
            color: accentColor,
            fontWeight: 700,
            marginTop: '1px',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {subtitle}
        </div>
      )}
    </div>
  </div>
);

const TeamShowcasePage = () => {
  const [searchParams] = useSearchParams();
  const auctionCode = searchParams.get('code');

  const [loading, setLoading] = useState(true);
  const [allAuctions, setAllAuctions] = useState([]);
  const [activeAuction, setActiveAuction] = useState(null);
  const [teams, setTeams] = useState([]);
  const [allPlayers, setAllPlayers] = useState([]);
  const [teamOwnersMap, setTeamOwnersMap] = useState({});
  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const [autoSlide, setAutoSlide] = useState(false);
  const [modalCategory, setModalCategory] = useState(null); // 'owners' | 'icons' | 'squad' | null
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewSlideIndex, setPreviewSlideIndex] = useState(0);
  const [previewAutoPlay, setPreviewAutoPlay] = useState(false);

  const fetchData = useCallback(async (showSpinner = false) => {
    try {
      if (showSpinner) setLoading(true);
      let auctionData = null;

      if (auctionCode) {
        const { data, error } = await supabase
          .from('auctions')
          .select('*')
          .eq('auction_code', auctionCode)
          .maybeSingle();
        if (error) throw error;
        auctionData = data;
      }

      if (!auctionData) {
        const { data, error } = await supabase
          .from('auctions')
          .select('*')
          .neq('status', 'draft')
          .order('created_at', { ascending: false });
        if (error) throw error;
        setAllAuctions(data || []);
        setActiveAuction(null);
        setTeams([]);
        setAllPlayers([]);
        setTeamOwnersMap({});
        return;
      }

      setActiveAuction(auctionData);

      const [{ data: tData, error: tErr }, { data: apData, error: apErr }, { data: toData }] = await Promise.all([
        supabase
          .from('auction_teams')
          .select('*')
          .eq('auction_id', auctionData.id)
          .order('created_at', { ascending: true }),
        supabase
          .from('auction_players')
          .select('*, players(*)')
          .eq('auction_id', auctionData.id)
          .eq('approval_status', 'approved'),
        supabase
          .from('team_owners')
          .select('*, owners(*)')
          .eq('auction_id', auctionData.id),
      ]);

      if (tErr) throw tErr;
      if (apErr) throw apErr;

      const loadedTeams = tData || [];
      setTeams(loadedTeams);
      setAllPlayers(apData || []);

      const groupedOwners = {};
      (toData || []).forEach((to) => {
        if (!groupedOwners[to.team_id]) groupedOwners[to.team_id] = [];
        if (to.owners) groupedOwners[to.team_id].push(to.owners);
      });
      setTeamOwnersMap(groupedOwners);

      setSelectedTeamId((prev) => {
        if (prev && loadedTeams.some((t) => t.id === prev)) return prev;
        return loadedTeams.length > 0 ? loadedTeams[0].id : null;
      });
    } catch (err) {
      console.error('Error loading team showcase data:', err);
    } finally {
      setLoading(false);
    }
  }, [auctionCode]);

  useEffect(() => {
    fetchData(true);

    if (!auctionCode) return undefined;

    const channel = supabase
      .channel(`team_showcase_${auctionCode}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'auction_players' }, () => fetchData(false))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'auction_teams' }, () => fetchData(false))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_owners' }, () => fetchData(false))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'owners' }, () => fetchData(false))
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [auctionCode, fetchData]);

  useEffect(() => {
    if (!autoSlide || teams.length <= 1) return undefined;
    const timer = setInterval(() => {
      setSelectedTeamId((prev) => {
        const idx = teams.findIndex((t) => t.id === prev);
        const nextIdx = idx >= 0 ? (idx + 1) % teams.length : 0;
        return teams[nextIdx].id;
      });
    }, 8000);
    return () => clearInterval(timer);
  }, [autoSlide, teams]);

  useEffect(() => {
    const handleKey = (e) => {
      if (previewOpen) {
        if (e.key === 'Escape') {
          setPreviewOpen(false);
          setPreviewAutoPlay(false);
        }
        return;
      }
      if (e.key === 'Escape' && modalCategory) {
        setModalCategory(null);
        return;
      }
      if (teams.length <= 1) return;
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedTeamId((prev) => {
          const idx = teams.findIndex((t) => t.id === prev);
          return teams[(idx + 1) % teams.length].id;
        });
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedTeamId((prev) => {
          const idx = teams.findIndex((t) => t.id === prev);
          return teams[(idx - 1 + teams.length) % teams.length].id;
        });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [teams, modalCategory, previewOpen]);

  const selectedTeam = teams.find((t) => t.id === selectedTeamId) || teams[0] || null;
  const selectedIndex = selectedTeam ? teams.findIndex((t) => t.id === selectedTeam.id) : -1;
  const maxBudget = activeAuction?.max_budget || 0;
  const maxPlayers = activeAuction?.max_players || 11;

  const teamPlayers = selectedTeam ? allPlayers.filter((p) => p.team_id === selectedTeam.id) : [];

  // Owners
  const modernOwners = selectedTeam ? (teamOwnersMap[selectedTeam.id] || []) : [];
  const legacyOwners = selectedTeam ? allPlayers.filter((p) => isLegacyTeamOwner(p, selectedTeam.id)) : [];
  const ownersList = modernOwners.length > 0
    ? modernOwners.map((o, idx) => ({
        id: `mod_${o.id}`,
        name: o.owner_name || 'Owner',
        photo_url: o.photo_url || null,
        subtitle: o.notes || (o.mobile_number ? `📞 ${o.mobile_number}` : (idx === 0 ? 'Team Owner' : 'Co-Owner')),
        mobile: o.mobile_number || null,
        email: o.email || null,
        notes: o.notes || null,
      }))
    : legacyOwners.map((p, idx) => ({
        id: `leg_${p.id}`,
        name: `${p.players?.first_name || ''} ${p.players?.last_name || ''}`.trim() || 'Owner',
        photo_url: p.players?.photo_url || null,
        subtitle: p.players?.mobile ? `📞 ${p.players.mobile}` : (p.players?.area || (idx === 0 ? 'Team Owner' : 'Co-Owner')),
        mobile: p.players?.mobile || null,
        email: p.players?.email || null,
        notes: p.players?.area || null,
      }));

  const isCaptOrVc = (p) =>
    Boolean(p.is_captain || (selectedTeam && (p.id == selectedTeam.captain_id || p.id == selectedTeam.vice_captain_id)));

  const playingSquad = teamPlayers.filter(
    (p) => !p.is_owner || isCaptOrVc(p) || p.is_icon || Number(p.sold_price) > 0 || p.auction_status === 'sold'
  );
  const spent = teamPlayers.reduce((sum, p) => sum + (Number(p.sold_price) || 0), 0);
  const remaining = Math.max(0, maxBudget - spent);
  const { maxBid } = selectedTeam && activeAuction
    ? calculateTeamMaxBid(selectedTeam, activeAuction, playingSquad)
    : { maxBid: 0 };

  // Captain / Vice-Captain
  const captainPlayer = teamPlayers.find((p) => selectedTeam && p.id == selectedTeam.captain_id)
    || teamPlayers.find((p) => p.is_captain)
    || teamPlayers.find((p) => selectedTeam && p.id == selectedTeam.vice_captain_id)
    || null;

  // Icon players (exclude primary captain only if we want no duplicate, or keep all icons)
  const iconPlayers = teamPlayers.filter((p) => p.is_icon && (!captainPlayer || p.id !== captainPlayer.id));

  // Regular squad players (all playing squad excluding owners who weren't bought/assigned)
  const squadPlayers = teamPlayers
    .filter((p) => !p.is_owner || isCaptOrVc(p) || p.is_icon || Number(p.sold_price) > 0 || p.auction_status === 'sold')
    .sort((a, b) => (Number(b.sold_price) || 0) - (Number(a.sold_price) || 0));

  // Build sequential slides for Team Preview popup:
  // 1. Team Logo & Name -> 2. Owners one by one -> 3. Icon Players -> 4. Captain / VC -> 5. Remaining Squad Players
  const viceCaptainPlayer = selectedTeam?.vice_captain_id
    ? teamPlayers.find((p) => p.id == selectedTeam.vice_captain_id && (!captainPlayer || p.id !== captainPlayer.id))
    : null;

  const previewSlides = selectedTeam
    ? (() => {
        const slides = [
          {
            type: 'team',
            key: `team_${selectedTeam.id}`,
            label: 'Team',
          },
        ];

        ownersList.forEach((owner, idx) => {
          slides.push({
            type: 'owner',
            key: `owner_${owner.id}`,
            label: ownersList.length > 1 ? `Owner ${idx + 1}` : 'Owner',
            ownerIndex: idx,
            data: owner,
          });
        });

        const shownPlayerIds = new Set();

        iconPlayers.forEach((p, idx) => {
          shownPlayerIds.add(p.id);
          slides.push({
            type: 'player',
            category: 'icon',
            key: `icon_${p.id}`,
            label: iconPlayers.length > 1 ? `Icon ${idx + 1}` : 'Icon',
            data: p,
          });
        });

        if (captainPlayer && !shownPlayerIds.has(captainPlayer.id)) {
          shownPlayerIds.add(captainPlayer.id);
          const isVcOnly =
            captainPlayer.id == selectedTeam.vice_captain_id &&
            captainPlayer.id != selectedTeam.captain_id &&
            !captainPlayer.is_captain;
          slides.push({
            type: 'player',
            category: isVcOnly ? 'vice_captain' : 'captain',
            key: `captain_${captainPlayer.id}`,
            label: isVcOnly ? 'Vice-Captain' : 'Captain',
            data: captainPlayer,
          });
        }

        if (viceCaptainPlayer && !shownPlayerIds.has(viceCaptainPlayer.id)) {
          shownPlayerIds.add(viceCaptainPlayer.id);
          slides.push({
            type: 'player',
            category: 'vice_captain',
            key: `vc_${viceCaptainPlayer.id}`,
            label: 'Vice-Captain',
            data: viceCaptainPlayer,
          });
        }

        let squadCount = 0;
        squadPlayers.forEach((p) => {
          if (shownPlayerIds.has(p.id)) return;
          shownPlayerIds.add(p.id);
          squadCount += 1;
          slides.push({
            type: 'player',
            category: 'squad',
            key: `squad_${p.id}`,
            label: `Player ${squadCount}`,
            data: p,
          });
        });

        return slides;
      })()
    : [];

  const safePreviewIndex = previewSlides.length > 0 ? Math.min(previewSlideIndex, previewSlides.length - 1) : 0;
  const activePreviewSlide = previewSlides[safePreviewIndex] || null;

  useEffect(() => {
    if (!previewOpen || previewSlides.length <= 1) return undefined;
    const handlePreviewKeys = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') {
        e.preventDefault();
        setPreviewSlideIndex((prev) => (prev + 1) % previewSlides.length);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        setPreviewSlideIndex((prev) => (prev - 1 + previewSlides.length) % previewSlides.length);
      }
    };
    window.addEventListener('keydown', handlePreviewKeys);
    return () => window.removeEventListener('keydown', handlePreviewKeys);
  }, [previewOpen, previewSlides.length]);

  useEffect(() => {
    if (!previewOpen || !previewAutoPlay || previewSlides.length <= 1) return undefined;
    const timer = setInterval(() => {
      setPreviewSlideIndex((prev) => (prev + 1) % previewSlides.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [previewOpen, previewAutoPlay, previewSlides.length]);

  if (loading) return <Loader message="LOADING TEAM SHOWCASE..." />;

  if (!activeAuction) {
    return (
      <div
        style={{
          height: '100vh',
          maxHeight: '100vh',
          overflow: 'hidden',
          background: 'radial-gradient(ellipse at top, #0f172a 0%, #030712 100%)',
          color: '#fff',
          display: 'flex',
          flexDirection: 'column',
          padding: '20px 28px',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '12px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <img src={defaultAuctionLogo} alt="CAP" style={{ height: '42px', borderRadius: '8px' }} />
            <div>
              <h1 style={{ margin: 0, fontSize: '1.4rem', color: 'var(--accent-gold)', letterSpacing: '2px' }}>TEAM DETAILS SHOWCASE SCREEN</h1>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'rgba(255,255,255,0.6)' }}>
                {auctionCode ? `No tournament found for code "${auctionCode}". Choose a tournament below:` : 'Select a tournament to display teams, owners, captains & squads'}
              </p>
            </div>
          </div>
          <Link to="/" className="btn btn-outline" style={{ padding: '0.45rem 1rem', fontSize: '0.85rem' }}>Home</Link>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.25rem', alignContent: 'start' }}>
          {allAuctions.length === 0 ? (
            <div className="glass-panel" style={{ padding: '3rem', gridColumn: '1 / -1', textAlign: 'center' }}>
              <p style={{ color: 'rgba(255,255,255,0.5)', margin: 0 }}>No tournaments available.</p>
            </div>
          ) : (
            allAuctions.map((a) => (
              <Link
                key={a.id}
                to={`/team-showcase?code=${encodeURIComponent(a.auction_code)}`}
                className="glass-panel"
                style={{
                  padding: '1.5rem',
                  textDecoration: 'none',
                  color: '#fff',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.85rem',
                  border: '1px solid rgba(255,215,0,0.25)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 'bold', color: a.status === 'running' ? '#f87171' : 'var(--accent-green)' }}>
                    {a.status === 'running' ? '🔴 LIVE' : a.status === 'registration_open' ? '🟢 OPEN' : '⚪ ENDED'}
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--accent-gold)', fontWeight: 'bold' }}>{a.auction_code}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                  <img
                    src={a.auction_logo || a.logo_url || defaultAuctionLogo}
                    alt={a.auction_name}
                    onError={(e) => { if (e.target.src !== defaultAuctionLogo) e.target.src = defaultAuctionLogo; }}
                    style={{ width: '44px', height: '44px', objectFit: 'contain', borderRadius: '8px', background: 'rgba(255,255,255,0.05)' }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.auction_name}</h3>
                    <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.55)' }}>{a.venue || 'Cricket Tournament'}</div>
                  </div>
                </div>
                <div style={{ marginTop: 'auto', textAlign: 'right', color: 'var(--accent-gold)', fontWeight: 'bold', fontSize: '0.85rem' }}>
                  Open Team Screen →
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
    );
  }

  const openTeamPreview = () => {
    if (!selectedTeam) return;
    setPreviewSlideIndex(0);
    setPreviewAutoPlay(false);
    setPreviewOpen(true);
  };

  const navigateTeam = (dir) => {
    if (teams.length <= 1 || selectedIndex < 0) return;
    const nextIdx = (selectedIndex + dir + teams.length) % teams.length;
    setSelectedTeamId(teams[nextIdx].id);
  };

  // Split team name so first word is crisp white and rest is gold (like reference)
  const teamNameWords = (selectedTeam?.team_name || '').trim().split(/\s+/);
  const teamFirstWord = teamNameWords[0] || '';
  const teamRestWords = teamNameWords.slice(1).join(' ');

  const visibleOwners = ownersList.slice(0, 4);
  const visibleIcons = iconPlayers.slice(0, 3);
  const visibleSquad = squadPlayers.slice(0, 13);

  return (
    <div
      style={{
        height: '100vh',
        maxHeight: '100vh',
        width: '100%',
        overflow: 'hidden',
        background: 'radial-gradient(ellipse at 55% 0%, #1a2448 0%, #090e21 45%, #030612 100%)',
        color: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        padding: 'clamp(6px, 1vh, 12px) clamp(10px, 1.3vw, 18px)',
        boxSizing: 'border-box',
        gap: 'clamp(6px, 0.9vh, 10px)',
      }}
    >
      {/* TOP HEADER: Auction Logo, Name & Controls */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          paddingBottom: 'clamp(5px, 0.7vh, 8px)',
          borderBottom: '1px solid rgba(255, 215, 0, 0.25)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
          <img
            src={activeAuction?.auction_logo || activeAuction?.logo_url || defaultAuctionLogo}
            alt={activeAuction?.auction_name || 'Auction'}
            onError={(e) => {
              if (e.target.src !== defaultAuctionLogo) e.target.src = defaultAuctionLogo;
            }}
            style={{
              height: 'clamp(34px, 4.8vh, 48px)',
              width: 'auto',
              maxWidth: '80px',
              objectFit: 'contain',
              borderRadius: '8px',
              background: 'rgba(255,255,255,0.04)',
              padding: '2px',
              flexShrink: 0,
            }}
          />
          <h1
            style={{
              margin: 0,
              fontSize: 'clamp(0.95rem, 1.7vw, 1.45rem)',
              fontWeight: 900,
              letterSpacing: '1.8px',
              textTransform: 'uppercase',
              color: '#ffd700',
              textShadow: '0 2px 10px rgba(0,0,0,0.6)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {activeAuction?.auction_name}
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          {selectedTeam && (
            <button
              type="button"
              onClick={openTeamPreview}
              style={{
                background: 'linear-gradient(135deg, #ffd700, #f59e0b)',
                border: 'none',
                color: '#000',
                borderRadius: '8px',
                padding: '5px 12px',
                fontSize: '0.78rem',
                fontWeight: 900,
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'pointer',
                boxShadow: '0 0 16px rgba(255, 215, 0, 0.35)',
                whiteSpace: 'nowrap',
              }}
            >
              <MonitorPlay size={14} /> Team Preview
            </button>
          )}
          {teams.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => navigateTeam(-1)}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  color: '#fff',
                  borderRadius: '8px',
                  padding: '5px 10px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                  cursor: 'pointer',
                }}
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                type="button"
                onClick={() => navigateTeam(1)}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  color: '#fff',
                  borderRadius: '8px',
                  padding: '5px 10px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                  cursor: 'pointer',
                }}
              >
                Next <ChevronRight size={14} />
              </button>
              <button
                type="button"
                onClick={() => setAutoSlide((prev) => !prev)}
                style={{
                  background: autoSlide ? 'rgba(57, 255, 20, 0.16)' : 'rgba(255, 215, 0, 0.15)',
                  border: `1px solid ${autoSlide ? '#39ff14' : 'rgba(255, 215, 0, 0.5)'}`,
                  color: autoSlide ? '#39ff14' : '#ffd700',
                  borderRadius: '8px',
                  padding: '5px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {autoSlide ? <Pause size={13} /> : <Play size={13} />}
                {autoSlide ? 'Auto: ON' : 'Auto Slide'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => fetchData(false)}
            style={{
              background: 'rgba(99, 102, 241, 0.25)',
              border: '1px solid rgba(129, 140, 248, 0.45)',
              color: '#e0e7ff',
              borderRadius: '8px',
              padding: '5px 11px',
              fontSize: '0.78rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} /> Sync
          </button>
        </div>
      </header>

      {/* MAIN SINGLE-SCREEN BODY */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: 'clamp(210px, 18.5vw, 275px) 1fr',
          gap: 'clamp(10px, 1.2vw, 16px)',
          overflow: 'hidden',
        }}
      >
        {/* LEFT SIDEBAR: Participating Teams + Bottom Tournament Badge */}
        <aside
          style={{
            background: 'linear-gradient(180deg, rgba(17, 24, 52, 0.9) 0%, rgba(7, 11, 28, 0.95) 100%)',
            border: '1px solid rgba(129, 140, 248, 0.25)',
            borderRadius: '14px',
            padding: 'clamp(8px, 1vh, 12px)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            minHeight: 0,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              fontSize: '0.76rem',
              fontWeight: 900,
              color: '#ffd700',
              letterSpacing: '1.2px',
              textTransform: 'uppercase',
              paddingBottom: '6px',
              borderBottom: '1px solid rgba(255,255,255,0.1)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexShrink: 0,
            }}
          >
            <span>🏆 Participating Teams</span>
            <span style={{ color: '#cbd5e1' }}>({teams.length})</span>
          </div>

          {/* Teams List */}
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: 'grid',
              gridTemplateColumns: teams.length > 11 ? '1fr 1fr' : '1fr',
              gridAutoRows: '1fr',
              gap: teams.length > 9 ? '5px' : '7px',
              overflow: 'hidden',
            }}
          >
            {teams.map((team) => {
              const isSelected = selectedTeam?.id === team.id;
              const tPlayers = allPlayers.filter((p) => p.team_id === team.id);
              const tPlaying = tPlayers.filter(
                (p) => !p.is_owner || p.is_captain || p.is_icon || p.id == team.captain_id || p.id == team.vice_captain_id || Number(p.sold_price) > 0 || p.auction_status === 'sold'
              );
              const tSpent = tPlayers.reduce((sum, p) => sum + (Number(p.sold_price) || 0), 0);
              const tRem = Math.max(0, maxBudget - tSpent);

              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => setSelectedTeamId(team.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: teams.length > 11 ? '6px' : '9px',
                    padding: teams.length > 9 ? '4px 8px' : '6px 10px',
                    borderRadius: '10px',
                    border: isSelected ? '1.5px solid #ffd700' : '1px solid rgba(255,255,255,0.08)',
                    background: isSelected
                      ? 'linear-gradient(135deg, rgba(255, 215, 0, 0.22), rgba(30, 41, 79, 0.92))'
                      : 'rgba(255, 255, 255, 0.035)',
                    color: '#fff',
                    cursor: 'pointer',
                    textAlign: 'left',
                    minHeight: 0,
                    overflow: 'hidden',
                    boxShadow: isSelected ? '0 0 16px rgba(255, 215, 0, 0.25)' : 'none',
                    transition: 'all 0.2s ease',
                  }}
                >
                  {team.logo_url ? (
                    <img
                      src={getOptimizedImageUrl(team.logo_url, 120)}
                      alt={team.team_name}
                      style={{
                        width: teams.length > 9 ? '28px' : '34px',
                        height: teams.length > 9 ? '28px' : '34px',
                        borderRadius: '7px',
                        objectFit: 'contain',
                        background: '#fff',
                        padding: '2px',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: teams.length > 9 ? '28px' : '34px',
                        height: teams.length > 9 ? '28px' : '34px',
                        borderRadius: '7px',
                        background: isSelected ? '#ffd700' : 'rgba(255,215,0,0.2)',
                        color: isSelected ? '#000' : '#ffd700',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 900,
                        fontSize: '0.72rem',
                        flexShrink: 0,
                      }}
                    >
                      {getInitials(team.team_name, 'TM')}
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: teams.length > 11 ? '0.72rem' : 'clamp(0.76rem, 0.92vw, 0.88rem)',
                        fontWeight: isSelected ? 900 : 700,
                        color: isSelected ? '#ffd700' : '#f8fafc',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {team.team_name}
                    </div>
                    {teams.length <= 11 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.67rem', color: '#94a3b8', marginTop: '1px' }}>
                        <span>👥 {tPlaying.length}/{maxPlayers}</span>
                        {maxBudget > 0 && <span style={{ color: '#39ff14', fontWeight: 800 }}>{formatRupeesCompact(tRem)}</span>}
                      </div>
                    )}
                  </div>

                  {isSelected && teams.length <= 11 && (
                    <ChevronRight size={15} color="#ffd700" style={{ flexShrink: 0 }} />
                  )}
                </button>
              );
            })}
          </div>

          {/* Bottom Sidebar Tournament Crest */}
          <div
            style={{
              background: 'linear-gradient(135deg, rgba(255, 215, 0, 0.16) 0%, rgba(15, 23, 42, 0.9) 100%)',
              border: '1px solid rgba(255, 215, 0, 0.35)',
              borderRadius: '10px',
              padding: '8px 10px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              flexShrink: 0,
            }}
          >
            <img
              src={activeAuction?.auction_logo || activeAuction?.logo_url || defaultAuctionLogo}
              alt="Tournament"
              onError={(e) => { if (e.target.src !== defaultAuctionLogo) e.target.src = defaultAuctionLogo; }}
              style={{ width: '36px', height: '36px', objectFit: 'contain', borderRadius: '6px', flexShrink: 0 }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 900, color: '#ffd700', textTransform: 'uppercase', lineHeight: 1.2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {activeAuction?.auction_name}
              </div>
              {activeAuction?.venue && (
                <div style={{ fontSize: '0.62rem', color: '#cbd5e1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '1px' }}>
                  📍 {activeAuction.venue}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* RIGHT STAGE: Selected Franchise Slide */}
        <section
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'clamp(6px, 0.9vh, 10px)',
            minHeight: 0,
            overflow: 'hidden',
          }}
        >
          {!selectedTeam ? (
            <div className="glass-panel" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
              Select a team from the sidebar to display details.
            </div>
          ) : (
            <>
              {/* TIER 1: FRANCHISE HERO BANNER + RIGHT-SIDE PURSE STATS */}
              <div
                style={{
                  background: 'linear-gradient(125deg, rgba(24, 34, 68, 0.94) 0%, rgba(11, 17, 38, 0.96) 55%, rgba(30, 27, 75, 0.85) 100%)',
                  border: '1.5px solid rgba(255, 215, 0, 0.4)',
                  borderRadius: '14px',
                  padding: 'clamp(8px, 1.1vh, 13px) clamp(12px, 1.5vw, 20px)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                  boxShadow: '0 10px 30px rgba(0,0,0,0.45), inset 0 0 30px rgba(255, 215, 0, 0.06)',
                  flexShrink: 0,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 'clamp(10px, 1.3vw, 16px)', minWidth: 0, flex: '1 1 auto' }}>
                  {selectedTeam.logo_url ? (
                    <img
                      src={getOptimizedImageUrl(selectedTeam.logo_url, 260)}
                      alt={selectedTeam.team_name}
                      style={{
                        width: 'clamp(54px, 7.6vh, 78px)',
                        height: 'clamp(54px, 7.6vh, 78px)',
                        borderRadius: '14px',
                        objectFit: 'contain',
                        background: '#ffffff',
                        padding: '4px',
                        border: '2.5px solid #ffd700',
                        boxShadow: '0 0 22px rgba(255, 215, 0, 0.35)',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 'clamp(54px, 7.6vh, 78px)',
                        height: 'clamp(54px, 7.6vh, 78px)',
                        borderRadius: '14px',
                        background: 'linear-gradient(135deg, rgba(255,215,0,0.22), rgba(56,189,248,0.12))',
                        border: '2.5px solid #ffd700',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 'clamp(1.3rem, 2.2vw, 2rem)',
                        fontWeight: 900,
                        color: '#ffd700',
                        flexShrink: 0,
                      }}
                    >
                      {getInitials(selectedTeam.team_name, 'TM')}
                    </div>
                  )}

                  <div style={{ minWidth: 0 }}>
                    <span
                      style={{
                        display: 'inline-block',
                        background: 'rgba(129, 140, 248, 0.22)',
                        border: '1px solid rgba(129, 140, 248, 0.45)',
                        color: '#c7d2fe',
                        fontSize: '0.6rem',
                        fontWeight: 800,
                        letterSpacing: '2px',
                        padding: '2px 8px',
                        borderRadius: '20px',
                        textTransform: 'uppercase',
                      }}
                    >
                      Franchise Profile
                    </span>
                    <h2
                      style={{
                        margin: '3px 0 2px 0',
                        fontSize: 'clamp(1.25rem, 2.1vw, 2rem)',
                        fontWeight: 900,
                        textTransform: 'uppercase',
                        lineHeight: 1.08,
                        letterSpacing: '1px',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      <span style={{ color: '#ffffff' }}>{teamFirstWord}</span>
                      {teamRestWords && <span style={{ color: '#ffd700' }}> {teamRestWords}</span>}
                    </h2>
                    <div style={{ fontSize: '0.72rem', color: '#cbd5e1', letterSpacing: '1.6px', fontWeight: 700, textTransform: 'uppercase' }}>
                      Squad: {playingSquad.length} / {maxPlayers} Players
                    </div>
                  </div>
                </div>

                {/* Right Side of Auction/Franchise Card: Max Bid, Total Purse Spent & Remaining Purse */}
                <div style={{ display: 'flex', alignItems: 'stretch', gap: 'clamp(6px, 0.8vw, 12px)', flexShrink: 0 }}>
                  <div
                    style={{
                      background: 'rgba(255, 215, 0, 0.08)',
                      border: '1px solid rgba(255, 215, 0, 0.35)',
                      borderRadius: '10px',
                      padding: '6px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <span style={{ fontSize: 'clamp(1rem, 1.5vw, 1.35rem)' }}>🔨</span>
                    <div>
                      <div style={{ fontSize: '0.58rem', color: '#94a3b8', fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase' }}>Max Bid</div>
                      <div style={{ fontSize: 'clamp(0.85rem, 1.15vw, 1.12rem)', fontWeight: 900, color: '#ffd700', whiteSpace: 'nowrap' }}>
                        {formatRupeesCompact(maxBid)}
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      background: 'rgba(56, 189, 248, 0.08)',
                      border: '1px solid rgba(56, 189, 248, 0.35)',
                      borderRadius: '10px',
                      padding: '6px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <span style={{ fontSize: 'clamp(1rem, 1.5vw, 1.35rem)' }}>💳</span>
                    <div>
                      <div style={{ fontSize: '0.58rem', color: '#94a3b8', fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase' }}>Total Purse Spent</div>
                      <div style={{ fontSize: 'clamp(0.85rem, 1.15vw, 1.12rem)', fontWeight: 900, color: '#ffffff', whiteSpace: 'nowrap' }}>
                        {formatRupeesCompact(spent)}
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      background: 'linear-gradient(135deg, rgba(49, 25, 92, 0.78), rgba(17, 24, 52, 0.95))',
                      border: '1.5px solid rgba(57, 255, 20, 0.45)',
                      borderRadius: '10px',
                      padding: '6px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      boxShadow: '0 0 16px rgba(57, 255, 20, 0.12)',
                    }}
                  >
                    <span style={{ fontSize: 'clamp(1rem, 1.5vw, 1.35rem)' }}>💰</span>
                    <div>
                      <div style={{ fontSize: '0.58rem', color: '#39ff14', fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase' }}>Remaining Purse</div>
                      <div style={{ fontSize: 'clamp(0.85rem, 1.15vw, 1.12rem)', fontWeight: 900, color: '#39ff14', whiteSpace: 'nowrap' }}>
                        {formatRupeesCompact(remaining)}
                        {remaining > 0 && (
                          <span style={{ fontSize: '0.62rem', color: '#cbd5e1', fontWeight: 600, marginLeft: '5px' }}>
                            ({formatIndianCurrencyWords(remaining)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* TIER 2: BIG SQUARE OWNERS PHOTO CARDS */}
              <div
                style={{
                  flex: '1.25 1 0',
                  minHeight: 0,
                  background: 'rgba(13, 20, 44, 0.85)',
                  border: '1px solid rgba(255, 215, 0, 0.28)',
                  borderRadius: '14px',
                  padding: 'clamp(7px, 1vh, 11px) clamp(10px, 1.2vw, 16px)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                  overflow: 'hidden',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 900, letterSpacing: '1.6px', color: '#ffd700', textTransform: 'uppercase' }}>
                    👑 OWNERS ({ownersList.length})
                  </span>
                  {ownersList.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setModalCategory('owners')}
                      style={{
                        background: 'rgba(255,255,255,0.08)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        color: '#fff',
                        borderRadius: '20px',
                        padding: '2px 10px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      View All Owners →
                    </button>
                  )}
                </div>

                {ownersList.length === 0 ? (
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontStyle: 'italic', fontSize: '0.9rem' }}>
                    No team owners assigned yet.
                  </div>
                ) : (
                  <div
                    style={{
                      flex: 1,
                      minHeight: 0,
                      display: 'flex',
                      alignItems: 'stretch',
                      justifyContent: 'flex-start',
                      gap: 'clamp(10px, 1.3vw, 18px)',
                      overflow: 'hidden',
                    }}
                  >
                    {visibleOwners.map((owner, idx) => (
                      <PortraitCard
                        key={owner.id}
                        photoUrl={owner.photo_url}
                        name={owner.name}
                        subtitle={owner.subtitle}
                        initials={getInitials(owner.name, 'OW')}
                        badgeIcon={idx === 0 ? '👑' : null}
                        accentColor="#ffd700"
                        borderColor={idx === 0 ? '#ffd700' : 'rgba(57, 255, 20, 0.45)'}
                        glowColor="rgba(255, 215, 0, 0.2)"
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* TIER 3: ICON PLAYERS SQUARE CARDS (LEFT) + CAPTAIN SQUARE SPOTLIGHT (RIGHT) */}
              <div
                style={{
                  flex: '1.2 1 0',
                  minHeight: 0,
                  display: 'grid',
                  gridTemplateColumns: '1.9fr 1fr',
                  gap: 'clamp(8px, 1vw, 14px)',
                  overflow: 'hidden',
                }}
              >
                {/* Left: Icon Players */}
                <div
                  style={{
                    background: 'rgba(13, 20, 44, 0.85)',
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                    borderRadius: '14px',
                    padding: 'clamp(7px, 1vh, 11px) clamp(10px, 1.2vw, 16px)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '7px',
                    minHeight: 0,
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 900, letterSpacing: '1.6px', color: '#ffd700', textTransform: 'uppercase' }}>
                      ⭐ ICON PLAYERS ({iconPlayers.length})
                    </span>
                    {iconPlayers.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setModalCategory('icons')}
                        style={{
                          background: 'rgba(255,255,255,0.08)',
                          border: '1px solid rgba(255,255,255,0.2)',
                          color: '#fff',
                          borderRadius: '20px',
                          padding: '2px 10px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        View All Icon Players →
                      </button>
                    )}
                  </div>

                  {iconPlayers.length === 0 ? (
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontStyle: 'italic', fontSize: '0.85rem' }}>
                      No icon players assigned yet.
                    </div>
                  ) : (
                    <div
                      style={{
                        flex: 1,
                        minHeight: 0,
                        display: 'flex',
                        alignItems: 'stretch',
                        justifyContent: 'flex-start',
                        gap: 'clamp(10px, 1.2vw, 16px)',
                        overflow: 'hidden',
                      }}
                    >
                      {visibleIcons.map((p) => (
                        <PortraitCard
                          key={p.id}
                          photoUrl={p.players?.photo_url}
                          name={`${p.players?.first_name || ''} ${p.players?.last_name || ''}`.trim() || 'Icon Player'}
                          subtitle={Number(p.sold_price) > 0 ? `${p.players?.player_role || 'Icon'} • ${formatRupeesCompact(p.sold_price)}` : (p.players?.player_role || 'Icon Player')}
                          initials={getPlayerInitials(p.players)}
                          accentColor="#38bdf8"
                          borderColor="rgba(56, 189, 248, 0.55)"
                          glowColor="rgba(56, 189, 248, 0.22)"
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Right: Captain Square Spotlight */}
                <div
                  style={{
                    background: 'linear-gradient(145deg, rgba(45, 34, 8, 0.6) 0%, rgba(13, 20, 44, 0.92) 100%)',
                    border: '1.5px solid rgba(255, 215, 0, 0.55)',
                    borderRadius: '14px',
                    padding: 'clamp(7px, 1vh, 11px) clamp(10px, 1.2vw, 16px)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '7px',
                    minHeight: 0,
                    overflow: 'hidden',
                    boxShadow: '0 0 24px rgba(255, 215, 0, 0.14)',
                  }}
                >
                  <div style={{ fontSize: '0.78rem', fontWeight: 900, letterSpacing: '1.6px', color: '#ffd700', textTransform: 'uppercase', flexShrink: 0 }}>
                    👑 {captainPlayer && selectedTeam && captainPlayer.id == selectedTeam.vice_captain_id && captainPlayer.id != selectedTeam.captain_id && !captainPlayer.is_captain ? 'VICE-CAPTAIN' : 'CAPTAIN'}
                  </div>

                  {!captainPlayer ? (
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontStyle: 'italic', fontSize: '0.85rem' }}>
                      Captain not assigned yet.
                    </div>
                  ) : (
                    <div style={{ flex: 1, minHeight: 0, display: 'flex', justifyContent: 'center' }}>
                      <PortraitCard
                        photoUrl={captainPlayer.players?.photo_url}
                        name={`${captainPlayer.players?.first_name || ''} ${captainPlayer.players?.last_name || ''}`.trim() || 'Captain'}
                        subtitle={
                          captainPlayer.id == selectedTeam.vice_captain_id && captainPlayer.id != selectedTeam.captain_id && !captainPlayer.is_captain
                            ? 'Team Vice-Captain'
                            : 'Team Captain'
                        }
                        initials={getPlayerInitials(captainPlayer.players)}
                        badgeIcon="👑"
                        accentColor="#ffd700"
                        borderColor="#ffd700"
                        glowColor="rgba(255, 215, 0, 0.3)"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* TIER 4: SQUAD PLAYERS CIRCULAR AVATARS ROW (Uses Extra Freed Space Cleanly) */}
              <div
                style={{
                  flex: '0.75 1 0',
                  minHeight: '98px',
                  background: 'rgba(13, 20, 44, 0.85)',
                  border: '1px solid rgba(129, 140, 248, 0.28)',
                  borderRadius: '14px',
                  padding: 'clamp(7px, 1vh, 11px) clamp(10px, 1.2vw, 16px)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '6px',
                  overflow: 'hidden',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
                  <span style={{ fontSize: '0.76rem', fontWeight: 900, letterSpacing: '1.6px', color: '#c7d2fe', textTransform: 'uppercase' }}>
                    👥 SQUAD PLAYERS ({squadPlayers.length})
                  </span>
                  {squadPlayers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setModalCategory('squad')}
                      style={{
                        background: 'rgba(255,255,255,0.08)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        color: '#fff',
                        borderRadius: '20px',
                        padding: '2px 10px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      View All Squad →
                    </button>
                  )}
                </div>

                {squadPlayers.length === 0 ? (
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontStyle: 'italic', fontSize: '0.84rem' }}>
                    No squad players assigned yet.
                  </div>
                ) : (
                  <div
                    style={{
                      flex: 1,
                      minHeight: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-start',
                      gap: 'clamp(12px, 1.4vw, 22px)',
                      overflow: 'hidden',
                    }}
                  >
                    {visibleSquad.map((p) => (
                      <div
                        key={p.id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '4px',
                          width: 'clamp(56px, 6.2vw, 80px)',
                          flexShrink: 0,
                        }}
                      >
                        {p.players?.photo_url ? (
                          <img
                            src={getOptimizedImageUrl(p.players.photo_url, 160)}
                            alt={p.players?.first_name}
                            style={{
                              width: 'clamp(42px, 6vh, 62px)',
                              height: 'clamp(42px, 6vh, 62px)',
                              borderRadius: '50%',
                              objectFit: 'contain',
                              objectPosition: 'center center',
                              border: '2px solid #38bdf8',
                              boxShadow: '0 0 12px rgba(56, 189, 248, 0.3)',
                              background: '#090d16',
                              flexShrink: 0,
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 'clamp(42px, 6vh, 62px)',
                              height: 'clamp(42px, 6vh, 62px)',
                              borderRadius: '50%',
                              background: 'rgba(56, 189, 248, 0.16)',
                              border: '2px solid #38bdf8',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 900,
                              fontSize: '0.82rem',
                              color: '#38bdf8',
                              flexShrink: 0,
                            }}
                          >
                            {getPlayerInitials(p.players)}
                          </div>
                        )}
                        <div
                          style={{
                            fontSize: 'clamp(0.68rem, 0.82vw, 0.8rem)',
                            fontWeight: 700,
                            color: '#e2e8f0',
                            textAlign: 'center',
                            width: '100%',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            lineHeight: 1.2,
                          }}
                          title={`${p.players?.first_name || ''} ${p.players?.last_name || ''}`}
                        >
                          {p.players?.first_name || 'Player'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* FULL-SCREEN TEAM PREVIEW SLIDESHOW POPUP */}
      {previewOpen && selectedTeam && activePreviewSlide && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'radial-gradient(ellipse at 50% 10%, #172554 0%, #070d20 55%, #02040a 100%)',
            color: '#fff',
            display: 'flex',
            flexDirection: 'column',
            padding: 'clamp(12px, 1.8vh, 22px) clamp(16px, 2.5vw, 36px)',
            boxSizing: 'border-box',
            overflow: 'hidden',
          }}
        >
          {/* Popup Header: Auction Logo + Name (Left) & Team Logo + Name + Controls (Right) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              paddingBottom: 'clamp(10px, 1.4vh, 16px)',
              borderBottom: '1.5px solid rgba(255, 215, 0, 0.3)',
              flexShrink: 0,
              flexWrap: 'wrap',
            }}
          >
            {/* Auction Branding */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
              <img
                src={activeAuction?.auction_logo || activeAuction?.logo_url || defaultAuctionLogo}
                alt={activeAuction?.auction_name}
                onError={(e) => { if (e.target.src !== defaultAuctionLogo) e.target.src = defaultAuctionLogo; }}
                style={{ height: 'clamp(40px, 5.8vh, 58px)', width: 'auto', maxWidth: '90px', objectFit: 'contain', borderRadius: '8px', background: 'rgba(255,255,255,0.05)', padding: '2px' }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.68rem', color: '#38bdf8', fontWeight: 800, letterSpacing: '2px', textTransform: 'uppercase' }}>
                  Tournament Presentation
                </div>
                <div style={{ fontSize: 'clamp(0.95rem, 1.6vw, 1.4rem)', fontWeight: 900, color: '#fff', textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {activeAuction?.auction_name}
                </div>
              </div>
            </div>

            {/* Selected Team Branding */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(255,215,0,0.08)', border: '1px solid rgba(255,215,0,0.35)', borderRadius: '12px', padding: '6px 14px' }}>
              {selectedTeam.logo_url ? (
                <img
                  src={getOptimizedImageUrl(selectedTeam.logo_url, 150)}
                  alt={selectedTeam.team_name}
                  style={{ width: '40px', height: '40px', objectFit: 'contain', borderRadius: '8px', background: '#fff', padding: '2px' }}
                />
              ) : (
                <div style={{ width: '40px', height: '40px', borderRadius: '8px', background: '#ffd700', color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900 }}>
                  {getInitials(selectedTeam.team_name, 'TM')}
                </div>
              )}
              <div>
                <div style={{ fontSize: '0.62rem', color: '#ffd700', fontWeight: 800, letterSpacing: '1.5px', textTransform: 'uppercase' }}>Team</div>
                <div style={{ fontSize: 'clamp(0.95rem, 1.4vw, 1.25rem)', fontWeight: 900, color: '#ffd700', textTransform: 'uppercase' }}>
                  {selectedTeam.team_name}
                </div>
              </div>
            </div>

            {/* Popup Playback Controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#cbd5e1', background: 'rgba(255,255,255,0.08)', padding: '6px 12px', borderRadius: '8px' }}>
                {safePreviewIndex + 1} / {previewSlides.length}
              </span>
              {previewSlides.length > 1 && (
                <button
                  type="button"
                  onClick={() => setPreviewAutoPlay((prev) => !prev)}
                  style={{
                    background: previewAutoPlay ? 'rgba(57, 255, 20, 0.16)' : 'rgba(255, 215, 0, 0.14)',
                    border: `1px solid ${previewAutoPlay ? '#39ff14' : '#ffd700'}`,
                    color: previewAutoPlay ? '#39ff14' : '#ffd700',
                    borderRadius: '8px',
                    padding: '6px 12px',
                    fontSize: '0.8rem',
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    cursor: 'pointer',
                  }}
                >
                  {previewAutoPlay ? <Pause size={14} /> : <Play size={14} />}
                  {previewAutoPlay ? 'Pause' : 'Auto Play'}
                </button>
              )}
              <button
                type="button"
                onClick={() => { setPreviewOpen(false); setPreviewAutoPlay(false); }}
                style={{
                  background: 'rgba(239, 68, 68, 0.2)',
                  border: '1px solid #ef4444',
                  color: '#fff',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  cursor: 'pointer',
                }}
              >
                <X size={15} /> Close
              </button>
            </div>
          </div>

          {/* Popup Slide Content Stage */}
          <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'clamp(12px, 2vw, 28px)', padding: 'clamp(10px, 2vh, 24px) 0', position: 'relative' }}>
            {previewSlides.length > 1 && (
              <button
                type="button"
                onClick={() => setPreviewSlideIndex((prev) => (prev - 1 + previewSlides.length) % previewSlides.length)}
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.08)',
                  border: '1.5px solid rgba(255, 215, 0, 0.45)',
                  color: '#ffd700',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
                title="Previous Slide (Left Arrow)"
              >
                <ChevronLeft size={28} />
              </button>
            )}

            {/* SLIDE TYPE 1: TEAM INTRO SLIDE */}
            {activePreviewSlide.type === 'team' && (
              <div
                key={activePreviewSlide.key}
                style={{
                  flex: 1,
                  maxWidth: '1050px',
                  height: '100%',
                  maxHeight: '560px',
                  background: 'linear-gradient(145deg, rgba(15, 23, 42, 0.92), rgba(7, 13, 30, 0.96))',
                  border: '2px solid rgba(255, 215, 0, 0.5)',
                  borderRadius: '24px',
                  padding: 'clamp(20px, 3vh, 40px)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  gap: 'clamp(14px, 2.2vh, 26px)',
                  boxShadow: '0 24px 60px rgba(0,0,0,0.65), 0 0 50px rgba(255, 215, 0, 0.16)',
                }}
              >
                <span style={{ background: 'rgba(255, 215, 0, 0.16)', border: '1px solid #ffd700', color: '#ffd700', padding: '4px 16px', borderRadius: '20px', fontSize: '0.82rem', fontWeight: 900, letterSpacing: '2.5px', textTransform: 'uppercase' }}>
                  Franchise Presentation
                </span>

                {selectedTeam.logo_url ? (
                  <img
                    src={getOptimizedImageUrl(selectedTeam.logo_url, 500)}
                    alt={selectedTeam.team_name}
                    style={{
                      width: 'clamp(140px, 24vh, 230px)',
                      height: 'clamp(140px, 24vh, 230px)',
                      objectFit: 'contain',
                      borderRadius: '24px',
                      background: '#ffffff',
                      padding: '12px',
                      border: '4px solid #ffd700',
                      boxShadow: '0 0 40px rgba(255, 215, 0, 0.4)',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 'clamp(140px, 24vh, 230px)',
                      height: 'clamp(140px, 24vh, 230px)',
                      borderRadius: '24px',
                      background: 'linear-gradient(135deg, rgba(255,215,0,0.22), rgba(56,189,248,0.14))',
                      border: '4px solid #ffd700',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '4.5rem',
                      fontWeight: 900,
                      color: '#ffd700',
                    }}
                  >
                    {getInitials(selectedTeam.team_name, 'TM')}
                  </div>
                )}

                <h2 style={{ margin: 0, fontSize: 'clamp(2rem, 4.5vw, 3.8rem)', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '2px', textShadow: '0 4px 18px rgba(0,0,0,0.7)' }}>
                  <span style={{ color: '#fff' }}>{teamFirstWord}</span>
                  {teamRestWords && <span style={{ color: '#ffd700' }}> {teamRestWords}</span>}
                </h2>

                <div style={{ display: 'flex', gap: 'clamp(10px, 1.5vw, 22px)', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <div style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.16)', borderRadius: '12px', padding: '10px 20px' }}>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 800, textTransform: 'uppercase' }}>Squad Size</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#fff' }}>{playingSquad.length} / {maxPlayers} Players</div>
                  </div>
                  <div style={{ background: 'rgba(255,215,0,0.08)', border: '1px solid rgba(255,215,0,0.35)', borderRadius: '12px', padding: '10px 20px' }}>
                    <div style={{ fontSize: '0.7rem', color: '#ffd700', fontWeight: 800, textTransform: 'uppercase' }}>Max Bid</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#ffd700' }}>{formatRupeesCompact(maxBid)}</div>
                  </div>
                  <div style={{ background: 'rgba(56,189,248,0.08)', border: '1px solid rgba(56,189,248,0.35)', borderRadius: '12px', padding: '10px 20px' }}>
                    <div style={{ fontSize: '0.7rem', color: '#38bdf8', fontWeight: 800, textTransform: 'uppercase' }}>Purse Spent</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#fff' }}>{formatRupeesCompact(spent)}</div>
                  </div>
                  <div style={{ background: 'rgba(57,255,20,0.08)', border: '1px solid rgba(57,255,20,0.4)', borderRadius: '12px', padding: '10px 20px' }}>
                    <div style={{ fontSize: '0.7rem', color: '#39ff14', fontWeight: 800, textTransform: 'uppercase' }}>Remaining Purse</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#39ff14' }}>{formatRupeesCompact(remaining)}</div>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE TYPE 2: OWNER SLIDE (ONE BY ONE) */}
            {activePreviewSlide.type === 'owner' && (() => {
              const owner = activePreviewSlide.data;
              return (
                <div
                  key={activePreviewSlide.key}
                  style={{
                    flex: 1,
                    maxWidth: '1050px',
                    height: '100%',
                    maxHeight: '540px',
                    background: 'linear-gradient(145deg, rgba(15, 23, 42, 0.94), rgba(6, 12, 28, 0.96))',
                    border: '2px solid rgba(57, 255, 20, 0.45)',
                    borderRadius: '24px',
                    padding: 'clamp(20px, 3vh, 36px)',
                    display: 'grid',
                    gridTemplateColumns: 'clamp(220px, 28vw, 380px) 1fr',
                    gap: 'clamp(20px, 3.5vw, 48px)',
                    alignItems: 'center',
                    boxShadow: '0 24px 60px rgba(0,0,0,0.65), 0 0 45px rgba(57, 255, 20, 0.14)',
                  }}
                >
                  {/* Square Owner Photo */}
                  <div style={{ width: '100%', aspectRatio: '1 / 1', borderRadius: '22px', overflow: 'hidden', border: '3px solid #39ff14', backgroundColor: '#070c1a', boxShadow: '0 0 32px rgba(57, 255, 20, 0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {owner.photo_url ? (
                      <img
                        src={getOptimizedImageUrl(owner.photo_url, 600)}
                        alt={owner.name}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    ) : (
                      <span style={{ fontSize: '5rem', fontWeight: 900, color: '#39ff14' }}>
                        {getInitials(owner.name, 'OW')}
                      </span>
                    )}
                  </div>

                  {/* Owner Details */}
                  <div style={{ minWidth: 0 }}>
                    <span style={{ display: 'inline-block', background: '#39ff14', color: '#000', padding: '5px 14px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 900, letterSpacing: '1.5px', textTransform: 'uppercase', marginBottom: '12px' }}>
                      👑 {activePreviewSlide.ownerIndex === 0 ? 'Team Owner' : `Co-Owner (${activePreviewSlide.ownerIndex + 1})`}
                    </span>

                    <h2 style={{ margin: '0 0 18px 0', fontSize: 'clamp(2rem, 4vw, 3.4rem)', fontWeight: 900, color: '#ffffff', textTransform: 'uppercase', lineHeight: 1.1, wordBreak: 'break-word' }}>
                      {owner.name}
                    </h2>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: 'clamp(1rem, 1.4vw, 1.25rem)' }}>
                      {owner.mobile && (
                        <div style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '12px', padding: '12px 16px' }}>
                          <span style={{ color: '#94a3b8', fontSize: '0.8rem', display: 'block', textTransform: 'uppercase', fontWeight: 700 }}>Contact Number</span>
                          <span style={{ color: '#39ff14', fontWeight: 800 }}>📞 {owner.mobile}</span>
                        </div>
                      )}
                      {owner.email && (
                        <div style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '12px', padding: '12px 16px' }}>
                          <span style={{ color: '#94a3b8', fontSize: '0.8rem', display: 'block', textTransform: 'uppercase', fontWeight: 700 }}>Email</span>
                          <span style={{ color: '#fff', fontWeight: 700 }}>✉️ {owner.email}</span>
                        </div>
                      )}
                      {owner.notes && (
                        <div style={{ background: 'rgba(255,215,0,0.08)', border: '1px solid rgba(255,215,0,0.28)', borderRadius: '12px', padding: '12px 16px' }}>
                          <span style={{ color: '#ffd700', fontSize: '0.8rem', display: 'block', textTransform: 'uppercase', fontWeight: 700 }}>Details</span>
                          <span style={{ color: '#fff', fontWeight: 700 }}>{owner.notes}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* SLIDE TYPE 3: ICON / CAPTAIN / PLAYER SLIDE (ONE BY ONE) */}
            {activePreviewSlide.type === 'player' && (() => {
              const p = activePreviewSlide.data;
              const cat = activePreviewSlide.category;
              const isCap = cat === 'captain' || (selectedTeam && p.id == selectedTeam.captain_id) || p.is_captain;
              const isVc = cat === 'vice_captain' || (selectedTeam && p.id == selectedTeam.vice_captain_id);
              const isIcon = cat === 'icon' || p.is_icon;
              const accent = isCap ? '#ffd700' : isIcon ? '#38bdf8' : '#39ff14';
              const age = calculateAge(p.players?.dob);
              const soldAmt = Number(p.sold_price) || 0;

              return (
                <div
                  key={activePreviewSlide.key}
                  style={{
                    flex: 1,
                    maxWidth: '1080px',
                    height: '100%',
                    maxHeight: '550px',
                    background: 'linear-gradient(145deg, rgba(15, 23, 42, 0.94), rgba(6, 12, 28, 0.96))',
                    border: `2px solid ${accent}88`,
                    borderRadius: '24px',
                    padding: 'clamp(18px, 2.6vh, 34px)',
                    display: 'grid',
                    gridTemplateColumns: 'clamp(220px, 28vw, 370px) 1fr',
                    gap: 'clamp(20px, 3.2vw, 44px)',
                    alignItems: 'center',
                    boxShadow: `0 24px 60px rgba(0,0,0,0.65), 0 0 45px ${accent}28`,
                  }}
                >
                  {/* Square Player Portrait */}
                  <div style={{ position: 'relative', width: '100%', aspectRatio: '1 / 1', borderRadius: '22px', overflow: 'hidden', border: `3px solid ${accent}`, backgroundColor: '#070c1a', boxShadow: `0 0 32px ${accent}44`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {p.player_number != null && (
                      <div style={{ position: 'absolute', top: '12px', left: '12px', background: '#ffd700', color: '#000', padding: '4px 12px', borderRadius: '8px', fontWeight: 900, fontSize: '1.1rem', zIndex: 2, boxShadow: '0 4px 12px rgba(0,0,0,0.6)' }}>
                        #{p.player_number}
                      </div>
                    )}
                    {p.players?.photo_url ? (
                      <img
                        src={getOptimizedImageUrl(p.players.photo_url, 600)}
                        alt={p.players?.first_name}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    ) : (
                      <span style={{ fontSize: '5rem', fontWeight: 900, color: accent }}>
                        {getPlayerInitials(p.players)}
                      </span>
                    )}
                  </div>

                  {/* Player Info & Bid Price */}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                      {isCap && (
                        <span style={{ background: '#ffd700', color: '#000', padding: '4px 12px', borderRadius: '20px', fontSize: '0.82rem', fontWeight: 900, letterSpacing: '1px' }}>
                          👑 TEAM CAPTAIN
                        </span>
                      )}
                      {isVc && (
                        <span style={{ background: '#38bdf8', color: '#000', padding: '4px 12px', borderRadius: '20px', fontSize: '0.82rem', fontWeight: 900, letterSpacing: '1px' }}>
                          ⭐ VICE-CAPTAIN
                        </span>
                      )}
                      {isIcon && (
                        <span style={{ background: '#f59e0b', color: '#000', padding: '4px 12px', borderRadius: '20px', fontSize: '0.82rem', fontWeight: 900, letterSpacing: '1px' }}>
                          ⚡ ICON PLAYER
                        </span>
                      )}
                      <span style={{ background: 'rgba(255,255,255,0.1)', border: `1px solid ${accent}66`, color: accent, padding: '4px 12px', borderRadius: '20px', fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase' }}>
                        {p.players?.player_role || 'PLAYER'}
                      </span>
                    </div>

                    <h2 style={{ margin: '0 0 14px 0', fontSize: 'clamp(1.9rem, 3.8vw, 3.2rem)', fontWeight: 900, color: '#fff', textTransform: 'uppercase', lineHeight: 1.1, wordBreak: 'break-word' }}>
                      {p.players?.first_name} <span style={{ color: accent }}>{p.players?.last_name}</span>
                    </h2>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
                      <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', padding: '10px 14px' }}>
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: 700 }}>Batting Style</div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#fff' }}>{p.players?.batting_style || 'N/A'}</div>
                      </div>
                      <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', padding: '10px 14px' }}>
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: 700 }}>Bowling Style</div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#fff' }}>{p.players?.bowling_style || 'N/A'}</div>
                      </div>
                      <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', padding: '10px 14px' }}>
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: 700 }}>Age</div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#fff' }}>{age != null ? `${age} Yrs` : 'N/A'}</div>
                      </div>
                      <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', padding: '10px 14px' }}>
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8', textTransform: 'uppercase', fontWeight: 700 }}>Village / Gaam</div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#fff' }}>{p.players?.area || 'N/A'}</div>
                      </div>
                    </div>

                    {/* Bid Price Highlight Box */}
                    <div
                      style={{
                        background: soldAmt > 0 ? 'rgba(57, 255, 20, 0.1)' : 'rgba(56, 189, 248, 0.1)',
                        border: `1.5px solid ${soldAmt > 0 ? '#39ff14' : '#38bdf8'}`,
                        borderRadius: '14px',
                        padding: '12px 18px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '0.72rem', color: soldAmt > 0 ? '#39ff14' : '#38bdf8', fontWeight: 800, letterSpacing: '1.5px', textTransform: 'uppercase' }}>
                          {isIcon ? 'Icon Retention / Bid Price' : 'Auction Bid Price'}
                        </div>
                        <div style={{ fontSize: 'clamp(1.3rem, 2.2vw, 1.9rem)', fontWeight: 900, color: soldAmt > 0 ? '#39ff14' : '#fff' }}>
                          {soldAmt > 0 ? formatRupeesCompact(soldAmt) : 'FREE (₹0)'}
                        </div>
                      </div>
                      {soldAmt > 0 && (
                        <div style={{ fontSize: '0.92rem', color: '#ffd700', fontWeight: 800, textAlign: 'right' }}>
                          {formatIndianCurrencyWords(soldAmt)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {previewSlides.length > 1 && (
              <button
                type="button"
                onClick={() => setPreviewSlideIndex((prev) => (prev + 1) % previewSlides.length)}
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.08)',
                  border: '1.5px solid rgba(255, 215, 0, 0.45)',
                  color: '#ffd700',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
                title="Next Slide (Right Arrow)"
              >
                <ChevronRight size={28} />
              </button>
            )}
          </div>

          {/* Bottom Slide Selector Pills */}
          {previewSlides.length > 1 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                flexWrap: 'wrap',
                paddingTop: '8px',
                borderTop: '1px solid rgba(255,255,255,0.08)',
                flexShrink: 0,
              }}
            >
              {previewSlides.map((slide, idx) => {
                const isActive = idx === safePreviewIndex;
                return (
                  <button
                    key={slide.key}
                    type="button"
                    onClick={() => setPreviewSlideIndex(idx)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '20px',
                      fontSize: '0.72rem',
                      fontWeight: isActive ? 900 : 600,
                      border: isActive ? '1px solid #ffd700' : '1px solid rgba(255,255,255,0.16)',
                      background: isActive ? '#ffd700' : 'rgba(255,255,255,0.05)',
                      color: isActive ? '#000' : '#cbd5e1',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {slide.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW ALL MODAL (when clicking View All Owners / Icon Players / Squad) */}
      {modalCategory && selectedTeam && (
        <div
          onClick={() => setModalCategory(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.8)',
            backdropFilter: 'blur(6px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '1050px',
              maxHeight: '85vh',
              background: 'linear-gradient(180deg, #0f172a 0%, #030712 100%)',
              border: '2px solid #ffd700',
              borderRadius: '18px',
              padding: '20px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              overflow: 'hidden',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '12px' }}>
              <h3 style={{ margin: 0, color: '#ffd700', fontSize: '1.2rem', textTransform: 'uppercase', letterSpacing: '1.5px' }}>
                {selectedTeam.team_name} — {modalCategory === 'owners' ? 'All Owners' : modalCategory === 'icons' ? 'All Icon Players' : 'Full Squad'}
              </h3>
              <button
                type="button"
                onClick={() => setModalCategory(null)}
                style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', borderRadius: '50%', width: '34px', height: '34px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '14px' }}>
              {modalCategory === 'owners' && ownersList.map((o, idx) => (
                <div key={o.id} style={{ height: '240px' }}>
                  <PortraitCard
                    photoUrl={o.photo_url}
                    name={o.name}
                    subtitle={o.subtitle}
                    initials={getInitials(o.name, 'OW')}
                    badgeIcon={idx === 0 ? '👑' : null}
                  />
                </div>
              ))}
              {modalCategory === 'icons' && iconPlayers.map((p) => (
                <div key={p.id} style={{ height: '240px' }}>
                  <PortraitCard
                    photoUrl={p.players?.photo_url}
                    name={`${p.players?.first_name || ''} ${p.players?.last_name || ''}`.trim()}
                    subtitle={Number(p.sold_price) > 0 ? `${p.players?.player_role || 'Icon'} • ${formatRupeesCompact(p.sold_price)}` : (p.players?.player_role || 'Icon')}
                    initials={getPlayerInitials(p.players)}
                    accentColor="#38bdf8"
                    borderColor="rgba(56, 189, 248, 0.55)"
                  />
                </div>
              ))}
              {modalCategory === 'squad' && squadPlayers.map((p) => (
                <div key={p.id} style={{ height: '230px' }}>
                  <PortraitCard
                    photoUrl={p.players?.photo_url}
                    name={`${p.player_number != null ? `#${p.player_number} ` : ''}${p.players?.first_name || ''} ${p.players?.last_name || ''}`.trim()}
                    subtitle={`${p.players?.player_role || 'Player'} • ${Number(p.sold_price) > 0 ? formatRupeesCompact(p.sold_price) : 'FREE'}`}
                    initials={getPlayerInitials(p.players)}
                    badgeIcon={p.id == selectedTeam.captain_id || p.is_captain ? '👑' : p.is_icon ? '⚡' : null}
                    accentColor="#39ff14"
                    borderColor="rgba(56, 189, 248, 0.45)"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamShowcasePage;
