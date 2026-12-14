import React, { Component, useMemo, useRef, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Sparkles } from '@react-three/drei';
import * as THREE from 'three';

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

function StadiumHologramRings({ accentPrimary = '#38bdf8', accentSecondary = '#ffd700', pulseRef }) {
  const outerRef = useRef(null);
  const middleRef = useRef(null);
  const innerRef = useRef(null);

  useFrame((state, delta) => {
    const boost = pulseRef.current > 0 ? 1 + pulseRef.current * 2.5 : 1;
    if (pulseRef.current > 0) {
      pulseRef.current = Math.max(0, pulseRef.current - delta * 1.4);
    }

    if (outerRef.current) {
      outerRef.current.rotation.z += delta * 0.14 * boost;
      outerRef.current.rotation.x = THREE.MathUtils.lerp(
        outerRef.current.rotation.x,
        Math.PI * 0.38 + state.pointer.y * 0.12,
        0.05
      );
      outerRef.current.rotation.y = THREE.MathUtils.lerp(
        outerRef.current.rotation.y,
        state.pointer.x * 0.14,
        0.05
      );
    }

    if (middleRef.current) {
      middleRef.current.rotation.z -= delta * 0.22 * boost;
      middleRef.current.rotation.x = THREE.MathUtils.lerp(
        middleRef.current.rotation.x,
        -Math.PI * 0.28 - state.pointer.y * 0.1,
        0.05
      );
    }

    if (innerRef.current) {
      innerRef.current.rotation.y += delta * 0.35 * boost;
      const scale = 1 + pulseRef.current * 0.08;
      innerRef.current.scale.setScalar(scale);
    }
  });

  return (
    <group position={[0, 0.15, -2.2]}>
      <mesh ref={outerRef} rotation={[Math.PI * 0.38, 0.15, 0]}>
        <torusGeometry args={[3.9, 0.028, 20, 120]} />
        <meshStandardMaterial
          color={accentPrimary}
          emissive={accentPrimary}
          emissiveIntensity={0.9}
          metalness={0.85}
          roughness={0.2}
          transparent
          opacity={0.55}
        />
      </mesh>

      <mesh ref={middleRef} rotation={[-Math.PI * 0.28, -0.2, 0]}>
        <torusGeometry args={[3.15, 0.024, 20, 108]} />
        <meshStandardMaterial
          color={accentSecondary}
          emissive={accentSecondary}
          emissiveIntensity={0.85}
          metalness={0.9}
          roughness={0.18}
          transparent
          opacity={0.5}
        />
      </mesh>

      <mesh ref={innerRef} rotation={[Math.PI * 0.45, 0, 0]}>
        <torusGeometry args={[2.4, 0.02, 16, 96]} />
        <meshStandardMaterial
          color={accentPrimary}
          emissive={accentPrimary}
          emissiveIntensity={1.1}
          metalness={0.8}
          roughness={0.15}
          transparent
          opacity={0.4}
        />
      </mesh>
    </group>
  );
}

function FloatingCricketBall({ ballColor = '#dc2626', seamColor = '#ffd700', position = [3.6, 1.55, -0.8] }) {
  const ballGroupRef = useRef(null);

  useFrame((_, delta) => {
    if (!ballGroupRef.current) return;
    ballGroupRef.current.rotation.y += delta * 0.65;
    ballGroupRef.current.rotation.x += delta * 0.28;
  });

  return (
    <Float speed={2.1} rotationIntensity={0.45} floatIntensity={0.55}>
      <group ref={ballGroupRef} position={position} scale={0.52}>
        <mesh>
          <sphereGeometry args={[0.92, 36, 36]} />
          <meshStandardMaterial
            color={ballColor}
            emissive={ballColor}
            emissiveIntensity={0.22}
            metalness={0.35}
            roughness={0.25}
          />
        </mesh>
        {/* Primary cricket seam */}
        <mesh rotation={[Math.PI / 2, 0.2, 0]}>
          <torusGeometry args={[0.93, 0.04, 16, 72]} />
          <meshStandardMaterial
            color={seamColor}
            emissive={seamColor}
            emissiveIntensity={0.65}
            metalness={0.85}
            roughness={0.2}
          />
        </mesh>
        {/* Secondary outer holographic orbit ring */}
        <mesh rotation={[0.45, 0.6, 0]}>
          <torusGeometry args={[1.38, 0.025, 12, 72]} />
          <meshStandardMaterial
            color={seamColor}
            emissive={seamColor}
            emissiveIntensity={0.9}
            transparent
            opacity={0.65}
          />
        </mesh>
      </group>
    </Float>
  );
}

