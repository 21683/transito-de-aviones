
(function() {
  const RAD = Math.PI / 180, DEG = 180 / Math.PI;

  // 1. Parche universal: convierte SunCalc.getMoonPosition en topocéntrica real en toda la suite
  function patchSunCalcMoon() {
    if (typeof window.SunCalc === 'undefined' || window.SunCalc._topoPatched) return;
    const origGetMoon = window.SunCalc.getMoonPosition;
    window.SunCalc.getMoonPosition = function(date, latDeg, lonDeg) {
      const gc = origGetMoon.call(window.SunCalc, date, latDeg, lonDeg);
      if (!gc || typeof latDeg !== 'number') return gc;

      const azRad = gc.azimuth + Math.PI; // 0=N, 90=E, 180=S, 270=O
      const elGcRad = gc.altitude;
      const distKm = gc.distance || 384400;
      const sinPi = 6378.137 / distKm;

      const cosEl = Math.cos(elGcRad);
      const uN = cosEl * Math.cos(azRad);
      const uE = cosEl * Math.sin(azRad);
      const uZ = Math.sin(elGcRad);

      const flatShiftN = 0.00335 * Math.sin(2 * latDeg * RAD);
      const tN = uN - sinPi * flatShiftN;
      const tE = uE;
      const tZ = uZ - sinPi;

      const norm = Math.hypot(tN, tE, tZ) || 1;
      let altRad = Math.asin(Math.max(-1, Math.min(1, tZ / norm)));
      const elDeg = altRad * DEG;
      if (elDeg > -1) {
        altRad += ((1.02 / Math.tan((elDeg + 10.3 / (elDeg + 5.11)) * RAD)) / 60) * RAD;
      }
      const azFromSouth = Math.atan2(-tE, -tN);
      return {
        azimuth: azFromSouth,
        altitude: altRad,
        distance: distKm,
        parallacticAngle: gc.parallacticAngle
      };
    };
    window.SunCalc._topoPatched = true;
  }

  patchSunCalcMoon();
  setInterval(patchSunCalcMoon, 500);
  // 2. Calibrador fino de brújula/inclinación (guardado en el móvil) + soporte iPhone
  let azOffset = parseFloat(localStorage.getItem('astro_az_off') || '0') || 0;
  let elOffset = parseFloat(localStorage.getItem('astro_el_off') || '0') || 0;
  const needsIOSPerm = (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function');
  let iosGranted = !needsIOSPerm;
  let smoothH = null, smoothB = null, smoothG = null;

  window.addEventListener('devicemotion', function(ev) {
    if (!iosGranted || !needsIOSPerm || !ev.accelerationIncludingGravity) return;
    const g = ev.accelerationIncludingGravity;
    if (g.x === null || g.y === null || g.z === null) return;
    const n = Math.hypot(g.x, g.y, g.z) || 1;
    const rb = Math.atan2(-g.y / n, -g.z / n) * DEG;
    const rg = Math.asin(Math.max(-1, Math.min(1, g.x / n))) * DEG;
    smoothB = smoothB === null ? rb : smoothB + (rb - smoothB) * 0.25;
    smoothG = smoothG === null ? rg : smoothG + (rg - smoothG) * 0.25;
  }, true);

  window.addEventListener('deviceorientation', function(ev) {
    if (ev._astroCalib) return;
    if (!iosGranted) return;

    let rawAlpha = ev.alpha;
    let rawCompass = ev.webkitCompassHeading;
    if (needsIOSPerm && typeof rawCompass === 'number' && !isNaN(rawCompass)) {
      smoothH = smoothH === null ? rawCompass : (smoothH + (((rawCompass - smoothH + 540) % 360) - 180) * 0.25 + 360) % 360;
      rawCompass = smoothH;
      rawAlpha = (360 - smoothH) % 360;
    }

    const adjAlpha = rawAlpha !== null ? (rawAlpha - azOffset + 360) % 360 : null;
    const adjCompass = typeof rawCompass === 'number' ? (rawCompass + azOffset + 360) % 360 : undefined;
    const baseBeta = (needsIOSPerm && smoothB !== null) ? smoothB : ev.beta;
    const adjBeta = baseBeta !== null ? baseBeta + elOffset : null;
    const adjGamma = (needsIOSPerm && smoothG !== null) ? smoothG : ev.gamma;

    const fixed = new Event('deviceorientation');
    fixed._astroCalib = true;
    Object.defineProperties(fixed, {
      alpha: { value: adjAlpha },
      beta: { value: adjBeta },
      gamma: { value: adjGamma },
      webkitCompassHeading: { value: adjCompass },
      absolute: { value: true }
    });
    ev.stopImmediatePropagation();
    window.dispatchEvent(fixed);
  }, true);

  function mountCalibratorUI() {
    const path = window.location.pathname.toLowerCase();
    const isARPage = path.includes('ar.html') || path.includes('cielo.html') || path.includes('satelites.html');
    if (!isARPage || document.getElementById('astro-calib-pad')) return;

    const box = document.createElement('div');
    box.id = 'astro-calib-pad';
    box.style.cssText = 'position:fixed;right:10px;top:52%;transform:translateY(-50%);z-index:99998;display:flex;flex-direction:column;align-items:center;gap:4px;background:rgba(9,14,28,0.72);backdrop-filter:blur(6px);border:1px solid rgba(56,189,248,0.45);border-radius:16px;padding:6px;';

    const mkBtn = (txt, fn) => {
      const b = document.createElement('button');
      b.innerText = txt;
      b.style.cssText = 'width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:rgba(30,41,59,0.9);color:#fff;font-size:0.85rem;font-weight:800;cursor:pointer;';
      b.onclick = fn;
      return b;
    };

    const saveOff = () => {
      localStorage.setItem('astro_az_off', String(azOffset.toFixed(1)));
      localStorage.setItem('astro_el_off', String(elOffset.toFixed(1)));
      lbl.innerText = `${azOffset >= 0 ? '+' : ''}${azOffset.toFixed(1)}° / ${elOffset >= 0 ? '+' : ''}${elOffset.toFixed(1)}°`;
    };

    const lbl = document.createElement('div');
    lbl.style.cssText = 'font-size:0.6rem;color:#38bdf8;font-weight:700;text-align:center;';
    lbl.innerText = `${azOffset >= 0 ? '+' : ''}${azOffset.toFixed(1)}° / ${elOffset >= 0 ? '+' : ''}${elOffset.toFixed(1)}°`;

    box.appendChild(mkBtn('⬆️', () => { elOffset += 0.8; saveOff(); }));
    const mid = document.createElement('div');
    mid.style.cssText = 'display:flex;gap:4px;';
    mid.appendChild(mkBtn('⬅️', () => { azOffset -= 0.8; saveOff(); }));
    mid.appendChild(mkBtn('🎯', () => { azOffset = 0; elOffset = 0; saveOff(); }));
    mid.appendChild(mkBtn('➡️', () => { azOffset += 0.8; saveOff(); }));
    box.appendChild(mid);
    box.appendChild(mkBtn('⬇️', () => { elOffset -= 0.8; saveOff(); }));
    box.appendChild(lbl);
    document.body.appendChild(box);

    if (needsIOSPerm) {
      const iosBtn = document.createElement('button');
      iosBtn.innerText = '🍎 Activar Brújula iPhone';
      iosBtn.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:99999;background:linear-gradient(135deg,#f59e0b,#d97706);color:#000;font-weight:800;font-size:0.82rem;padding:11px 18px;border-radius:24px;border:2px solid #fef08a;box-shadow:0 8px 25px rgba(0,0,0,0.65);cursor:pointer;';
      iosBtn.onclick = async () => {
        try {
          await DeviceOrientationEvent.requestPermission();
          if (typeof DeviceMotionEvent.requestPermission === 'function') await DeviceMotionEvent.requestPermission();
          iosGranted = true;
          iosBtn.remove();
        } catch (e) {}
      };
      document.body.appendChild(iosBtn);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountCalibratorUI);
  else mountCalibratorUI();
})();
