'use client';
import { useEffect, useRef } from 'react';

interface ParticleGlobeProps {
  width?: number;
  height?: number;
  interactive?: boolean;
}

export default function ParticleGlobe({ width = 600, height = 600, interactive = true }: ParticleGlobeProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const mouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    // Guard: don't run on server or if canvas isn't mounted
    if (typeof window === 'undefined' || !canvasRef.current) return;

    let animFrameId: number;
    let renderer: any, scene: any, camera: any;

    async function init() {
      const THREE = await import('three');

      // Scene setup
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 2000);
      camera.position.z = 700;

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(0x000000, 0);
      canvasRef.current!.appendChild(renderer.domElement);

      // ── Particle sphere ──────────────────────────────────────

      const PARTICLE_COUNT = 2000;
      const RADIUS = 220;

      const positions = new Float32Array(PARTICLE_COUNT * 3);
      const opacities = new Float32Array(PARTICLE_COUNT);
      const opacityPhases = new Float32Array(PARTICLE_COUNT);

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        // Uniform distribution on sphere surface
        const phi = Math.acos(2 * Math.random() - 1);
        const theta = Math.random() * Math.PI * 2;
        positions[i * 3] = RADIUS * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = RADIUS * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = RADIUS * Math.cos(phi);
        opacities[i] = Math.random();
        opacityPhases[i] = Math.random() * Math.PI * 2;
      }

      const particleGeometry = new THREE.BufferGeometry();
      particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const particleMaterial = new THREE.PointsMaterial({
        color: 0x2d7eff,
        size: 2.5,
        transparent: true,
        opacity: 0.6,
        sizeAttenuation: true,
      });

      const particles = new THREE.Points(particleGeometry, particleMaterial);
      scene.add(particles);

      // ── Connection lines (sparse subset for performance) ─────

      const linePositions: number[] = [];
      const subset = 200; // only check first N particles for connections
      for (let i = 0; i < subset; i++) {
        const ax = positions[i * 3], ay = positions[i * 3 + 1], az = positions[i * 3 + 2];
        for (let j = i + 1; j < subset; j++) {
          const bx = positions[j * 3], by = positions[j * 3 + 1], bz = positions[j * 3 + 2];
          const dist = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2);
          if (dist < 55) {
            linePositions.push(ax, ay, az, bx, by, bz);
          }
        }
      }

      const lineGeometry = new THREE.BufferGeometry();
      lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
      const lineMaterial = new THREE.LineBasicMaterial({ color: 0x2d7eff, transparent: true, opacity: 0.12 });
      const lineSegments = new THREE.LineSegments(lineGeometry, lineMaterial);
      scene.add(lineSegments);

      // ── Orbit rings ──────────────────────────────────────────

      const INCLINATIONS = [0, 30, 60, 90, 120, 150];
      const ringGroup = new THREE.Group();

      INCLINATIONS.forEach((deg) => {
        const points: any[] = [];
        const segments = 128;
        for (let i = 0; i <= segments; i++) {
          const angle = (i / segments) * Math.PI * 2;
          points.push(new THREE.Vector3(Math.cos(angle) * (RADIUS + 20), Math.sin(angle) * (RADIUS + 20), 0));
        }
        const ringGeo = new THREE.BufferGeometry().setFromPoints(points);
        const ringMat = new THREE.LineBasicMaterial({ color: 0x2d7eff, transparent: true, opacity: 0.25 });
        const ring = new THREE.Line(ringGeo, ringMat);
        ring.rotation.x = THREE.MathUtils.degToRad(deg);
        ring.rotation.y = THREE.MathUtils.degToRad(deg * 0.5);
        ringGroup.add(ring);
      });

      scene.add(ringGroup);

      // ── Sphere group ─────────────────────────────────────────

      const sphereGroup = new THREE.Group();
      sphereGroup.add(particles);
      sphereGroup.add(lineSegments);
      sphereGroup.add(ringGroup);
      scene.add(sphereGroup);

      // Remove direct adds
      scene.remove(particles);
      scene.remove(lineSegments);
      scene.remove(ringGroup);

      // Mouse tracking
      let targetRotX = 0, targetRotY = 0;
      let currentRotX = 0, currentRotY = 0;

      const onMouseMove = (e: MouseEvent) => {
        if (!interactive) return;
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        targetRotX = ((e.clientY - rect.top - rect.height / 2) / rect.height) * 0.5;
        targetRotY = ((e.clientX - rect.left - rect.width / 2) / rect.width) * 0.5;
      };

      if (interactive) window.addEventListener('mousemove', onMouseMove);

      // ── Animation loop ───────────────────────────────────────
      let t = 0;
      function animate() {
        animFrameId = requestAnimationFrame(animate);
        t += 0.016;

        // Base Y rotation
        sphereGroup.rotation.y += 0.003;

        // Mouse-driven tilt (lerp)
        currentRotX += (targetRotX - currentRotX) * 0.05;
        currentRotY += (targetRotY - currentRotY) * 0.05;
        sphereGroup.rotation.x = currentRotX;

        // Particle twinkle
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          opacities[i] = 0.3 + 0.3 * Math.sin(t * 2 + opacityPhases[i]);
        }
        particleMaterial.opacity = 0.5 + 0.15 * Math.sin(t * 0.5);

        // Ring pulse
        ringGroup.children.forEach((ring: any, i) => {
          ring.material.opacity = 0.15 + 0.1 * Math.sin(t + i * 0.8);
        });

        renderer.render(scene, camera);
      }

      animate();

      return () => {
        if (interactive) window.removeEventListener('mousemove', onMouseMove);
      };
    }

    let cleanupMouse: (() => void) | undefined;
    init().then((cleanup) => {
      cleanupMouse = cleanup;
    });

    return () => {
      cancelAnimationFrame(animFrameId);
      cleanupMouse?.();
      if (renderer) {
        renderer.dispose();
        if (canvasRef.current && renderer.domElement.parentNode === canvasRef.current) {
          canvasRef.current.removeChild(renderer.domElement);
        }
      }
    };
  }, [width, height, interactive]);

  return (
    <div
      ref={canvasRef}
      style={{ width, height, position: 'relative' }}
      className="pointer-events-none"
    />
  );
}