function StadiumFloorRings({ accentPrimary = '#38bdf8', accentSecondary = '#ffd700' }) {
  const floorRef = useRef(null);

  useFrame((_, delta) => {
    if (floorRef.current) {
      floorRef.current.rotation.z += delta * 0.06;
    }
  });

  return (
    <group position={[0, -2.25, -1.2]} rotation={[-Math.PI / 2 + 0.14, 0, 0]}>
      <group ref={floorRef}>
        <mesh>
          <ringGeometry args={[2.1, 2.15, 96]} />
          <meshBasicMaterial color={accentPrimary} transparent opacity={0.35} side={THREE.DoubleSide} />
        </mesh>
        <mesh>
          <ringGeometry args={[3.3, 3.36, 96]} />
          <meshBasicMaterial color={accentSecondary} transparent opacity={0.25} side={THREE.DoubleSide} />
        </mesh>
        <mesh>
          <ringGeometry args={[4.5, 4.55, 96]} />
          <meshBasicMaterial color={accentPrimary} transparent opacity={0.18} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

function OrbitingShards({ count = 20, color = '#38bdf8' }) {
  const meshRef = useRef(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const shards = useMemo(
    () =>
      Array.from({ length: count }, (_, idx) => ({
        speed: 0.16 + (idx % 5) * 0.05,
        offset: idx * 0.68,
        radius: 3.1 + (idx % 4) * 0.85,
        yBase: ((idx % 7) - 3) * 0.55,
        scale: 0.06 + (idx % 3) * 0.025,
      })),
    [count]
  );

  useFrame((state) => {
    if (!meshRef.current) return;
    const t = state.clock.getElapsedTime();
    shards.forEach((s, i) => {
      const angle = t * s.speed + s.offset;
      dummy.position.set(
        Math.cos(angle) * s.radius,
        s.yBase + Math.sin(t * 0.9 + s.offset) * 0.25,
        Math.sin(angle) * s.radius * 0.45 - 1.8
      );
      dummy.rotation.set(t * s.speed * 1.5, angle, t * 0.4);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[null, null, count]}>
      <octahedronGeometry args={[1, 0]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.85}
        metalness={0.8}
        roughness={0.2}
        transparent
        opacity={0.75}
      />
    </instancedMesh>
  );
}

const Projector3DStage = ({ theme, bidPulseKey }) => {
  const accentPrimary = theme?.accentPrimary || '#38bdf8';
  const accentSecondary = theme?.accentSecondary || '#ffd700';
  const ballColor = theme?.ballColor || '#dc2626';
  const pulseRef = useRef(0);

  useEffect(() => {
    if (bidPulseKey) {
      pulseRef.current = 1;
    }
  }, [bidPulseKey]);

  return (
    <WebGLErrorBoundary>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
          overflow: 'hidden',
        }}
      >
        <Canvas
          dpr={[1, 1.75]}
          camera={{ position: [0, 0.3, 6.8], fov: 46 }}
          gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        >
          <ambientLight intensity={0.9} color="#e2e8f0" />
          <hemisphereLight intensity={0.8} color={accentPrimary} groundColor="#020617" />
          <directionalLight position={[5, 6, 5]} intensity={2.1} color="#ffffff" />
          <pointLight position={[-4, 2, 3]} intensity={2.2} color={accentPrimary} />
          <pointLight position={[4, -1, 3]} intensity={2.0} color={accentSecondary} />

          <StadiumHologramRings
            accentPrimary={accentPrimary}
            accentSecondary={accentSecondary}
            pulseRef={pulseRef}
          />

          <FloatingCricketBall
            ballColor={ballColor}
            seamColor={accentSecondary}
            position={[3.65, 1.65, -0.7]}
          />
          <FloatingCricketBall
            ballColor={accentPrimary}
            seamColor={accentSecondary}
            position={[-3.95, -1.35, -1.6]}
          />

          <StadiumFloorRings accentPrimary={accentPrimary} accentSecondary={accentSecondary} />

          <OrbitingShards count={22} color={accentPrimary} />

          <Sparkles
            count={55}
            scale={[10, 5.5, 4]}
            size={2.6}
            speed={0.4}
            opacity={0.78}
            color={accentSecondary}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
};

export default Projector3DStage;
