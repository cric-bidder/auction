import React, { useState } from 'react';
import { getOptimizedImageUrl } from '../services/cloudinary';
import IndianCurrencyDisplay from './IndianCurrencyDisplay';
import { HorizontalTeamAutoSlider } from './ProjectorTeamSliders';

const ClassicSplit3DView = ({
  activePlayer,
  activeAuction,
  currentTheme,
  winningTeam,
  teams,
  allAuctionPlayers,
  getTeamRemainingPurse,
  getTeamMaxBid,
  activePlayerAgeLabel,
  activePlayerVillage,
  imageError,
  onImageError,
  isMobile,
}) => {
  const [cardTilt, setCardTilt] = useState({ rx: 0, ry: 0 });
  const [bidTilt, setBidTilt] = useState({ rx: 0, ry: 0 });

  const accentPrimary = currentTheme?.accentPrimary || '#38bdf8';
  const accentSecondary = currentTheme?.accentSecondary || '#ffd700';
  const glowColor = currentTheme?.glowColor || 'rgba(56, 189, 248, 0.45)';
  const bidVal = activePlayer?.current_bid_price || activeAuction?.base_price || 0;

  const handleMouseTilt = (setter) => (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setter({ rx: -py * 10, ry: px * 12 });
  };

  const resetTilt = (setter) => () => setter({ rx: 0, ry: 0 });

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        justifyContent: 'space-between',
        gap: '14px',
        minHeight: 0,
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
          gap: isMobile ? '20px' : 'clamp(20px, 4vw, 48px)',
          flex: 1,
          alignItems: isMobile ? 'start' : 'center',
          minHeight: 0,
        }}
      >
        {/* Left Column: 3D Perspective Player Card */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            perspective: '1400px',
          }}
        >
          <div
            onMouseMove={!isMobile ? handleMouseTilt(setCardTilt) : undefined}
            onMouseLeave={!isMobile ? resetTilt(setCardTilt) : undefined}
            className="projector-3d-player-card"
            style={{
              position: 'relative',
              display: 'inline-block',
              transformStyle: 'preserve-3d',
              transform: `rotateX(${cardTilt.rx}deg) rotateY(${cardTilt.ry}deg)`,
              transition: 'transform 0.25s ease-out',
            }}
          >
            {/* 3D Holographic Depth Backplate */}
            <div
              style={{
                position: 'absolute',
                inset: '-10px',
                borderRadius: 'clamp(16px, 2.4vw, 34px)',
                background: `linear-gradient(135deg, ${accentPrimary}44, ${accentSecondary}33)`,
                filter: 'blur(18px)',
                transform: 'translateZ(-28px) scale(0.98)',
                pointerEvents: 'none',
              }}
            />

            {/* 3D Floating Player Number Badge */}
            {activePlayer?.player_number != null && (
              <div
                style={{
                  position: 'absolute',
                  top: '12px',
                  left: '12px',
                  background: `linear-gradient(135deg, ${accentPrimary}, ${accentSecondary})`,
                  color: '#000',
                  padding: 'clamp(4px, 0.8vh, 8px) clamp(10px, 1.5vw, 18px)',
                  borderRadius: 'clamp(6px, 0.8vw, 10px)',
                  fontSize: 'clamp(0.85rem, 1.5vw, 1.45rem)',
                  fontWeight: 900,
                  zIndex: 12,
                  boxShadow: `0 12px 25px rgba(0,0,0,0.65), 0 0 18px ${glowColor}`,
                  border: '2px solid rgba(255,255,255,0.45)',
                  transform: 'translateZ(36px)',
                }}
              >
                #{activePlayer.player_number}
              </div>
            )}

            {/* Player Photo Frame */}
            {activePlayer?.players?.photo_url && !imageError ? (
              <img
                src={getOptimizedImageUrl(activePlayer.players.photo_url, 600)}
                alt="Player"
                onError={onImageError}
                style={{
                  width: isMobile ? 'clamp(260px, 75vw, 450px)' : 'clamp(300px, 26vw, 460px)',
                  height: isMobile ? 'clamp(260px, 75vw, 450px)' : 'clamp(360px, 55vh, 600px)',
                  maxWidth: '100%',
                  objectFit: 'contain',
                  objectPosition: 'top center',
                  backgroundColor: 'rgba(6, 12, 24, 0.92)',
                  borderRadius: 'clamp(12px, 2vw, 30px)',
                  border: `clamp(4px, 0.8vw, 6px) solid ${accentPrimary}`,
                  boxShadow: `0 28px 65px rgba(0,0,0,0.8), 0 0 70px ${glowColor}, inset 0 0 28px ${accentPrimary}26`,
                  display: 'block',
                  transform: 'translateZ(10px)',
                }}
              />
            ) : (
              <div
                style={{
                  width: isMobile ? 'clamp(260px, 75vw, 450px)' : 'clamp(300px, 26vw, 460px)',
                  height: isMobile ? 'clamp(260px, 75vw, 450px)' : 'clamp(360px, 55vh, 600px)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: `linear-gradient(135deg, ${accentPrimary}18, ${accentSecondary}12)`,
                  color: accentPrimary,
                  fontSize: isMobile ? 'clamp(4.5rem, 20vw, 10rem)' : 'clamp(7rem, 18vh, 20rem)',
                  fontWeight: 900,
                  borderRadius: 'clamp(12px, 2vw, 30px)',
                  border: `clamp(4px, 0.8vw, 6px) solid ${accentPrimary}`,
                  boxShadow: `0 28px 65px rgba(0,0,0,0.8), 0 0 70px ${glowColor}`,
                  transform: 'translateZ(10px)',
                }}
              >
                {(activePlayer?.players?.first_name?.charAt(0) || '') +
                  (activePlayer?.players?.last_name?.charAt(0) || '')}
              </div>
            )}

            {/* 3D Floating Role Pill */}
            <div
              style={{
                position: 'absolute',
                bottom: 'clamp(-10px, -1.5vh, -18px)',
                left: '50%',
                transform: 'translateX(-50%) translateZ(42px)',
                background: `linear-gradient(135deg, ${accentPrimary}, ${accentSecondary})`,
                color: '#000',
                padding: 'clamp(5px, 1vh, 10px) clamp(14px, 2.5vw, 30px)',
                borderRadius: 'clamp(8px, 1vw, 14px)',
                fontSize: isMobile ? 'clamp(0.65rem, 3vw, 1rem)' : 'clamp(0.7rem, 1.5vw, 1.75rem)',
                fontWeight: 900,
                boxShadow: `0 14px 32px rgba(0,0,0,0.7), 0 0 22px ${glowColor}`,
                border: '1.5px solid rgba(255,255,255,0.4)',
                whiteSpace: 'nowrap',
              }}
            >
              {activePlayer?.players?.player_role?.toUpperCase() || 'PLAYER'}
            </div>
          </div>
        </div>

        {/* Right Column: Player Info & 3D Depth Bid Panel */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            color: accentPrimary,
            paddingTop: 'clamp(10px, 1.5vh, 20px)',
            perspective: '1200px',
          }}
        >
          <h1
            style={{
              fontSize: isMobile ? 'clamp(1.4rem, 6vw, 2.5rem)' : 'clamp(1.6rem, 4vw, 4.2rem)',
              margin: '0 0 clamp(4px, 1vh, 10px) 0',
              lineHeight: 1.18,
              color: '#ffffff',
              textShadow: `0 6px 24px rgba(0,0,0,0.75), 0 0 30px ${glowColor}`,
              wordBreak: 'break-word',
            }}
          >
            {activePlayer?.players?.first_name}{' '}
            <span style={{ color: accentPrimary }}>{activePlayer?.players?.last_name}</span>
          </h1>

          <div
            style={{
              fontSize: isMobile ? 'clamp(0.7rem, 3vw, 1rem)' : 'clamp(0.75rem, 1.4vw, 1.45rem)',
              color: 'rgba(255,255,255,0.78)',
              margin: '0 0 clamp(10px, 1.8vh, 18px) 0',
              display: 'flex',
              flexDirection: 'column',
              gap: 'clamp(4px, 1vh, 8px)',
            }}
          >
            <div style={{ display: 'flex', gap: 'clamp(8px, 1.5vw, 20px)', flexWrap: 'wrap' }}>
              <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.9em' }}>Batting Style:</span>
              <span style={{ color: accentSecondary, fontWeight: 700 }}>
                {activePlayer?.players?.batting_style || 'N/A'}
              </span>
              <span style={{ opacity: 0.35 }}>|</span>
              <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.9em' }}>Bowling Style:</span>
              <span style={{ color: accentSecondary, fontWeight: 700 }}>
                {activePlayer?.players?.bowling_style || 'N/A'}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 'clamp(8px, 1.5vw, 20px)', flexWrap: 'wrap' }}>
              <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.9em' }}>Age:</span>
              <span style={{ color: accentPrimary, fontWeight: 700 }}>{activePlayerAgeLabel}</span>
              <span style={{ opacity: 0.35 }}>|</span>
              <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.9em' }}>Village / Gaam:</span>
              <span style={{ color: accentPrimary, fontWeight: 700 }}>{activePlayerVillage}</span>
            </div>

            <div style={{ opacity: 0.9, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.9em' }}>Base Price:</span>{' '}
              <span style={{ color: '#fff', fontWeight: 700 }}>
                ₹{(activeAuction?.base_price || 0).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* 3D Interactive Current Bid Console */}
          <div
            onMouseMove={!isMobile ? handleMouseTilt(setBidTilt) : undefined}
            onMouseLeave={!isMobile ? resetTilt(setBidTilt) : undefined}
            className="projector-3d-bid-card"
            style={{
              position: 'relative',
              background: currentTheme?.cardBg || 'rgba(10, 20, 42, 0.84)',
              backdropFilter: 'blur(14px)',
              border: `2px solid ${currentTheme?.cardBorder || accentPrimary}`,
              padding: 'clamp(12px, 2vh, 22px)',
              borderRadius: 'clamp(14px, 2vw, 26px)',
              boxShadow: `0 25px 55px rgba(0,0,0,0.68), 0 0 35px ${glowColor}, inset 0 1px 0 rgba(255,255,255,0.2)`,
              transformStyle: 'preserve-3d',
              transform: `rotateX(${bidTilt.rx * 0.6}deg) rotateY(${bidTilt.ry * 0.6}deg)`,
              transition: 'transform 0.25s ease-out',
              overflow: 'hidden',
            }}
          >
            {/* Top 3D Accent Rim */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '3px',
                background: `linear-gradient(90deg, transparent, ${accentPrimary}, ${accentSecondary}, transparent)`,
              }}
            />

            <div
              style={{
                fontSize: isMobile ? 'clamp(0.6rem, 2.5vw, 0.9rem)' : 'clamp(0.7rem, 1.2vw, 1.25rem)',
                color: accentPrimary,
                textTransform: 'uppercase',
                letterSpacing: '4px',
                marginBottom: 'clamp(4px, 0.5vh, 8px)',
                fontWeight: 800,
                transform: 'translateZ(18px)',
              }}
            >
              Current Bid
            </div>

            <div style={{ margin: '0 0 clamp(6px, 1.2vh, 16px) 0', transform: 'translateZ(26px)' }}>
              <IndianCurrencyDisplay
                amount={bidVal}
                size={isMobile ? 'lg' : '2xl'}
                color={winningTeam ? '#39ff14' : '#fff'}
                subtextColor={accentSecondary}
                align="left"
              />
            </div>

            {winningTeam ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'clamp(8px, 1.5vw, 20px)',
                  padding: 'clamp(6px, 1.2vh, 12px) clamp(10px, 1.6vw, 16px)',
                  background: 'rgba(57,255,20,0.12)',
                  borderRadius: 'clamp(8px, 1vw, 15px)',
                  border: '1.5px solid #39ff14',
                  boxShadow: '0 8px 24px rgba(57,255,20,0.18)',
                  flexWrap: 'wrap',
                  transform: 'translateZ(22px)',
                }}
              >
                {winningTeam.logo_url && (
                  <img
                    src={winningTeam.logo_url}
                    alt="Team"
                    style={{
                      width: 'clamp(28px, 4vw, 55px)',
                      height: 'clamp(28px, 4vw, 55px)',
                      objectFit: 'contain',
                      flexShrink: 0,
                    }}
                  />
                )}
                <div
                  style={{
                    fontSize: isMobile ? 'clamp(0.9rem, 4vw, 1.4rem)' : 'clamp(1rem, 2.2vw, 1.8rem)',
                    fontWeight: 'bold',
                    color: '#39ff14',
                  }}
                >
                  {winningTeam.team_name}
                </div>
              </div>
            ) : (
              <div
                style={{
                  fontSize: isMobile ? 'clamp(0.9rem, 4vw, 1.4rem)' : 'clamp(1rem, 2.2vw, 1.8rem)',
                  fontWeight: 'bold',
                  color: '#ff4444',
                  animation: 'flash 1s infinite',
                  transform: 'translateZ(20px)',
                }}
              >
                OPENING BID...
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Participating Teams Auto Slider */}
      {teams && teams.length > 0 && (
        <div style={{ width: '100%', flexShrink: 0, marginTop: 'auto' }}>
          <HorizontalTeamAutoSlider
            teams={teams}
            winningTeam={winningTeam}
            getTeamRemainingPurse={getTeamRemainingPurse}
            getTeamMaxBid={getTeamMaxBid}
            theme={currentTheme}
            allAuctionPlayers={allAuctionPlayers}
            maxPlayers={activeAuction?.max_players || 11}
          />
        </div>
      )}

      <style>{`
        .projector-3d-player-card {
          animation: float3DCard 7s ease-in-out infinite;
        }
        .projector-3d-player-card:hover {
          animation-play-state: paused;
        }
        @keyframes float3DCard {
          0%, 100% {
            transform: rotateY(-3.5deg) rotateX(1.5deg) translateY(0px);
          }
          50% {
            transform: rotateY(3.5deg) rotateX(-1.5deg) translateY(-6px);
          }
        }
      `}</style>
    </div>
  );
};

export default ClassicSplit3DView;
