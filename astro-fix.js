(function() {
  const RAD = Math.PI / 180, DEG = 180 / Math.PI;

  // 1. Corrección topocéntrica silenciosa de la Luna en toda la suite
  function patchSunCalcMoon() {
    if (typeof window.SunCalc === 'undefined' || window.SunCalc._topoPatched) return;
    const origGetMoon = window.SunCalc.getMoonPosition;
    window.SunCalc.getMoonPosition = function(date, latDeg, lonDeg) {
      const gc = origGetMoon.call(window.SunCalc, date, latDeg, lonDeg);
      if (!gc || typeof latDeg !== 'number') return gc;
      const azRad = gc.azimuth + Math.PI;
      const elGcRad = gc.altitude;
      const distKm = gc.distance || 384400;
      const sinPi = 6378.137 / distKm;
      const cosEl = Math.cos(elGcRad);
      const uN = cosEl * Math.cos(azRad), uE = cosEl * Math.sin(azRad), uZ = Math.sin(elGcRad);
      const flatShiftN = 0.00335 * Math.sin(2 * latDeg * RAD);
      const tN = uN - sinPi * flatShiftN, tE = uE, tZ = uZ - sinPi;
      const norm = Math.hypot(tN, tE, tZ) || 1;
      let altRad = Math.asin(Math.max(-1, Math.min(1, tZ / norm)));
      const elDeg = altRad * DEG;
      if (elDeg > -1) altRad += ((1.02 / Math.tan((elDeg + 10.3 / (elDeg + 5.11)) * RAD)) / 60) * RAD;
      return { azimuth: Math.atan2(-tE, -tN), altitude: altRad, distance: distKm, parallacticAngle: gc.parallacticAngle };
    };
    window.SunCalc._topoPatched = true;
  }

  patchSunCalcMoon();
  setInterval(patchSunCalcMoon, 500);

  // 2. Solo en dispositivos Apple reales (iPhone/iPad) y solo en módulos que usan brújula/giroscopio
  const isAppleDevice = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const path = window.location.pathname.toLowerCase();
  const usesCompass = path.includes('ar.html') || path.includes('cielo.html') || path.includes('satelites.html');
  const needsIOSPerm = isAppleDevice && usesCompass && (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function');

  if (needsIOSPerm) {
    const mountIOS = () => {
      if (document.getElementById('ios-sensor-bar')) return;
      const b = document.createElement('button');
      b.id = 'ios-sensor-bar';
      b.innerText = '🍎 Activar Sensores iPhone';
      b.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:99999;background:linear-gradient(135deg,#f59e0b,#d97706);color:#000;font-weight:800;font-size:0.8rem;padding:10px 16px;border-radius:22px;border:2px solid #fef08a;box-shadow:0 6px 20px rgba(0,0,0,0.6);cursor:pointer;';
      b.onclick = async () => {
        try {
          await DeviceOrientationEvent.requestPermission();
          if (typeof DeviceMotionEvent.requestPermission === 'function') await DeviceMotionEvent.requestPermission();
          b.remove();
        } catch (e) {}
      };
      document.body.appendChild(b);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountIOS);
    else mountIOS();
  }
})();
