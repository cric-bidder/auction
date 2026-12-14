import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../services/supabase';
import PageHeader from '../components/PageHeader';
import { Loader } from '../components/Loader';
import { getOptimizedImageUrl } from '../services/cloudinary';
import { generateSinglePlayerCardPDF } from '../services/pdfGenerator';
import { Download, ChevronLeft, ChevronRight } from 'lucide-react';

const NAV_CONTEXT_STORAGE_KEY = 'cap_player_profile_nav_context';

const readStoredNavContext = () => {
  try {
    const raw = sessionStorage.getItem(NAV_CONTEXT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const PlayerProfilePage = () => {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const storedContext = useMemo(() => readStoredNavContext(), []);
  const statePlayerIds = useMemo(
    () => (Array.isArray(location.state?.playerIds) ? location.state.playerIds : null),
    [location.state]
  );
  const stateFrom = location.state?.from || null;

  const hasValidStoredContext = Boolean(
    storedContext &&
    Array.isArray(storedContext.playerIds) &&
    storedContext.playerIds.some(pid => String(pid) === String(id))
  );

  const hasExplicitFrom = Boolean(stateFrom || (hasValidStoredContext && storedContext?.from));
  const fromPath = stateFrom || (hasValidStoredContext ? storedContext.from : null) || '/players';

  const [player, setPlayer] = useState(null);
  const [fallbackPlayerIds, setFallbackPlayerIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1000);

  useEffect(() => {
    if (stateFrom || statePlayerIds) {
      try {
        sessionStorage.setItem(NAV_CONTEXT_STORAGE_KEY, JSON.stringify({
          from: stateFrom,
          playerIds: statePlayerIds
        }));
      } catch {
        // Ignore storage errors
      }
    }
  }, [stateFrom, statePlayerIds]);

  const activePlayerIds = useMemo(() => {
    if (statePlayerIds && statePlayerIds.some(pid => String(pid) === String(id))) {
      return statePlayerIds;
    }
    if (hasValidStoredContext) {
      return storedContext.playerIds;
    }
    return fallbackPlayerIds;
  }, [statePlayerIds, hasValidStoredContext, storedContext, fallbackPlayerIds, id]);

  const currentIndex = useMemo(
    () => activePlayerIds.findIndex(pid => String(pid) === String(id)),
    [activePlayerIds, id]
  );
  const prevPlayerId = currentIndex > 0 ? activePlayerIds[currentIndex - 1] : null;
  const nextPlayerId = currentIndex >= 0 && currentIndex < activePlayerIds.length - 1 ? activePlayerIds[currentIndex + 1] : null;

  const handleBack = () => {
    if (hasExplicitFrom) {
      navigate(fromPath);
    } else if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/players');
    }
  };

  const goToPlayer = (targetId) => {
    if (!targetId) return;
    navigate(`/player/${targetId}`, {
      replace: true,
      state: {
        ...(hasExplicitFrom ? { from: fromPath } : {}),
        playerIds: activePlayerIds
      }
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDownloadPdfCard = async () => {
    if (!player) return;
    setDownloadingPdf(true);
    try {
      await generateSinglePlayerCardPDF(player, null);
    } catch (err) {
      console.error("Failed to download player slide PDF:", err);
      alert("Failed to download PDF.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 1000);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    let isCancelled = false;
    const fetchPlayer = async () => {
      try {
        setLoading(true);
        const { data, error } = await supabase
          .from('players')
          .select('*, auction_players(auction_id, player_number, approval_status, is_captain, is_icon, is_owner)')
          .eq('id', id)
          .single();

        if (error) throw error;
        if (isCancelled) return;
        setPlayer(data);
      } catch (err) {
        console.error(err);
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };
    fetchPlayer();
    return () => {
      isCancelled = true;
    };
  }, [id]);

  useEffect(() => {
    let isCancelled = false;
    const hasProvidedList =
      (statePlayerIds && statePlayerIds.some(pid => String(pid) === String(id))) ||
      hasValidStoredContext;

    if (hasProvidedList || !player?.auction_players?.length) return;

    const fetchSiblings = async () => {
      try {
        const apEntry = player.auction_players[0];
        let query = supabase
          .from('auction_players')
          .select('player_id, player_number')
          .eq('auction_id', apEntry.auction_id)
          .order('player_number', { ascending: true, nullsFirst: false });

        if (apEntry.approval_status !== 'rejected') {
          query = query.neq('approval_status', 'rejected');
        }

        const { data: siblings } = await query;
        if (!isCancelled && siblings && siblings.length > 0) {
          const uniqueIds = [];
          const seen = new Set();
          siblings.forEach(item => {
            if (item.player_id != null && !seen.has(String(item.player_id))) {
              seen.add(String(item.player_id));
              uniqueIds.push(item.player_id);
            }
          });
          setFallbackPlayerIds(uniqueIds);
        }
      } catch (err) {
        console.error(err);
      }
    };

    fetchSiblings();
    return () => {
      isCancelled = true;
    };
  }, [id, player, statePlayerIds, hasValidStoredContext]);

  if (loading) return <Loader message="LOADING PLAYER PROFILE..." />;
  if (!player) return (
    <div className="flex-col min-h-screen">
      <PageHeader title="Player Not Found" showLogos={false} />
      <div className="container" style={{ textAlign: 'center', padding: '4rem' }}>
        <button onClick={handleBack} className="btn btn-outline">Go Back</button>
      </div>
    </div>
  );

  const calculateAge = (dob) => {
    if (!dob) return 'N/A';
    const diff = Date.now() - new Date(dob).getTime();
    return Math.abs(new Date(diff).getUTCFullYear() - 1970);
  };

  return (
    <div className="flex-col min-h-screen" style={{ overflowX: 'hidden' }}>
      <div className="spotlight"></div>

      <main className="container" style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        padding: isMobile ? '1.5rem 1rem 2rem' : '2rem',
        zIndex: 1,
        position: 'relative',
        gap: '1.25rem'
      }}>

        <div style={{
          width: '100%',
          maxWidth: '1200px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.8rem',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', gap: '0.8rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={handleBack}
              className="btn btn-outline"
              style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
            >
              <span>←</span> Back
            </button>
            <button
              onClick={handleDownloadPdfCard}
              disabled={downloadingPdf}
              className="btn"
              style={{
                padding: '0.4rem 0.9rem',
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: 'var(--accent-gold)',
                color: '#000',
                fontWeight: 'bold',
                borderRadius: '6px',
                border: 'none',
                cursor: downloadingPdf ? 'wait' : 'pointer'
              }}
            >
              <Download size={15} /> {downloadingPdf ? 'Generating PDF...' : 'Download PDF Slide'}
            </button>
          </div>

          {activePlayerIds.length > 0 && currentIndex >= 0 && (
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => goToPlayer(prevPlayerId)}
                disabled={!prevPlayerId}
                className="btn btn-outline"
                style={{
                  padding: '0.4rem 0.9rem',
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  opacity: prevPlayerId ? 1 : 0.45,
                  cursor: prevPlayerId ? 'pointer' : 'not-allowed'
                }}
              >
                <ChevronLeft size={16} /> Previous Player
              </button>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600, padding: '0 0.25rem' }}>
                {currentIndex + 1} / {activePlayerIds.length}
              </span>
              <button
                type="button"
                onClick={() => goToPlayer(nextPlayerId)}
                disabled={!nextPlayerId}
                className="btn btn-outline"
                style={{
                  padding: '0.4rem 0.9rem',
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  borderColor: nextPlayerId ? 'var(--accent-gold)' : undefined,
                  color: nextPlayerId ? 'var(--accent-gold)' : undefined,
                  opacity: nextPlayerId ? 1 : 0.45,
                  cursor: nextPlayerId ? 'pointer' : 'not-allowed'
                }}
              >
                Next Player <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>

        <div className="glass-panel" style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          width: '100%',
          maxWidth: '1200px',
          overflow: 'hidden',
          padding: 0,
          minHeight: isMobile ? 'auto' : '500px',
          animation: 'fadeInUp 0.6s ease-out'
        }}>

          {/* Left Side: Photo */}
          <div style={{
            flex: isMobile ? 'none' : '0 0 450px',
            width: isMobile ? '100%' : '450px',
            height: isMobile ? '350px' : 'auto',
            minHeight: isMobile ? '350px' : '500px',
            position: 'relative',
            backgroundColor: 'rgba(0,0,0,0.5)',
            overflow: 'hidden'
          }}>
            {player.photo_url ? (
              <img
                src={getOptimizedImageUrl(player.photo_url, 500)}
                alt={player.first_name}
                style={{ width: '100%', height: '100%', objectFit: 'contain', backgroundColor: '#0f172a' }}
              />
            ) : (
              <div style={{
                position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'linear-gradient(135deg, rgba(255,215,0,0.1), rgba(57,255,20,0.05))',
                color: 'rgba(255,215,0,0.3)', fontSize: isMobile ? '6rem' : '9rem', fontWeight: 900, letterSpacing: '8px'
              }}>
                {(player.first_name?.charAt(0) || '') + (player.last_name?.charAt(0) || '')}
              </div>
            )}

            <div style={{ position: 'absolute', bottom: 0, left: 0, width: '100%', height: '40%', background: 'linear-gradient(to top, rgba(0,0,0,0.95), transparent)', zIndex: 1 }}></div>
            <div style={{ position: 'absolute', bottom: '1.5rem', left: '1.5rem', zIndex: 2, display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <span style={{ backgroundColor: 'var(--accent-gold)', color: '#000', padding: '0.4rem 0.8rem', fontSize: '1rem', fontWeight: 800, borderRadius: '4px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                {player.player_role || 'PLAYER'}
              </span>
              {player.auction_players?.some(ap => ap.is_captain) && (
                <span style={{ backgroundColor: 'var(--accent-gold)', color: '#000', padding: '0.4rem 0.8rem', fontSize: '1rem', fontWeight: 800, borderRadius: '4px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  👑 CAPTAIN
                </span>
              )}
              {player.auction_players?.some(ap => ap.is_icon) && (
                <span style={{ backgroundColor: '#f59e0b', color: '#000', padding: '0.4rem 0.8rem', fontSize: '1rem', fontWeight: 800, borderRadius: '4px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  ICON
                </span>
              )}
              {player.auction_players?.some(ap => ap.is_owner) && (
                <span style={{ backgroundColor: 'var(--accent-green)', color: '#000', padding: '0.4rem 0.8rem', fontSize: '1rem', fontWeight: 800, borderRadius: '4px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  OWNER
                </span>
              )}
            </div>
          </div>

          {/* Right Side: Details */}
          <div style={{
            flex: '1 1 0',
            minWidth: '0',
            padding: isMobile ? '2rem 1.5rem 3rem' : '5rem 4rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center'
          }}>

            <h1 style={{
              fontSize: isMobile ? '3rem' : '4.5rem',
              color: '#fff',
              textTransform: 'uppercase',
              lineHeight: 1.1,
              margin: '0 0 0.5rem 0',
              textShadow: '0 4px 10px rgba(0,0,0,0.5)'
            }}>
              {player.first_name} <br />
              <span style={{ color: 'var(--accent-green)' }}>{player.last_name}</span>
            </h1>

            <div style={{ width: '60px', height: '4px', background: 'var(--accent-gold)', margin: isMobile ? '1.5rem 0' : '2rem 0 3rem' }}></div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
              gap: isMobile ? '1.5rem' : '2.5rem'
            }}>

              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.4rem' }}>Batting Style</div>
                <div style={{ fontSize: isMobile ? '1.3rem' : '1.6rem', fontWeight: 600, color: 'var(--text-main)' }}>{player.batting_style || 'N/A'}</div>
              </div>

              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.4rem' }}>Bowling Style</div>
                <div style={{ fontSize: isMobile ? '1.3rem' : '1.6rem', fontWeight: 600, color: 'var(--text-main)' }}>{player.bowling_style || 'N/A'}</div>
              </div>

              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.4rem' }}>Age</div>
                <div style={{ fontSize: isMobile ? '1.3rem' : '1.6rem', fontWeight: 600, color: 'var(--text-main)' }}>{calculateAge(player.dob)} YRS</div>
              </div>

              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.4rem' }}>Area / Village / City</div>
                <div style={{ fontSize: isMobile ? '1.3rem' : '1.6rem', fontWeight: 600, color: 'var(--text-main)' }}>{player.area || 'N/A'}</div>
              </div>

              {(player.tshirt_name || player.tshirt_size || player.tshirt_number) && (
                <>
                  <div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.4rem' }}>T-Shirt Print Name</div>
                    <div style={{ fontSize: isMobile ? '1.3rem' : '1.6rem', fontWeight: 600, color: 'var(--text-main)' }}>{player.tshirt_name || 'N/A'}</div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '0.4rem' }}>T-Shirt Size & Number</div>
                    <div style={{ fontSize: isMobile ? '1.3rem' : '1.6rem', fontWeight: 600, color: 'var(--text-main)' }}>
                      {player.tshirt_size || 'N/A'} {player.tshirt_number ? `(#${player.tshirt_number})` : ''}
                    </div>
                  </div>
                </>
              )}

              {location.state?.from === '/admin-players' && (
                <div style={{
                  gridColumn: '1 / -1',
                  marginTop: '2rem',
                  padding: '2rem',
                  background: 'rgba(255, 215, 0, 0.03)',
                  border: '1px solid rgba(255, 215, 0, 0.15)',
                  borderRadius: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2rem',
                  position: 'relative',
                  overflow: 'hidden'
                }}>
                  {/* Background Watermark/Grain effect would be nice but keeping it clean */}
                  <div style={{
                    position: 'absolute',
                    top: '1rem',
                    right: '1rem',
                    background: 'var(--accent-gold)',
                    color: '#000',
                    fontSize: '0.65rem',
                    padding: '0.2rem 0.6rem',
                    borderRadius: '50px',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '1px',
                    opacity: 0.8
                  }}>
                    ADMIN ACCESS ONLY
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '2rem' }}>
                    <div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '1.5px', marginBottom: '0.6rem', opacity: 0.8 }}>Secure Mobile</div>
                      <div style={{ fontSize: isMobile ? '1.2rem' : '1.5rem', fontWeight: 700, color: '#fff', textShadow: '0 0 10px rgba(255,215,0,0.1)' }}>{player.mobile || 'N/A'}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '1.5px', marginBottom: '0.6rem', opacity: 0.8 }}>Secure Email</div>
                      <div style={{ fontSize: isMobile ? '1.2rem' : '1.5rem', fontWeight: 700, color: '#fff', textShadow: '0 0 10px rgba(255,215,0,0.1)' }}>{player.email || 'N/A'}</div>
                    </div>
                  </div>

                  {player.aadhar_card_url && (
                    <div style={{ marginTop: '0.5rem' }}>
                      <div style={{ fontSize: '0.8rem', color: 'var(--accent-gold)', textTransform: 'uppercase', letterSpacing: '1.5px', marginBottom: '1.2rem', opacity: 0.8 }}>Verification Document (Aadhar)</div>
                      <div style={{
                        position: 'relative',
                        width: '100%',
                        maxWidth: '500px',
                        aspectRatio: '1.6 / 1', // Common ID card aspect ratio
                        borderRadius: '12px',
                        background: 'rgba(0,0,0,0.4)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        padding: '1rem',
                        boxShadow: '0 20px 40px rgba(0,0,0,0.4), inset 0 0 20px rgba(255,215,0,0.05)',
                        overflow: 'hidden'
                      }}>
                        {/* <img
                          src={player.aadhar_card_url}
                          alt="Aadhar Card"
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            borderRadius: '8px',
                            transition: 'transform 0.3s ease'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.02)'}
                          onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                        /> */}
                        {/* Interactive overlay icon */}
                        <div style={{
                          position: 'absolute',
                          bottom: '1.5rem',
                          right: '1.5rem',
                          background: 'rgba(57, 255, 20, 0.2)',
                          backdropFilter: 'blur(4px)',
                          padding: '0.4rem 0.8rem',
                          borderRadius: '4px',
                          border: '1px solid var(--accent-green)',
                          color: 'var(--accent-green)',
                          fontSize: '0.7rem',
                          fontWeight: 'bold',
                          letterSpacing: '1px'
                        }}>
                          VERIFIED ID
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>
        </div>
      </main>

      <style>{`
                @keyframes fadeInUp {
                    from { opacity: 0; transform: translateY(40px); }
                    to { opacity: 1; transform: translateY(0); }
                }
            `}</style>
    </div>
  );
};


export default PlayerProfilePage;
