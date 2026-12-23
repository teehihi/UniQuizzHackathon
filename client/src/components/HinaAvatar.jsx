import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mouthFromPCM, smoothMouth } from "../utils/mentorAudio.js";

const modelUrl = import.meta.env.VITE_MENTOR_HINA_URL || "/mentor/hina.glb";


export default function HinaAvatar({ analyserRef, onReady, onError }) {
  const mount = useRef(null);
  useEffect(() => {
    const host = mount.current;
    if (!host || !modelUrl) return;
    let renderer, frame, model, mixer, observer;
    let cancelled = false;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100);
    const clock = new THREE.Clock();
    const center = new THREE.Vector3();
    const mouths = [], blinks = [];
    let envelope = 0, samples = new Float32Array(512), elapsed = 0;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const disposeModel = (root) => {
      const disposed = new Set();
      root?.traverse((obj) => {
        for (const item of [obj.geometry, ...([obj.material].flat())]) {
          if (!item || disposed.has(item)) continue;
          disposed.add(item);
          for (const value of Object.values(item)) {
            if (value?.isTexture && !disposed.has(value)) { disposed.add(value); value.dispose(); }
          }
          item.dispose?.();
        }
      });
    };
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
      host.appendChild(renderer.domElement);
      const resize = () => {
        const { width, height } = host.getBoundingClientRect();
        if (!width || !height) return;
        renderer.setSize(width, height);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      };
      observer = new ResizeObserver(resize);
      observer.observe(host);
      resize();
      scene.add(new THREE.HemisphereLight(0xfff6ef, 0xaaa1c1, 1.1));
      const key = new THREE.DirectionalLight(0xfff3e7, 1.0);
      key.position.set(-3, 4, 5);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xffccd6, 0.7);
      rim.position.set(4, 3, -3);
      scene.add(rim);
      new GLTFLoader().load(modelUrl, (gltf) => {
        if (cancelled) { disposeModel(gltf.scene); return; }
        model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        box.getCenter(center);
        const size = box.getSize(new THREE.Vector3());
        if (!Number.isFinite(size.y) || size.y < 0.01) {
          disposeModel(model);
          onError(); return;
        }
        // Frame the upper body without altering the character's authored scale.
        const target = new THREE.Vector3(center.x, box.min.y + size.y * .78, center.z);
        camera.position.set(target.x, target.y + size.y * .03, target.z + size.y * .95);
        camera.lookAt(target);
        camera.near = Math.max(size.y / 200, .001);
        camera.far = size.y * 20;
        camera.updateProjectionMatrix();
        model.traverse((obj) => {
          if (!obj.morphTargetDictionary || !obj.morphTargetInfluences) return;
          const entries = Object.entries(obj.morphTargetDictionary);
          const mouth = entries.find(([name]) => /^(jawopen|mouthopen|mouth_open|viseme_aa|a|aa|vrc\.v_aa|Fcl_MTH_A)$/i.test(name));
          if (mouth) mouths.push([obj.morphTargetInfluences, mouth[1]]);
          for (const [name, index] of entries) {
            if (/^(blink|eyeblink(left|right)|blink_[lr]|blink(left|right)|Fcl_EYE_Close)$/i.test(name)) blinks.push([obj.morphTargetInfluences, index]);
          }
        });
        scene.add(model);
        const idle = gltf.animations.find((clip) => /idle|breath/i.test(clip.name));
        if (idle && !reducedMotion) {
          mixer = new THREE.AnimationMixer(model);
          mixer.clipAction(idle).play();
        }
        onReady({ mouth: mouths.length > 0 });
      }, undefined, () => { if (!cancelled) onError(); });
      const animate = () => {
        if (cancelled) return;
        frame = requestAnimationFrame(animate);
        const dt = Math.min(.08, clock.getDelta());
        elapsed += dt;
        mixer?.update(dt);
        const analyser = analyserRef.current;
        let target = 0;
        if (analyser) {
          if (samples.length !== analyser.fftSize) samples = new Float32Array(analyser.fftSize);
          analyser.getFloatTimeDomainData(samples);
          target = mouthFromPCM(samples);
        }
        envelope = smoothMouth(envelope, target, dt);
        for (const [influences, index] of mouths) influences[index] = envelope;
        const blink = !reducedMotion ? Math.max(0, 1 - Math.abs((elapsed % 4.7) - 4.5) / .09) : 0;
        for (const [influences, index] of blinks) influences[index] = blink;
        renderer.render(scene, camera);
      };
      animate();
    } catch {
      onError();
    }
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      mixer?.stopAllAction();
      if (model) { mixer?.uncacheRoot(model); disposeModel(model); }
      renderer?.dispose();
      renderer?.domElement.remove();
    };
  }, [analyserRef, onReady, onError]);
  return <div className="hina-canvas" ref={mount} role="img" aria-label="Mentor Hina 3D" />;
}
