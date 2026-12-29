import { forwardRef, useEffect, useState } from "react";

const coreUrl = "https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js";
let modulePromise;
function loadLive2D() {
  if (!modulePromise) {
    const core = window.Live2DCubismCore ? Promise.resolve() : new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = coreUrl;
      script.async = true;
      const timeout = setTimeout(() => fail(), 12000);
      const fail = () => {
        clearTimeout(timeout);
        script.remove();
        reject(new Error("Không tải được Live2D"));
      };
      script.onload = () => {
        clearTimeout(timeout);
        if (window.Live2DCubismCore) resolve();
        else fail();
      };
      script.onerror = fail;
      document.head.appendChild(script);
    });
    modulePromise = core.then(() => import("./Live2DWidget")).catch(error => {
      modulePromise = undefined;
      throw error;
    });
  }
  return modulePromise;
}

// Pixi and Cubism are only needed for the fallback avatar, not the landing
// page or the ordinary 3D mentor. A CDN failure must not break the app.
const DeferredLive2D = forwardRef(function DeferredLive2D(props, ref) {
  const [Widget, setWidget] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    loadLive2D().then(module => {
      if (active) setWidget(() => module.default);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, []);
  if (Widget) return <Widget {...props} ref={ref} />;
  if (failed) return <img src="/miku.png" alt="Mentor Miku" className="w-48 h-auto mx-auto object-contain" />;
  return <p className="avatar-loading" role="status">Đang tải nhân vật Live2D…</p>;
});
export default DeferredLive2D;
