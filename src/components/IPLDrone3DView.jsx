import React, { Component, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { getOptimizedImageUrl } from '../services/cloudinary';
import IndianCurrencyDisplay from './IndianCurrencyDisplay';
import { HorizontalTeamAutoSlider } from './ProjectorTeamSliders';

class DroneWebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback || null;
    }
    return this.props.children;
  }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderDroneScreenCanvas(canvas, { playerNumber, role, fullName, initials, goldColor, img }) {
  const size = 1024;
  if (canvas.width !== size) canvas.width = size;
  if (canvas.height !== size) canvas.height = size;
  const ctx = canvas.getContext('2d');

  // 1. Clean Dark Backdrop (fallback behind image)
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, size, size);

  // 2. Full-Screen Player Image (Edge-to-Edge Cover, Top-Center Biased)
  if (img && img.complete && img.naturalWidth > 0) {
    const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const drawX = (size - drawW) / 2;
    const drawY = -(drawH - size) * 0.12;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  } else {
    const fallbackGrad = ctx.createLinearGradient(0, 0, size, size);
    fallbackGrad.addColorStop(0, '#111827');
    fallbackGrad.addColorStop(1, '#030712');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = goldColor;
    ctx.font = '900 280px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, size / 2, size * 0.45);
  }

  // 3. Subtle Bottom Gradient Scrim for Legible Compact Name & Role
  const scrimGrad = ctx.createLinearGradient(0, size * 0.66, 0, size);
  scrimGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  scrimGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.55)');
  scrimGrad.addColorStop(1, 'rgba(0, 0, 0, 0.92)');
  ctx.fillStyle = scrimGrad;
  ctx.fillRect(0, size * 0.66, size, size * 0.34);

  // 4. Outer Thin Gold Frame
  ctx.strokeStyle = goldColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  // 5. Compact Top-Left Player Number Badge
  ctx.textBaseline = 'middle';
  if (playerNumber != null) {
    const numText = `#${playerNumber}`;
    ctx.font = '900 44px Inter, Arial, sans-serif';
    const numWidth = Math.max(104, ctx.measureText(numText).width + 42);
    const numGrad = ctx.createLinearGradient(34, 34, 34 + numWidth, 94);
    numGrad.addColorStop(0, goldColor);
    numGrad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = numGrad;
    drawRoundedRect(ctx, 34, 34, numWidth, 62, 14);
    ctx.fill();

    ctx.fillStyle = '#040c29';
    ctx.textAlign = 'center';
    ctx.fillText(numText, 34 + numWidth / 2, 66);
  }

  // 6. Compact Name & Role at Bottom
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = fullName.length > 18 ? 44 : fullName.length > 13 ? 50 : 56;
  ctx.font = `900 ${fontSize}px Inter, Arial, sans-serif`;
  ctx.fillText(fullName.toUpperCase(), size / 2, size - 108, size - 90);
  ctx.restore();

  if (role) {
    const roleText = role.toUpperCase();
    ctx.font = '900 26px Inter, Arial, sans-serif';
    const roleWidth = Math.min(440, Math.max(170, ctx.measureText(roleText).width + 48));
    ctx.fillStyle = goldColor;
    drawRoundedRect(ctx, (size - roleWidth) / 2, size - 68, roleWidth, 44, 22);
    ctx.fill();

    ctx.fillStyle = '#040c29';
    ctx.textAlign = 'center';
    ctx.fillText(roleText, size / 2, size - 45, roleWidth - 20);
  }
}

