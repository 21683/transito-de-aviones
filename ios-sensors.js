(function() {
  const needsPerm = (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') ||
                    (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function');
  if (!needsPerm) return;

  let iosGranted = false;
  let smoothHeading = null;
  let smoothBeta = null;
  let smoothGamma = null;

  // Escucha acelerómetro real (gravedad) para evitar el bloqueo de cardán vertical en iOS
  window.addEventListener('devicemotion', function(ev) {
    if (!iosGranted || !ev.accelerationIncludingGravity) return;
    const g = ev.accelerationIncludingGravity;
    if (g.x === null || g.y === null || g.z === null) return;
    const norm = Math.hypot(g.x, g.y, g.z) || 1;
    const gx = g.x / norm, gy = g.y / norm, gz = g.z / norm;
    const rawBeta = Math.atan2(-gy, -gz) * 180 / Math.PI;
    const rawGamma = Math.asin(Math.max(-1, Math.min(1, gx))) * 180 / Math.PI;
    smoothBeta = smoothBeta === null ? rawBeta : smoothBeta + (rawBeta - smoothBeta) * 0.25;
    smoothGamma = smoothGamma === null ? rawGamma : smoothGamma + (rawGamma - smoothGamma) * 0.25;
  }, true);

  // Suaviza brújula magnética de Apple (webkitCompassHeading)
  window.addEventListener('deviceorientation', function(ev) {
    if (!iosGranted || ev._astroFixed) return;
    if (typeof ev.webkitCompassHeading === 'number' && !isNaN(ev.webkitCompassHeading)) {
      const h = ev.webkitCompassHeading;
      if (smoothHeading === null) smoothHeading = h;
      else {
        const diff = ((h - smoothHeading + 540) % 360) - 180;
        smoothHeading = (smoothHeading + diff * 0.25 + 360) % 360;
      }
    }
    const fixed = new Event('deviceorientation');
    fixed._astroFixed = true;
    Object.defineProperties(fixed, {
      webkitCompassHeading: { value: smoothHeading !== null ? smoothHeading : ev.webkitCompassHeading },
      alpha: { value: smoothHeading !== null ? (360 - smoothHeading) % 360 : ev.alpha },
      beta: { value: smoothBeta !== null ? smoothBeta : ev.beta },
      gamma: { value: smoothGamma !== null ? smoothGamma : ev.gamma },
      absolute: { value: true }
    });
    window.dispatchEvent(fixed);
  }, true);

  function createIOSButton() {
    if (document.getElementById('ios-sensor-bar')) return;
    const bar = document.createElement('button');
    bar.id = 'ios-sensor-bar';
    bar.innerText = '🍎 Toca aquí para activar Brújula y Giroscopio';
    bar.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:99999;background:linear-gradient(135deg,#f59e0b,#d97706);color:#000;font-weight:800;font-size:0.82rem;padding:11px 18px;border-radius:24px;border:2px solid #fef08a;box-shadow:0 8px 25px rgba(0,0,0,0.65);cursor:pointer;white-space:nowrap;';
    bar.onclick = async function() {
      try {
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
          await DeviceOrientationEvent.requestPermission();
        }
        if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
          await DeviceMotionEvent.requestPermission();
        }
        iosGranted = true;
        bar.style.background = 'linear-gradient(135deg,#10b981,#059669)';
        bar.innerText = '✅ Sensores iPhone activados';
        setTimeout(() => bar.remove(), 1800);
      } catch (err) {
        bar.innerText = '⚠️ Permiso denegado en Ajustes Safari';
      }
    };
    document.body.appendChild(bar);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createIOSButton);
  } else {
    createIOSButton();
  }
})();
