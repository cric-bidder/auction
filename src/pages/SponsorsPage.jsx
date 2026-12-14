import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../services/supabase';
import PageHeader from '../components/PageHeader';
import { Loader } from '../components/Loader';
import EmptyState from '../components/EmptyState';
import SponsorLogo from '../components/SponsorLogo';

const SponsorsPage = () => {
  const [searchParams] = useSearchParams();
  const auctionCode = searchParams.get('code');

  const [allAuctions, setAllAuctions] = useState([]);
  const [activeAuction, setActiveAuction] = useState(null);
  const [sponsors, setSponsors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('grid');

  useEffect(() => {
    const fetchSponsorsData = async () => {
      try {
        setLoading(true);
        if (auctionCode) {
          const { data: auctionData, error: auctionError } = await supabase
            .from('auctions')
            .select('id, auction_name, auction_code, auction_logo, auction_date, venue')
            .eq('auction_code', auctionCode)
            .maybeSingle();

          if (auctionError) throw auctionError;
          setActiveAuction(auctionData);

          if (auctionData) {
            const { data: sData, error: sError } = await supabase
              .from('sponsors')
              .select('*')
              .eq('auction_id', auctionData.id)
              .eq('is_active', true)
              .order('sequence', { ascending: true })
              .order('created_at', { ascending: false });

            if (sError) throw sError;
            setSponsors(sData || []);
          } else {
            setSponsors([]);
          }
        } else {
          setActiveAuction(null);
          setSponsors([]);
          const { data, error } = await supabase
            .from('auctions')
            .select('*')
            .neq('status', 'draft')
            .order('created_at', { ascending: false });

          if (error) throw error;
          setAllAuctions(data || []);
        }
      } catch (err) {
        console.error('Error fetching sponsors page data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchSponsorsData();
  }, [auctionCode]);

  const filteredSponsors = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return sponsors;
    return sponsors.filter((s) =>
      (s.name && s.name.toLowerCase().includes(q)) ||
      (s.address && s.address.toLowerCase().includes(q)) ||
      (s.number && s.number.toLowerCase().includes(q))
    );
  }, [sponsors, searchTerm]);

  if (loading) return <Loader message="LOADING SPONSORS..." />;

  return (
    <div className="flex-col min-h-screen">
      <div className="spotlight"></div>
      <PageHeader
        title="Tournament Sponsors"
        subtitle={activeAuction ? `Official Sponsors & Partners for ${activeAuction.auction_name}` : 'Select a Tournament to View Sponsors'}
        showLogos={true}
      />

      <main className="container" style={{ flex: 1, padding: '2rem 1rem 4rem', zIndex: 1, position: 'relative' }}>
        {!activeAuction ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', maxWidth: '800px', margin: '0 auto' }}>
            <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
              <h3 style={{ color: 'var(--accent-gold)', marginBottom: '1rem', fontFamily: 'var(--font-heading)' }}>
                {auctionCode ? `Tournament "${auctionCode}" Not Found` : 'Select Tournament to View Sponsors'}
              </h3>
              <p className="text-muted" style={{ marginBottom: 0 }}>
                Choose a tournament from the list below to explore all its official sponsors and partners.
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.5rem' }}>
              {allAuctions.length === 0 ? (
                <div className="glass-panel" style={{ padding: '3rem', gridColumn: '1 / -1', textAlign: 'center' }}>
                  <p className="text-muted" style={{ margin: 0 }}>No tournaments found.</p>
                </div>
              ) : (
                allAuctions.map((a) => (
                  <Link
                    key={a.id}
                    to={`/sponsors?code=${encodeURIComponent(a.auction_code)}`}
                    className="glass-panel render-card"
                    style={{
                      padding: '2rem 1.5rem',
                      textDecoration: 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '1rem',
                      border: '1px solid var(--glass-border)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span
                        style={{
                          padding: '0.15rem 0.5rem',
                          borderRadius: '4px',
                          fontSize: '0.7rem',
                          fontWeight: 'bold',
                          textTransform: 'uppercase',
                          background: a.status === 'running' ? 'rgba(239, 68, 68, 0.15)' : a.status === 'registration_open' ? 'rgba(57, 255, 20, 0.15)' : 'rgba(255,255,255,0.06)',
                          color: a.status === 'running' ? '#f87171' : a.status === 'registration_open' ? 'var(--accent-green)' : 'var(--text-muted)',
                        }}
                      >
                        {a.status === 'running' ? '🔴 Live' : a.status === 'registration_open' ? '🟢 Open' : '⚪ Ended'}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--accent-gold)', fontWeight: 'bold' }}>
                        {a.auction_code}
                      </span>
                    </div>
                    <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-main)' }}>{a.auction_name}</h3>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {a.venue ? `📍 ${a.venue}` : ''}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto', color: 'var(--accent-gold)', fontWeight: 'bold', fontSize: '0.85rem' }}>
                      View Sponsors →
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Search & View Controls */}
            <div className="glass-panel" style={{ padding: '1rem 1.5rem', marginBottom: '2rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem', alignItems: 'center', flex: 1, minWidth: '250px' }}>
                <input
                  type="text"
                  placeholder="Search sponsors by name, location or phone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="form-input"
                  style={{ flex: 1, minWidth: '220px', padding: '0.6rem 1rem', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--glass-border)' }}
                />
                <span style={{
                  padding: '0.45rem 0.9rem',
                  borderRadius: '20px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  background: 'rgba(255, 215, 0, 0.12)',
                  border: '1px solid rgba(255, 215, 0, 0.3)',
                  color: 'var(--accent-gold)',
                  whiteSpace: 'nowrap',
                }}>
                  Total: {filteredSponsors.length}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  onClick={() => setViewMode('grid')}
                  className="btn"
                  style={{
                    padding: '0.55rem 1rem',
                    fontSize: '0.85rem',
                    background: viewMode === 'grid' ? 'var(--accent-gold)' : 'transparent',
                    color: viewMode === 'grid' ? '#000' : 'var(--text-main)',
                    border: '1px solid var(--accent-gold)',
                    fontWeight: 'bold',
                  }}
                >
                  Grid
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className="btn"
                  style={{
                    padding: '0.55rem 1rem',
                    fontSize: '0.85rem',
                    background: viewMode === 'list' ? 'var(--accent-gold)' : 'transparent',
                    color: viewMode === 'list' ? '#000' : 'var(--text-main)',
                    border: '1px solid var(--accent-gold)',
                    fontWeight: 'bold',
                  }}
                >
                  List
                </button>
                <Link to="/sponsors" className="btn btn-outline" style={{ padding: '0.55rem 1rem', fontSize: '0.85rem' }}>
                  All Tournaments
                </Link>
              </div>
            </div>

            {sponsors.length === 0 ? (
              <EmptyState
                title="No Sponsors Listed Yet"
                description="Sponsors will appear here once they are added for this tournament."
              />
            ) : filteredSponsors.length === 0 ? (
              <EmptyState
                title="No Matching Sponsors"
                description="Try adjusting your search query to find a sponsor."
              />
            ) : (
              <div
                style={{
                  display: viewMode === 'grid' ? 'grid' : 'flex',
                  flexDirection: viewMode === 'grid' ? 'unset' : 'column',
                  gridTemplateColumns: viewMode === 'grid' ? 'repeat(auto-fill, minmax(260px, 1fr))' : 'unset',
                  gap: viewMode === 'grid' ? '1.5rem' : '1rem',
                }}
              >
                {filteredSponsors.map((sponsor, idx) => (
                  <div
                    key={sponsor.id}
                    className="glass-panel render-card"
                    style={{
                      padding: viewMode === 'grid' ? '1.5rem' : '1rem 1.5rem',
                      display: 'flex',
                      flexDirection: viewMode === 'grid' ? 'column' : 'row',
                      alignItems: 'center',
                      gap: viewMode === 'grid' ? '1rem' : '1.5rem',
                      border: '1px solid rgba(255, 215, 0, 0.25)',
                      position: 'relative',
                    }}
                  >
                    <span
                      style={{
                        position: viewMode === 'grid' ? 'absolute' : 'static',
                        top: '12px',
                        right: '12px',
                        background: 'rgba(255, 215, 0, 0.15)',
                        color: 'var(--accent-gold)',
                        border: '1px solid rgba(255, 215, 0, 0.35)',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      #{sponsor.sequence || idx + 1}
                    </span>

                    <div
                      style={{
                        width: viewMode === 'grid' ? '100%' : '110px',
                        height: viewMode === 'grid' ? '140px' : '76px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <SponsorLogo
                        sponsor={sponsor}
                        width="100%"
                        height="100%"
                        imageWidth={400}
                        borderRadius="12px"
                        imgStyle={{ maxHeight: '100%', maxWidth: '100%' }}
                      />
                    </div>

                    <div
                      style={{
                        flex: 1,
                        width: '100%',
                        textAlign: viewMode === 'grid' ? 'center' : 'left',
                        minWidth: 0,
                      }}
                    >
                      <h3
                        style={{
                          margin: '0 0 0.4rem 0',
                          fontSize: '1.1rem',
                          color: '#fff',
                          lineHeight: 1.35,
                          wordBreak: 'break-word',
                        }}
                      >
                        {sponsor.name}
                      </h3>
                      {(sponsor.address || sponsor.number) && (
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.25rem',
                            fontSize: '0.85rem',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {sponsor.address && <div>📍 {sponsor.address}</div>}
                          {sponsor.number && (
                            <div>
                              📞{' '}
                              <a
                                href={`tel:${sponsor.number}`}
                                style={{ color: 'var(--accent-green)', textDecoration: 'none', fontWeight: 600 }}
                              >
                                {sponsor.number}
                              </a>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};

export default SponsorsPage;