function RotorUnit({ position, tiltRotation, goldColor, glowColor, speedMultiplierRef, reverse = false }) {
  const bladesRef = useRef(null);

  useFrame((_, delta) => {
    if (!bladesRef.current) return;
    const dir = reverse ? -1 : 1;
    const boost = 1 + (speedMultiplierRef.current || 0) * 1.8;
    bladesRef.current.rotation.y += delta * 24 * dir * boost;
  });

  return (
    <group position={position} rotation={tiltRotation}>
      {/* Outer Thick Metallic Gold Duct Ring */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.62, 0.095, 24, 56]} />
        <meshStandardMaterial
          color={goldColor}
          emissive="#5c4000"
          emissiveIntensity={0.35}
          metalness={0.92}
          roughness={0.18}
        />
      </mesh>

      {/* Dark Carbon Inner Shroud */}
      <mesh>
        <cylinderGeometry args={[0.56, 0.53, 0.18, 40, 1, true]} />
        <meshStandardMaterial
          color="#0b132b"
          metalness={0.75}
          roughness={0.3}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Glowing Inner Energy Ring */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.04, 0]}>
        <torusGeometry args={[0.52, 0.022, 14, 48]} />
        <meshStandardMaterial
          color={glowColor}
          emissive={glowColor}
          emissiveIntensity={1.6}
          transparent
          opacity={0.9}
        />
      </mesh>

      {/* Rotor Hub & Spinning 3-Blade Propeller */}
      <group ref={bladesRef}>
        <mesh>
          <cylinderGeometry args={[0.08, 0.1, 0.15, 20]} />
          <meshStandardMaterial color={goldColor} metalness={0.95} roughness={0.14} />
        </mesh>
        {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((angle, idx) => (
          <group key={idx} rotation={[0, angle, 0]}>
            <mesh position={[0.27, 0, 0]} rotation={[0.22, 0, 0]}>
              <boxGeometry args={[0.47, 0.015, 0.09]} />
              <meshStandardMaterial
                color="#dbeafe"
                emissive={glowColor}
                emissiveIntensity={0.35}
                metalness={0.7}
                roughness={0.2}
                transparent
                opacity={0.74}
              />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

function IPLFlyingDrone({
  activePlayer,
  goldColor,
  glowColor,
  pulseRef,
  isMobile,
}) {
  const droneRef = useRef(null);
  const shadowRingRef = useRef(null);
  const screenMatRef = useRef(null);

  const playerFirst = activePlayer?.players?.first_name || '';
  const playerLast = activePlayer?.players?.last_name || '';
  const fullName = `${playerFirst} ${playerLast}`.trim() || 'PLAYER';
  const initials = `${playerFirst.charAt(0)}${playerLast.charAt(0)}`.toUpperCase() || 'P';
  const playerNumber = activePlayer?.player_number ?? null;
  const playerRole = activePlayer?.players?.player_role || 'PLAYER';
  const photoUrl = activePlayer?.players?.photo_url
    ? getOptimizedImageUrl(activePlayer.players.photo_url, 600)
    : null;

  // Render player photo, mandala, number, role, and name onto WebGL CanvasTexture
  useEffect(() => {
    let cancelled = false;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;

    const applyDraw = (loadedImg = null) => {
      if (cancelled) return;
      renderDroneScreenCanvas(canvas, {
        playerNumber,
        role: playerRole,
        fullName,
        initials,
        goldColor,
        img: loadedImg,
      });
      texture.needsUpdate = true;
      if (screenMatRef.current) {
        screenMatRef.current.map = texture;
        screenMatRef.current.needsUpdate = true;
      }
    };

    // Draw immediately with initials/name so screen is never blank
    applyDraw(null);

    if (photoUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => applyDraw(img);
      img.onerror = () => applyDraw(null);
      img.src = photoUrl;
    }

    const currentMat = screenMatRef.current;
    return () => {
      cancelled = true;
      if (currentMat && currentMat.map === texture) {
        currentMat.map = null;
      }
      texture.dispose();
    };
  }, [photoUrl, playerNumber, playerRole, fullName, initials, goldColor, glowColor]);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    if (pulseRef.current > 0) {
      pulseRef.current = Math.max(0, pulseRef.current - delta * 1.4);
    }
    const pulse = pulseRef.current;

    if (droneRef.current) {
      const hoverY = Math.sin(t * 1.55) * 0.09 + 0.02;
      droneRef.current.position.y = hoverY;

      // Iconic airborne IPL drone tilt & hover sway
      const targetRotY = Math.sin(t * 0.72) * 0.16 + state.pointer.x * 0.14;
      const targetRotX = Math.sin(t * 0.95) * 0.05 + 0.05 - state.pointer.y * 0.07 + pulse * 0.08;
      const targetRotZ = Math.cos(t * 0.85) * 0.05;

      droneRef.current.rotation.y = THREE.MathUtils.lerp(droneRef.current.rotation.y, targetRotY, 0.08);
      droneRef.current.rotation.x = THREE.MathUtils.lerp(droneRef.current.rotation.x, targetRotX, 0.08);
      droneRef.current.rotation.z = THREE.MathUtils.lerp(droneRef.current.rotation.z, targetRotZ, 0.08);
    }

    if (shadowRingRef.current) {
      const s = 1 - Math.sin(t * 1.55) * 0.05 + pulse * 0.1;
      shadowRingRef.current.scale.setScalar(s);
    }
  });

  const cornerPositions = useMemo(
    () => [
      [-1.16, -0.35, 0.46],
      [1.16, -0.35, 0.46],
      [-1.16, -0.35, -0.46],
      [1.16, -0.35, -0.46],
    ],
    []
  );

  return (
    <group>
      {/* Main Hovering & Tilting Drone Assembly */}
      <group ref={droneRef} position={[0, 0.04, 0]} scale={isMobile ? 0.92 : 1.03}>
        {/* 4 Angled Gold-Rimmed Thruster Rotors */}
        <RotorUnit
          position={[-0.98, 1.2, 0.46]}
          tiltRotation={[0.28, 0, 0.16]}
          goldColor={goldColor}
          glowColor={glowColor}
          speedMultiplierRef={pulseRef}
        />
        <RotorUnit
          position={[0.98, 1.2, 0.46]}
          tiltRotation={[0.28, 0, -0.16]}
          goldColor={goldColor}
          glowColor={glowColor}
          speedMultiplierRef={pulseRef}
          reverse
        />
        <RotorUnit
          position={[-0.88, 1.35, -0.52]}
          tiltRotation={[0.2, 0, 0.12]}
          goldColor={goldColor}
          glowColor={glowColor}
          speedMultiplierRef={pulseRef}
          reverse
        />
        <RotorUnit
          position={[0.88, 1.35, -0.52]}
          tiltRotation={[0.2, 0, -0.12]}
          goldColor={goldColor}
          glowColor={glowColor}
          speedMultiplierRef={pulseRef}
        />

        {/* Rotor Support Strut Arms */}
        {[
          { pos: [-0.48, 1.05, 0.22], rot: [0.35, 0, -0.7] },
          { pos: [0.48, 1.05, 0.22], rot: [0.35, 0, 0.7] },
          { pos: [-0.44, 1.12, -0.26], rot: [-0.35, 0, -0.64] },
          { pos: [0.44, 1.12, -0.26], rot: [-0.35, 0, 0.64] },
        ].map((arm, idx) => (
          <mesh key={idx} position={arm.pos} rotation={arm.rot}>
            <cylinderGeometry args={[0.048, 0.058, 0.95, 14]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.22} />
          </mesh>
        ))}

        {/* Central Metallic Gimbal Hub & Suspension Neck */}
        <mesh position={[0, 0.95, 0]}>
          <cylinderGeometry args={[0.21, 0.25, 0.36, 28]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.82, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.3, 0.048, 16, 36]} />
          <meshStandardMaterial color={goldColor} metalness={0.92} roughness={0.16} />
        </mesh>

        {/* Main 3D Royal Blue & Gold Display Pod */}
        <group position={[0, -0.35, 0]}>
          {/* Royal Sapphire Main Body */}
          <mesh>
            <boxGeometry args={[2.32, 2.34, 0.92]} />
            <meshStandardMaterial
              color="#0b286b"
              emissive="#041033"
              emissiveIntensity={0.4}
              metalness={0.55}
              roughness={0.28}
            />
          </mesh>

          {/* Top & Bottom Gold Chassis Caps */}
          <mesh position={[0, 1.2, 0]}>
            <boxGeometry args={[2.38, 0.14, 0.96]} />
            <meshStandardMaterial color={goldColor} metalness={0.92} roughness={0.18} />
          </mesh>
          <mesh position={[0, -1.2, 0]}>
            <boxGeometry args={[2.38, 0.14, 0.96]} />
            <meshStandardMaterial color={goldColor} metalness={0.92} roughness={0.18} />
          </mesh>

          {/* 4 Ornate Gold Corner Pillars with Spherical End Caps */}
          {cornerPositions.map(([cx, , cz], idx) => (
            <group key={idx} position={[cx, 0, cz]}>
              <mesh>
                <cylinderGeometry args={[0.145, 0.145, 2.28, 24]} />
                <meshStandardMaterial
                  color={goldColor}
                  emissive="#4a3300"
                  emissiveIntensity={0.25}
                  metalness={0.94}
                  roughness={0.16}
                />
              </mesh>
              <mesh position={[0, 1.15, 0]}>
                <sphereGeometry args={[0.16, 20, 20]} />
                <meshStandardMaterial color={goldColor} metalness={0.94} roughness={0.16} />
              </mesh>
              <mesh position={[0, -1.15, 0]}>
                <sphereGeometry args={[0.16, 20, 20]} />
                <meshStandardMaterial color={goldColor} metalness={0.94} roughness={0.16} />
              </mesh>
            </group>
          ))}

          {/* Side Glowing Tech Accent Strips */}
          {[-1.18, 1.18].map((sx, idx) => (
            <mesh key={idx} position={[sx, 0, 0]}>
              <boxGeometry args={[0.04, 1.8, 0.44]} />
              <meshStandardMaterial
                color={glowColor}
                emissive={glowColor}
                emissiveIntensity={1.1}
              />
            </mesh>
          ))}

          {/* Front WebGL Full-Screen Player Photo & Compact Name/Role */}
          <mesh position={[0, 0, 0.472]}>
            <planeGeometry args={[2.08, 2.12]} />
            <meshBasicMaterial ref={screenMatRef} color="#ffffff" toneMapped={false} />
          </mesh>
        </group>
      </group>

      {/* Stage Floor Hover Ring Under Drone */}
      <group ref={shadowRingRef} position={[0, -1.92, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh>
          <ringGeometry args={[1.15, 1.24, 64]} />
          <meshBasicMaterial color={goldColor} transparent opacity={0.5} side={THREE.DoubleSide} />
        </mesh>
        <mesh>
          <ringGeometry args={[1.62, 1.68, 64]} />
          <meshBasicMaterial color={glowColor} transparent opacity={0.34} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

const IPLDrone3DView = ({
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
  bidPulseKey,
}) => {
  const goldColor = currentTheme?.accentPrimary || '#ffd700';
  const glowColor = currentTheme?.accentSecondary || '#38bdf8';
  const themeGlow = currentTheme?.glowColor || 'rgba(255, 215, 0, 0.45)';
  const bidVal = activePlayer?.current_bid_price || activeAuction?.base_price || 0;
  const pulseRef = useRef(0);

  useEffect(() => {
    if (bidPulseKey) {
      pulseRef.current = 1;
    }
  }, [bidPulseKey]);

  const fallbackDroneCard = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div
        style={{
          position: 'relative',
          padding: '16px',
          borderRadius: '22px',
          background: 'radial-gradient(circle, #133b8c 0%, #071a4a 100%)',
          border: `4px solid ${goldColor}`,
          boxShadow: `0 0 50px ${themeGlow}`,
          textAlign: 'center',
        }}
      >
        {activePlayer?.players?.photo_url && !imageError ? (
          <img
            src={getOptimizedImageUrl(activePlayer.players.photo_url, 500)}
            alt="Player"
            onError={onImageError}
            style={{ width: '260px', height: '260px', objectFit: 'contain', borderRadius: '16px' }}
          />
        ) : (
          <div style={{ width: '260px', height: '260px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '4rem', fontWeight: 900, color: goldColor }}>
            {(activePlayer?.players?.first_name?.charAt(0) || '') + (activePlayer?.players?.last_name?.charAt(0) || '')}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        justifyContent: 'space-between',
        gap: '10px',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : '1.12fr 0.88fr',
          gap: isMobile ? '12px' : 'clamp(12px, 2.4vw, 32px)',
          flex: 1,
          alignItems: 'center',
          minHeight: 0,
        }}
      >
        {/* Left Column: Large 3D Flying & Tilting IPL Auction Drone */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: isMobile ? '360px' : '100%',
            minHeight: isMobile ? '340px' : '440px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {/* Ambient Stadium Arena Halo Behind Drone */}
          <div
            style={{
              position: 'absolute',
              inset: '4% 8%',
              borderRadius: '50%',
              background: `radial-gradient(circle, ${glowColor}28 0%, ${goldColor}18 45%, transparent 72%)`,
              filter: 'blur(26px)',
              pointerEvents: 'none',
            }}
          />

          <DroneWebGLErrorBoundary fallback={fallbackDroneCard}>
            <div style={{ width: '100%', height: '100%', position: 'relative' }}>
              <Canvas
                dpr={[1, 1.75]}
                camera={{ position: [0, 0.05, 4.75], fov: 43 }}
                gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
              >
                <ambientLight intensity={1.15} color="#ffffff" />
                <hemisphereLight intensity={0.9} color="#dbeafe" groundColor="#020617" />
                <directionalLight position={[4, 6, 5]} intensity={2.4} color="#fff7d6" />
                <directionalLight position={[-4, 2, 4]} intensity={1.5} color={glowColor} />
                <pointLight position={[0, -2, 3]} intensity={1.8} color={goldColor} />

                <IPLFlyingDrone
                  activePlayer={activePlayer}
                  goldColor={goldColor}
                  glowColor={glowColor}
                  pulseRef={pulseRef}
                  isMobile={isMobile}
                />

                <Sparkles
                  count={45}
                  scale={[5.6, 4.6, 2.8]}
                  size={2.3}
                  speed={0.45}
                  opacity={0.78}
                  color={goldColor}
                />
              </Canvas>
            </div>
          </DroneWebGLErrorBoundary>
        </div>

        {/* Right Column: Classic Split Bid Console */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            color: goldColor,
            paddingTop: 'clamp(4px, 1vh, 14px)',
          }}
        >
          <h1
            style={{
              fontSize: isMobile ? 'clamp(1.4rem, 6vw, 2.4rem)' : 'clamp(1.6rem, 3.8vw, 4rem)',
              margin: '0 0 clamp(4px, 1vh, 10px) 0',
              lineHeight: 1.18,
              color: '#ffffff',
              textShadow: `0 6px 24px rgba(0,0,0,0.7), 0 0 24px ${themeGlow}`,
              wordBreak: 'break-word',
            }}
          >
            {activePlayer?.players?.first_name}{' '}
            <span style={{ color: goldColor }}>{activePlayer?.players?.last_name}</span>
          </h1>

          <div
            style={{
              fontSize: isMobile ? 'clamp(0.7rem, 3vw, 1rem)' : 'clamp(0.75rem, 1.35vw, 1.4rem)',
              color: 'rgba(255,255,255,0.78)',
              margin: '0 0 clamp(8px, 1.8vh, 18px) 0',
              display: 'flex',
              flexDirection: 'column',
              gap: 'clamp(4px, 0.9vh, 8px)',
            }}
          >
            <div style={{ display: 'flex', gap: 'clamp(8px, 1.4vw, 18px)', flexWrap: 'wrap' }}>
              <span style={{ color: 'rgba(255,255,255,0.48)', fontSize: '0.9em' }}>Batting Style:</span>
              <span style={{ color: goldColor, fontWeight: 700 }}>
                {activePlayer?.players?.batting_style || 'N/A'}
              </span>
              <span style={{ opacity: 0.3 }}>|</span>
              <span style={{ color: 'rgba(255,255,255,0.48)', fontSize: '0.9em' }}>Bowling Style:</span>
              <span style={{ color: goldColor, fontWeight: 700 }}>
                {activePlayer?.players?.bowling_style || 'N/A'}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 'clamp(8px, 1.4vw, 18px)', flexWrap: 'wrap' }}>
              <span style={{ color: 'rgba(255,255,255,0.48)', fontSize: '0.9em' }}>Age:</span>
              <span style={{ color: glowColor, fontWeight: 700 }}>{activePlayerAgeLabel}</span>
              <span style={{ opacity: 0.3 }}>|</span>
              <span style={{ color: 'rgba(255,255,255,0.48)', fontSize: '0.9em' }}>Village / Gaam:</span>
              <span style={{ color: glowColor, fontWeight: 700 }}>{activePlayerVillage}</span>
            </div>

            <div style={{ opacity: 0.9, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              <span style={{ color: 'rgba(255,255,255,0.48)', fontSize: '0.9em' }}>Base Price:</span>{' '}
              <span style={{ color: '#fff', fontWeight: 700 }}>
                ₹{(activeAuction?.base_price || 0).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div
            style={{
              background: currentTheme?.cardBg || 'rgba(8, 25, 68, 0.86)',
              backdropFilter: 'blur(12px)',
              border: `2px solid ${currentTheme?.cardBorder || 'rgba(255,215,0,0.35)'}`,
              padding: 'clamp(12px, 1.8vh, 20px)',
              borderRadius: 'clamp(14px, 2vw, 24px)',
              boxShadow: `0 20px 50px rgba(0,0,0,0.6), 0 0 30px ${themeGlow}`,
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '3px',
                background: `linear-gradient(90deg, transparent, ${goldColor}, ${glowColor}, transparent)`,
              }}
            />
            <div
              style={{
                fontSize: isMobile ? 'clamp(0.6rem, 2.5vw, 0.9rem)' : 'clamp(0.7rem, 1.2vw, 1.25rem)',
                color: goldColor,
                textTransform: 'uppercase',
                letterSpacing: '4px',
                marginBottom: 'clamp(4px, 0.5vh, 8px)',
                fontWeight: 800,
              }}
            >
              Current Bid
            </div>

            <div style={{ margin: '0 0 clamp(6px, 1.2vh, 16px) 0' }}>
              <IndianCurrencyDisplay
                amount={bidVal}
                size={isMobile ? 'lg' : '2xl'}
                color={winningTeam ? '#39ff14' : '#fff'}
                subtextColor={goldColor}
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
                  flexWrap: 'wrap',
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
    </div>
  );
};

export default IPLDrone3DView;
